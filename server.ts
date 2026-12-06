import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import {
  getCachedBundle,
  getSyncStatus,
  runLiveCalgaryPipeline,
} from './server/calgaryPipeline.ts';

const PORT = 3000;

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  // Load pre-computed Calgary Open Data snapshot (or cache) instantaneously into memory
  const existing = getCachedBundle();
  if (!existing) {
    runLiveCalgaryPipeline().catch((err) => {
      console.error('[calgaryPipeline] Initial sync error:', err?.message || err);
    });
  }

  let cachedResponseMeta: { syncedAt: string; jsonStr: string; gzBuf: Buffer } | null = null;

  app.get('/api/status', (_req, res) => {
    res.json(getSyncStatus());
  });

  app.get('/api/analysis', (req, res) => {
    const cached = getCachedBundle();
    if (cached) {
      if (!cachedResponseMeta || cachedResponseMeta.syncedAt !== cached.meta.syncedAt) {
        const jsonStr = JSON.stringify({ status: 'ready', data: cached });
        const gzBuf = zlib.gzipSync(jsonStr);
        cachedResponseMeta = { syncedAt: cached.meta.syncedAt, jsonStr, gzBuf };
      }
      const acceptEnc = String(req.headers['accept-encoding'] || '');
      if (acceptEnc.includes('gzip')) {
        res.setHeader('Content-Encoding', 'gzip');
        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Cache-Control', 'public, max-age=300');
        return res.send(cachedResponseMeta.gzBuf);
      }
      res.setHeader('Content-Type', 'application/json');
      res.setHeader('Cache-Control', 'public, max-age=300');
      return res.send(cachedResponseMeta.jsonStr);
    }
    const status = getSyncStatus();
    if (status.state === 'idle' || status.state === 'error') {
      runLiveCalgaryPipeline().catch((err) => {
        console.error('[calgaryPipeline] Sync retry error:', err?.message || err);
      });
    }
    return res.status(202).json({ status: 'syncing', progress: getSyncStatus() });
  });

  app.post('/api/sync', (_req, res) => {
    runLiveCalgaryPipeline()
      .then((bundle) => {
        console.log(
          `[calgaryPipeline] Reloaded pre-computed snapshot (${bundle.meta.totalDevPermits} dev permits, ${bundle.meta.completedPermitsTotal} completed permits, ${bundle.meta.total311Requests} 311 calls).`
        );
      })
      .catch((err) => {
        console.error('[calgaryPipeline] Pre-computed snapshot reload error:', err?.message || err);
      });

    res.status(202).json({ status: 'syncing', progress: getSyncStatus() });
  });

  app.use('/api', (req, res) => {
    res.status(404).json({ error: `Unknown API route: ${req.originalUrl}` });
  });

  const distDir = path.resolve(process.cwd(), 'dist');
  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(distDir);

  if (isProd) {
    app.use(express.static(distDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) {
        return next();
      }
      return res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Calgary Infill Research Atlas server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
