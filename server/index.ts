import { createServer } from 'node:http';
import { networkInterfaces } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { attachMultiplayer } from './app.ts';

const production = process.env.NODE_ENV === 'production';
const port = Number(process.env.PORT ?? 3000);
const here = path.dirname(fileURLToPath(import.meta.url));

const app = express();
app.disable('x-powered-by');
const server = createServer(app);
const hub = attachMultiplayer(server, {
  allowedOrigins: process.env.ALLOWED_ORIGINS?.split(',').map((s) => s.trim()).filter(Boolean),
});
app.get('/healthz', (_req, res) => { res.json({ ok: true, rooms: hub.rooms.size }); });

if (production) {
  const dir = path.resolve(here, '../client');
  app.use('/assets', express.static(path.join(dir, 'assets'), { immutable: true, maxAge: '1y', fallthrough: false }));
  app.use(express.static(dir, { index: false }));
  app.use((_req, res) => { res.set('Cache-Control', 'no-cache').sendFile('index.html', { root: dir }); });
} else {
  const { createServer: createVite } = await import('vite');
  const vite = await createVite({ server: { middlewareMode: true, hmr: { server } }, appType: 'spa' });
  app.use(vite.middlewares);
}

server.listen(port, process.env.HOST ?? '0.0.0.0', () => {
  console.log(`IPL Dynasty is running at http://localhost:${port}`);
  if (production) return;
  for (const list of Object.values(networkInterfaces())) for (const a of list ?? []) {
    if (a.family === 'IPv4' && !a.internal) console.log(`On your network: http://${a.address}:${port}`);
  }
});
for (const sig of ['SIGINT', 'SIGTERM'] as const) process.on(sig, () => { hub.close(); server.close(); setTimeout(() => process.exit(0), 300).unref(); });
