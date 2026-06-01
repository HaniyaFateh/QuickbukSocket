import http from 'http';
import { Server, Socket } from 'socket.io';
import { config } from './config';
import { customerOwnsBooking, validateCustomerToken } from './auth';

declare module 'socket.io' {
  interface Socket {
    customerId?: number;
    token?: string;
  }
}

export function makeSocketServer(httpServer: http.Server): Server {
  const io = new Server(httpServer, {
    cors: { origin: config.allowOrigins, methods: ['GET', 'POST'] },
  });

  // Handshake auth: read token from auth.{token} or ?token=... and validate with Laravel.
  io.use(async (socket, next) => {
    const token =
      (socket.handshake.auth?.token as string) ||
      (socket.handshake.query?.token as string);
    if (!token) return next(new Error('UNAUTHENTICATED'));

    const auth = await validateCustomerToken(token);
    if (!auth) return next(new Error('UNAUTHENTICATED'));

    socket.customerId = auth.customerId;
    socket.token = token;
    next();
  });

  io.on('connection', (socket: Socket) => {
    console.log(`[socket] customer #${socket.customerId} connected sid=${socket.id}`);

    socket.on('ride:subscribe', async (payload: { bookingId: number }, ack?: Function) => {
      const bookingId = Number(payload?.bookingId);
      if (!bookingId) {
        ack?.({ ok: false, error: 'BOOKING_ID_REQUIRED' });
        return;
      }
      const ok = await customerOwnsBooking(socket.token!, bookingId);
      if (!ok) {
        ack?.({ ok: false, error: 'NOT_OWNER' });
        return;
      }
      socket.join(`ride:${bookingId}`);
      ack?.({ ok: true });
    });

    socket.on('ride:unsubscribe', (payload: { bookingId: number }) => {
      const bookingId = Number(payload?.bookingId);
      if (bookingId) socket.leave(`ride:${bookingId}`);
    });

    socket.on('disconnect', (reason) => {
      console.log(`[socket] customer #${socket.customerId} disconnected sid=${socket.id} reason=${reason}`);
    });
  });

  return io;
}
