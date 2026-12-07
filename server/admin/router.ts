import { Router } from 'express';
import { rateLimit } from '../http.ts';
import { requireAdmin } from './auth.ts';
import { getSystemHealthSnapshot, isRusdiRuntimeEnabled, setRusdiRuntimeEnabled } from './metrics.ts';
import { getRusdiAdminStats } from './rusdi.ts';
import { mountAdminUserRoutes } from './users.ts';

export function adminRouter(adminGuard = requireAdmin) {
  const router = Router();
  router.use(adminGuard);
  router.use(rateLimit(60, 1000, { scope: 'admin' }));

  // EF-10: System health & AI usage telemetry
  router.get('/system/health', async (_req, res) => {
    try {
      const snapshot = await getSystemHealthSnapshot();
      res.json(snapshot);
    } catch {
      res.status(500).json({ error: 'Gagal mengambil status kesehatan sistem.' });
    }
  });

  // EF-09: Rusdi chatbot analytics & release status
  router.get('/rusdi/stats', async (_req, res) => {
    try {
      const stats = await getRusdiAdminStats();
      res.json(stats);
    } catch {
      res.status(500).json({ error: 'Gagal mengambil statistik Kinar.' });
    }
  });

  // EF-09: Live Rusdi enable/disable toggle
  router.post('/rusdi/toggle', (req, res) => {
    const { enabled } = req.body ?? {};
    if (typeof enabled !== 'boolean') {
      res.status(400).json({ error: 'Parameter enabled harus boolean.' });
      return;
    }
    const previous = isRusdiRuntimeEnabled();
    setRusdiRuntimeEnabled(enabled);
    res.json({ ok: true, previous, enabled });
  });

  // EF-02, EF-03, EF-14, EF-15: User lifecycle & PDP deletion routes
  mountAdminUserRoutes(router);

  return router;
}
