import { Router, Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { query } from '../config/database';
import { requireRoles, requireCsrf } from '../middleware/auth';
import { logAudit } from '../middleware/audit';

const router = Router();

const createUserSchema = z.object({
  username: z.string().min(3).max(64).regex(/^[a-zA-Z0-9._-]+$/),
  email: z.string().email().optional().nullable(),
  full_name: z.string().min(2).max(128),
  password: z.string().min(8).max(128),
  role_code: z.enum(['super_admin', 'researcher']),
  allowed_turbine_ids: z.array(z.string()).nullable().optional(),
});

const updateUserSchema = z.object({
  email: z.string().email().optional().nullable(),
  full_name: z.string().min(2).max(128).optional(),
  role_code: z.enum(['super_admin', 'researcher']).optional(),
  is_active: z.boolean().optional(),
  allowed_turbine_ids: z.array(z.string()).nullable().optional(),
  new_password: z.string().min(8).max(128).optional(),
});

router.get('/', requireRoles('super_admin'), async (_req: Request, res: Response) => {
  const result = await query(
    `SELECT u.id, u.username, u.email, u.full_name, u.is_active, u.allowed_turbine_ids,
            u.last_login_at, u.created_at, r.code AS role_code, r.name AS role_name
     FROM users u
     JOIN roles r ON r.id = u.role_id
     ORDER BY u.created_at ASC`
  );
  res.json({ users: result.rows });
});

router.post('/', requireRoles('super_admin'), requireCsrf, async (req: Request, res: Response) => {
  const parsed = createUserSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Data pengguna tidak valid.', details: parsed.error.flatten() });
    return;
  }

  const d = parsed.data;
  const roleRes = await query<{ id: number }>(`SELECT id FROM roles WHERE code = $1`, [d.role_code]);
  if (roleRes.rows.length === 0) {
    res.status(400).json({ error: 'Role tidak ditemukan.' });
    return;
  }

  const passwordHash = await bcrypt.hash(d.password, 12);
  try {
    const ins = await query<{ id: string }>(
      `INSERT INTO users (username, email, full_name, password_hash, role_id, allowed_turbine_ids)
       VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
      [d.username.trim(), d.email || null, d.full_name.trim(), passwordHash, roleRes.rows[0].id, d.allowed_turbine_ids || null]
    );
    await logAudit(req, 'create_user', 'users', ins.rows[0].id, { username: d.username, role: d.role_code });
    res.status(201).json({ id: ins.rows[0].id });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

router.put('/:id', requireRoles('super_admin'), requireCsrf, async (req: Request, res: Response) => {
  const parsed = updateUserSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Data pembaruan pengguna tidak valid.' });
    return;
  }
  const d = parsed.data;
  const id = req.params.id as string;

  if (d.role_code) {
    const roleRes = await query<{ id: number }>(`SELECT id FROM roles WHERE code = $1`, [d.role_code]);
    if (roleRes.rows[0]) {
      await query(`UPDATE users SET role_id = $1, updated_at = NOW() WHERE id = $2`, [roleRes.rows[0].id, id]);
    }
  }
  if (d.new_password) {
    const hash = await bcrypt.hash(d.new_password, 12);
    await query(`UPDATE users SET password_hash = $1, updated_at = NOW() WHERE id = $2`, [hash, id]);
  }

  await query(
    `UPDATE users
     SET full_name = COALESCE($1, full_name),
         email = COALESCE($2, email),
         is_active = COALESCE($3, is_active),
         allowed_turbine_ids = COALESCE($4, allowed_turbine_ids),
         updated_at = NOW()
     WHERE id = $5`,
    [d.full_name ?? null, d.email ?? null, d.is_active ?? null, d.allowed_turbine_ids ?? null, id]
  );

  await logAudit(req, 'update_user', 'users', id, { updated_fields: Object.keys(d).filter((k) => k !== 'new_password') });
  res.json({ success: true });
});

router.delete('/:id', requireRoles('super_admin'), requireCsrf, async (req: Request, res: Response) => {
  const id = req.params.id as string;
  if (id === req.user!.id) {
    res.status(400).json({ error: 'Tidak dapat menghapus akun Administrator yang sedang login.' });
    return;
  }
  await query(`DELETE FROM users WHERE id = $1`, [id]);
  await logAudit(req, 'delete_user', 'users', id);
  res.json({ success: true });
});

export default router;
