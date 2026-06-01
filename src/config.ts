import 'dotenv/config';

export const config = {
  port: parseInt(process.env.PORT || '6001', 10),
  laravelUrl: (process.env.LARAVEL_URL || 'http://127.0.0.1:8000').replace(/\/+$/, ''),
  redisUrl: process.env.REDIS_URL || 'redis://127.0.0.1:6379',
  allowOrigins: (process.env.ALLOW_ORIGINS || '*').split(',').map((s) => s.trim()),
};
