/**
 * Smoke-test client for the quickbuk-socket service.
 *
 *   TOKEN=<sanctum> BOOKING_ID=<id> npx ts-node test/client.ts
 *
 * Connects with a Sanctum bearer token, subscribes to ride:{bookingId},
 * and prints every ride:* event it receives. Quit with Ctrl-C.
 */
import { io } from 'socket.io-client';

const SOCKET_URL = process.env.SOCKET_URL || 'http://127.0.0.1:6001';
const TOKEN = process.env.TOKEN;
const BOOKING_ID = Number(process.env.BOOKING_ID || 0);

if (!TOKEN || !BOOKING_ID) {
  console.error('Usage: TOKEN=<sanctum> BOOKING_ID=<id> npx ts-node test/client.ts');
  process.exit(1);
}

const socket = io(SOCKET_URL, {
  auth: { token: TOKEN },
  transports: ['websocket'],
  reconnection: false,
});

socket.on('connect', () => {
  console.log(`[client] connected sid=${socket.id}`);
  socket.emit('ride:subscribe', { bookingId: BOOKING_ID }, (resp: any) => {
    console.log('[client] ride:subscribe ack:', resp);
    if (!resp?.ok) socket.close();
  });
});

socket.on('connect_error', (e) => {
  console.error('[client] connect_error:', e.message);
  process.exit(2);
});

// Listen for every event from the server (no need to hard-code names).
socket.onAny((event, payload) => {
  console.log(`[client] <<< ${event}`, JSON.stringify(payload));
});

socket.on('disconnect', (reason) => {
  console.log('[client] disconnected:', reason);
});
