import env from './env.js';

export function getAllowedOrigins() {
  const configured = env.clientUrl
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  if (!env.isProd) {
    return Array.from(
      new Set([
        ...configured,
        'http://localhost:5173',
        'http://127.0.0.1:5173',
        'http://localhost:4173',
      ])
    );
  }
  return configured;
}

export const corsOptions = {
  origin(origin, callback) {
    if (!origin) return callback(null, true);
    const allowed = getAllowedOrigins();
    if (allowed.includes(origin)) {
      return callback(null, true);
    }
    return callback(new Error(`Origin ${origin} not allowed by CORS`));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
};
