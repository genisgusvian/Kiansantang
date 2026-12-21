import React, { useEffect, useState } from 'react';
import { Users, UserPlus, Trash2, KeyRound } from 'lucide-react';
import { apiRequest } from '../services/api';
import { useRealtime } from '../contexts/RealtimeContext';
import { formatWIB } from '../utils/format';

interface UserRow {
  id: string;
  username: string;
  email: string | null;
  full_name: string;
  is_active: boolean;
  role_code: 'super_admin' | 'researcher';
  role_name: string;
  last_login_at: string | null;
}

export const UsersPage: React.FC = () => {
  const { pushToast } = useRealtime();
  const [users, setUsers] = useState<UserRow[]>([]);
  const [form, setForm] = useState({
    username: '',
    full_name: '',
    email: '',
    password: '',
    role_code: 'researcher' as 'super_admin' | 'researcher',
  });

  const loadUsers = () => {
    apiRequest<{ users: UserRow[] }>('/users').then((r) => setUsers(r.users)).catch(() => {});
  };

  useEffect(() => {
    loadUsers();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/users', { method: 'POST', body: JSON.stringify({ ...form, email: form.email || null }) });
      pushToast({ severity: 'normal', title: 'Akun Dibuat', message: `Pengguna ${form.username} berhasil ditambahkan.` });
      setForm({ username: '', full_name: '', email: '', password: '', role_code: 'researcher' });
      loadUsers();
    } catch (err) {
      pushToast({ severity: 'critical', title: 'Gagal', message: (err as Error).message });
    }
  };

  const handleResetPassword = async (u: UserRow) => {
    const pwd = window.prompt(`Masukkan password baru untuk ${u.username} (minimal 8 karakter):`);
    if (!pwd || pwd.length < 8) return;
    try {
      await apiRequest(`/users/${u.id}`, { method: 'PUT', body: JSON.stringify({ new_password: pwd }) });
      pushToast({ severity: 'normal', title: 'Password Diperbarui', message: `Password ${u.username} berhasil direset.` });
    } catch (err) {
      pushToast({ severity: 'critical', title: 'Gagal', message: (err as Error).message });
    }
  };

  const handleDelete = async (u: UserRow) => {
    if (!window.confirm(`Hapus akun ${u.username}?`)) return;
    try {
      await apiRequest(`/users/${u.id}`, { method: 'DELETE' });
      loadUsers();
    } catch (err) {
      pushToast({ severity: 'critical', title: 'Gagal', message: (err as Error).message });
    }
  };

  return (
    <div className="p-4 lg:p-6 pb-24 md:pb-8 max-w-[1400px] mx-auto space-y-6">
      <div>
        <h2 className="text-xl font-semibold flex items-center gap-2">
          <Users className="w-5 h-5 text-appleBlue" /> User Management (Autentikasi Lokal)
        </h2>
        <p className="text-xs text-slate-400">
          Kelola akun Super Administrator dan Researcher/Operator. Password di-hash menggunakan bcrypt.
        </p>
      </div>

      <form onSubmit={handleCreate} className="glass-card p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 text-xs">
        <input required placeholder="Username" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} className="px-3 py-2 rounded-xl bg-white/5 border border-white/10" />
        <input required placeholder="Nama Lengkap" value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} className="px-3 py-2 rounded-xl bg-white/5 border border-white/10" />
        <input type="email" placeholder="Email (opsional)" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="px-3 py-2 rounded-xl bg-white/5 border border-white/10" />
        <input required type="password" minLength={8} placeholder="Password (min 8 kar)" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className="px-3 py-2 rounded-xl bg-white/5 border border-white/10" />
        <select value={form.role_code} onChange={(e) => setForm({ ...form, role_code: e.target.value as 'super_admin' | 'researcher' })} className="px-3 py-2 rounded-xl bg-white/5 border border-white/10">
          <option value="researcher" className="bg-slate-900">Researcher / Operator</option>
          <option value="super_admin" className="bg-slate-900">Super Administrator</option>
        </select>
        <button type="submit" className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-appleBlue text-white font-semibold hover:bg-blue-600">
          <UserPlus className="w-4 h-4" /> Tambah Akun
        </button>
      </form>

      <div className="glass-card overflow-x-auto">
        <table className="w-full text-xs text-left">
          <thead className="border-b border-white/10 text-[11px] uppercase text-slate-400">
            <tr>
              <th className="p-3">Username</th>
              <th className="p-3">Nama Lengkap</th>
              <th className="p-3">Role</th>
              <th className="p-3">Login Terakhir</th>
              <th className="p-3 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5">
            {users.map((u) => (
              <tr key={u.id} className="hover:bg-white/5">
                <td className="p-3 font-mono font-semibold">{u.username}</td>
                <td className="p-3">{u.full_name}</td>
                <td className="p-3">
                  <span className="px-2 py-0.5 rounded-full bg-appleBlue/15 text-appleBlue text-[11px] font-medium">
                    {u.role_name}
                  </span>
                </td>
                <td className="p-3 text-slate-400">{formatWIB(u.last_login_at)}</td>
                <td className="p-3 text-right space-x-2">
                  <button onClick={() => handleResetPassword(u)} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/10 hover:bg-appleBlue/20">
                    <KeyRound className="w-3.5 h-3.5" /> Reset Pass
                  </button>
                  <button onClick={() => handleDelete(u)} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-critRed/15 text-critRed">
                    <Trash2 className="w-3.5 h-3.5" /> Hapus
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
