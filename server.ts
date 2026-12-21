import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { initDatabase } from './server/database.ts';
import { startAutopilotScheduler, stopAutopilotScheduler } from './server/engine/orchestrator.ts';
import { seedInitialMemories } from './server/engine/vectorMemory.ts';
import { apiRouter } from './server/routes.ts';
import { securityHeadersMiddleware } from './server/security.ts';

const PORT = 3000;
const HOST = '0.0.0.0';

async function bootstrap() {
  // Initialize local SQLite WAL database & seed vector memories
  initDatabase();
  seedInitialMemories();
  startAutopilotScheduler();

  const app = express();
  app.disable('x-powered-by');
  app.use(securityHeadersMiddleware);
  app.use(express.json({ limit: '512kb' }));

  // Mount Sovereign API routes
  app.use('/api', apiRouter);

  const isProd = process.env.NODE_ENV === 'production';
  const distDir = path.resolve(process.cwd(), 'dist');

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distDir)) {
    app.use(express.static(distDir, { index: 'index.html' }));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const server = app.listen(PORT, HOST, () => {
    console.log(`[ONVI Sovereign Engine] Zero-telemetry control plane listening on http://${HOST}:${PORT}`);
  });

  const shutdown = () => {
    stopAutopilotScheduler();
    server.close(() => process.exit(0));
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

bootstrap().catch((err) => {
  console.error('[ONVI Sovereign Engine] Fatal startup error:', err);
  process.exit(1);
});
