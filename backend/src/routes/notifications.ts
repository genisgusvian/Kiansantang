import { Router, Request, Response } from 'express';
import { query } from '../config/database';
import { requireAuth, requireCsrf } from '../middleware/auth';
import { demoSimulator } from '../services/demoSimulator';

const router = Router();

router.get('/', requireAuth, async (req: Request, res: Response) => {
  const isDemo = demoSimulator.isEnabled();
  const limit = Math.min(100, Number(req.query.limit || 40));
  const result = await query(
    `SELECT n.id, n.turbine_id, t.turbine_code, n.severity, n.category, n.title,
            n.message, n.is_read, n.is_demo, n.created_at
     FROM notifications n
     LEFT JOIN turbines t ON t.id = n.turbine_id
     WHERE n.is_demo = $1
     ORDER BY n.created_at DESC
     LIMIT $2`,
    [isDemo, limit]
  );
  res.json({ notifications: result.rows });
});

router.post('/read-all', requireAuth, requireCsrf, async (_req: Request, res: Response) => {
  await query(`UPDATE notifications SET is_read = TRUE WHERE is_read = FALSE`);
  res.json({ success: true });
});

export default router;
