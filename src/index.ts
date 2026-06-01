import http from 'http';
import { config } from './config';
import { makeSocketServer } from './socket';
import { makeSubscriber } from './redis';
import { mapToFanOut, LaravelEvent } from './eventMap';

const server = http.createServer((req, res) => {
  if (req.url === '/healthz') {
    res.writeHead(200, { 'Content-Type': 'text/plain' });
    res.end('ok');
    return;
  }
  res.writeHead(404);
  res.end();
});

const io = makeSocketServer(server);

// Bridge Redis (Laravel publishes here) → Socket.IO rooms.
makeSubscriber((channel, message) => {
  const m = channel.match(/^ride\.(\d+)$/);
  if (!m) return;
  const bookingId = m[1];

  let event: LaravelEvent;
  try {
    event = JSON.parse(message);
  } catch {
    console.warn('[bridge] non-JSON message on', channel);
    return;
  }

  console.log(`[bridge] ${channel} → ${event.type}`);

  // Ensure bookingId is always populated on the data (Laravel may not include it explicitly).
  const enriched: LaravelEvent = {
    type: event.type,
    data: { ...event.data, bookingId: event.data?.bookingId ?? bookingId },
  };

  for (const fanOut of mapToFanOut(enriched)) {
    io.to(`ride:${bookingId}`).emit(fanOut.event, fanOut.payload);
  }
});

server.listen(config.port, () => {
  console.log(
    `[socket] listening on :${config.port}  (laravel=${config.laravelUrl}, redis=${config.redisUrl})`
  );
});
