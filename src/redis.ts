import Redis from 'ioredis';
import { config } from './config';

/**
 * Subscribe to `ride.*` pattern. Laravel publishes one message per ride per event,
 * keyed by booking id (channel = `ride.{bookingId}`, payload = JSON { type, data }).
 */
export function makeSubscriber(onMessage: (channel: string, message: string) => void): Redis {
  const sub = new Redis(config.redisUrl, { lazyConnect: false, maxRetriesPerRequest: null });

  sub.psubscribe('ride.*', (err, count) => {
    if (err) console.error('[redis] psubscribe failed', err.message);
    else console.log(`[redis] psubscribed to ride.* (active patterns: ${count})`);
  });

  sub.on('pmessage', (_pattern, channel, message) => {
    onMessage(channel, message);
  });

  sub.on('connect', () => console.log('[redis] connected'));
  sub.on('reconnecting', () => console.log('[redis] reconnecting...'));
  sub.on('error', (e) => console.error('[redis] error', e.message));

  return sub;
}
