import { Router, Request, Response } from 'express';
import { query } from '../config/database';
import { requireRoles } from '../middleware/auth';

const router = Router();

router.get('/', requireRoles('super_admin'), async (req: Request, res: Response) => {
  const limit = Math.min(200, Number(req.query.limit || 80));
  const result = await query(
    `SELECT id, user_id, username, role_code, action, resource, resource_id, details, ip_address, created_at
     FROM audit_logs
     ORDER BY created_at DESC
     LIMIT $1`,
    [limit]
  );
  res.json({ logs: result.rows });
});

export default router;
