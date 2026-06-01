# quickbuk-socket

Tiny Node.js Socket.IO fan-out for the QuickBuk live-ride feature. Subscribes to Redis
`ride.*` channels published by the Laravel app (`api.quickbuk.com`) and emits the
spec's `ride:*` events into per-booking rooms.

This service **owns no ride state** — Laravel does. It's a stateless relay.

```
Customer app ──ws──>  quickbuk-socket  <──redis pub/sub──  Laravel
```

## Quick start (local)

```bash
# 1. start Redis (one-time)
brew install redis && brew services start redis

# 2. install + run
cd ~/Herd/quickbuk-socket
cp .env.example .env             # adjust if Laravel isn't on 127.0.0.1:8000
npm install
npm run dev                      # ts-node-dev; reloads on change
```

Then in the Laravel project (`api.quickbuk.com`) make sure the
`PublishRideEventToRedis` listener is registered in `EventServiceProvider`
(already wired) and the app can reach Redis.

Health check: `GET http://127.0.0.1:6001/healthz` → `ok`.

## Environment

| var | default | purpose |
|---|---|---|
| `PORT` | `6001` | port the Socket.IO server listens on |
| `LARAVEL_URL` | `http://127.0.0.1:8000` | for handshake auth + subscribe ownership check |
| `REDIS_URL` | `redis://127.0.0.1:6379` | Redis to subscribe to `ride.*` |
| `ALLOW_ORIGINS` | `*` | CORS origins (comma-separated in prod) |

## Client contract

### Connect (handshake auth)
Pass the customer's Sanctum bearer token in `auth.token` or `?token=…`.
```ts
io('https://api.quickbuk.com', { auth: { token: '<sanctum token>' }, transports: ['websocket'] });
```

### Subscribe to a ride
```ts
socket.emit('ride:subscribe', { bookingId: 17 }, (resp) => {
  // resp = { ok: true } | { ok: false, error: 'NOT_OWNER' }
});
```

### Events emitted (`ride:{bookingId}` room)

| event | payload |
|---|---|
| `ride:driver_location` | `{ bookingId, lat, lng, headingDeg, etaToCustomerSeconds, ts }` |
| `ride:status_changed` | `{ bookingId, status }` |
| `ride:driver_arrived_at_user_stop` | `{ bookingId, stopId }` |
| `ride:driver_left_user_stop` | `{ bookingId, stopId, nextStopId, etaToNextSeconds }` |
| `ride:completed` | `{ bookingId, totalAmount, paidStatus }` |

## How it's wired

1. Laravel `App\Events\RideEventOccurred` fires on every ride state change and on
   every driver heartbeat (via `RideGeofenceService`).
2. `App\Listeners\PublishRideEventToRedis` publishes
   `ride.{bookingId}` → `{"type":"…","data":{…}}` on Redis.
3. This service `PSUBSCRIBE ride.*`, maps Laravel `type` → Socket.IO event
   (`src/eventMap.ts`), and emits into the `ride:{bookingId}` room.

No DB access. No FCM. No business logic. Add a Redis adapter
(`@socket.io/redis-adapter`) if you scale horizontally.

## Deploy notes

- Run behind a reverse proxy (nginx) that supports WebSocket upgrade. Route
  `/socket.io/*` to this service; everything else to Laravel.
- Use `pm2 start dist/index.js --name quickbuk-socket` or a systemd unit.
- Bind to a port not exposed externally; let nginx terminate TLS.
