import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, Legend,
} from 'recharts';
import { Briefcase, Users, CalendarCheck, Send, TrendingUp, Building2, KeyRound, ArrowRight, Plus } from 'lucide-react';
import { apiClient } from '../services/api';
import { useAuthStore } from '../store/authStore';
import { useApiData } from '../hooks/useApiData';
import { apiErrorMessage } from '../types/api';

interface RecruiterDashboardData {
  metrics: {
    active_jobs: number;
    total_applicants: number;
    interviews_scheduled: number;
    offers_extended: number;
    hiring_rate: string;
  };
  funnel: Record<string, number>;
}

const COLORS = ['#6366f1', '#3b82f6', '#06b6d4', '#14b8a6', '#22c55e', '#eab308', '#f97316', '#ef4444', '#a855f7'];

const tooltipStyle = {
  contentStyle: { backgroundColor: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: 8, color: 'var(--text-primary)' },
  itemStyle: { color: 'var(--text-primary)' },
};

function NoOrganization() {
  const { fetchOrganizations } = useAuthStore();
  const [newOrgName, setNewOrgName] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [busy, setBusy] = useState<'create' | 'join' | null>(null);

  const handleCreateOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy('create');
    try {
      await apiClient.post('/api/organizations', { name: newOrgName.trim() });
      await fetchOrganizations();
      toast.success(`${newOrgName.trim()} is ready`);
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to create the company'));
    } finally {
      setBusy(null);
    }
  };

  const handleJoinOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy('join');
    try {
      const res = await apiClient.post('/api/organizations/join', { invite_code: inviteCode.trim().toUpperCase() });
      await fetchOrganizations();
      toast.success(`You joined ${res.data.name}`);
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to join. Please check the invite code.'));
    } finally {
      setBusy(null);
    }
  };

  const cardClass = 'glass-card p-6 sm:p-8 flex flex-col';
  const buttonClass = 'mt-auto w-full py-3 rounded-xl font-semibold text-white transition disabled:opacity-50';

  return (
    <div className="max-w-4xl mx-auto animate-fade-in">
      <h1 className="text-2xl sm:text-3xl font-bold text-(--text-primary)">Set up your hiring workspace</h1>
      <p className="text-(--text-secondary) mt-1 mb-8">Create a company to start posting jobs, or join your team with an invite code.</p>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <form onSubmit={handleCreateOrg} className={cardClass}>
          <div className="w-11 h-11 rounded-xl bg-(--accent-primary)/15 text-(--accent-primary) flex items-center justify-center mb-4"><Building2 className="w-5 h-5" /></div>
          <h2 className="text-lg font-bold text-(--text-primary)">Create a company</h2>
          <p className="text-sm text-(--text-secondary) mt-1 mb-6">You'll be the owner and can invite your team.</p>
          <input type="text" placeholder="Company name" value={newOrgName} onChange={(e) => setNewOrgName(e.target.value)} maxLength={120} required className="glass-input w-full px-4 py-3 mb-4" />
          <button type="submit" disabled={busy !== null || !newOrgName.trim()} className={`${buttonClass} bg-(--accent-primary) hover:bg-(--accent-hover)`}>
            {busy === 'create' ? 'Creating…' : 'Create company'}
          </button>
        </form>

        <form onSubmit={handleJoinOrg} className={cardClass}>
          <div className="w-11 h-11 rounded-xl bg-(--success)/15 text-(--success) flex items-center justify-center mb-4"><KeyRound className="w-5 h-5" /></div>
          <h2 className="text-lg font-bold text-(--text-primary)">Join a company</h2>
          <p className="text-sm text-(--text-secondary) mt-1 mb-6">Ask your admin for the invite code from Settings.</p>
          <input
            type="text"
            placeholder="Invite code"
            value={inviteCode}
            onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
            maxLength={20}
            required
            autoComplete="off"
            className="glass-input w-full px-4 py-3 mb-4 font-mono tracking-widest uppercase"
          />
          <button type="submit" disabled={busy !== null || !inviteCode.trim()} className={`${buttonClass} bg-emerald-600 hover:bg-emerald-700`}>
            {busy === 'join' ? 'Joining…' : 'Join company'}
          </button>
        </form>
      </div>
    </div>
  );
}

export const RecruiterDashboard = () => {
  const { activeOrganization } = useAuthStore();
  const orgId = activeOrganization?.id;
  const { data, loading } = useApiData<RecruiterDashboardData>(orgId ? `/api/recruiter/dashboard?organization_id=${orgId}` : null);

  if (!activeOrganization) return <NoOrganization />;

  const funnelData = data ? Object.entries(data.funnel).map(([name, count]) => ({ name, count })).filter((item) => item.count > 0) : [];
  const stats = [
    { label: 'Active jobs', value: data?.metrics.active_jobs, icon: Briefcase },
    { label: 'Applicants', value: data?.metrics.total_applicants, icon: Users },
    { label: 'In interviews', value: data?.metrics.interviews_scheduled, icon: CalendarCheck },
    { label: 'Offers extended', value: data?.metrics.offers_extended, icon: Send },
    { label: 'Hiring rate', value: data?.metrics.hiring_rate, icon: TrendingUp },
  ];

  return (
    <div className="max-w-7xl mx-auto animate-fade-in">
      <div className="flex flex-wrap items-end justify-between gap-4 mb-8">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-(--text-primary)">Hiring overview</h1>
          <p className="text-(--text-secondary) mt-1">{activeOrganization.name}</p>
        </div>
        <div className="flex gap-3">
          <Link to="/dashboard/jobs" className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-(--border-color) bg-(--bg-surface) text-(--text-primary)! font-semibold hover:bg-(--bg-secondary) transition">
            Manage jobs <ArrowRight className="w-4 h-4" />
          </Link>
          <Link to="/dashboard/jobs/create" className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-(--accent-primary) hover:bg-(--accent-hover) text-white! font-semibold shadow-lg shadow-(color:--accent-glow) transition">
            <Plus className="w-4 h-4" /> Post a job
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-4 mb-6">
        {stats.map(({ label, value, icon: Icon }) => (
          <div key={label} className="glass-card p-5">
            <div className="flex items-center justify-between text-(--text-secondary)">
              <span className="text-sm">{label}</span>
              <Icon className="w-4 h-4" />
            </div>
            {loading ? (
              <div className="h-8 w-14 mt-2 rounded bg-(--bg-secondary) animate-pulse" />
            ) : (
              <p className="text-3xl font-bold text-(--text-primary) mt-1">{value ?? 0}</p>
            )}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <section className="glass-card p-6 lg:col-span-2 hover:translate-y-0!">
          <h2 className="text-lg font-bold text-(--text-primary) mb-4">Pipeline</h2>
          {funnelData.length === 0 ? (
            <EmptyChart loading={loading} />
          ) : (
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={funnelData} layout="vertical" margin={{ top: 5, right: 20, left: 30, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-color)" vertical={false} />
                  <XAxis type="number" stroke="var(--text-muted)" allowDecimals={false} />
                  <YAxis dataKey="name" type="category" stroke="var(--text-secondary)" width={120} tick={{ fontSize: 12 }} />
                  <Tooltip {...tooltipStyle} cursor={{ fill: 'var(--bg-secondary)' }} />
                  <Bar dataKey="count" barSize={24} radius={[0, 8, 8, 0]}>
                    {funnelData.map((item, index) => <Cell key={item.name} fill={COLORS[index % COLORS.length]} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        <section className="glass-card p-6 hover:translate-y-0!">
          <h2 className="text-lg font-bold text-(--text-primary) mb-4">Candidates by stage</h2>
          {funnelData.length === 0 ? (
            <EmptyChart loading={loading} />
          ) : (
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={funnelData} cx="50%" cy="45%" innerRadius={55} outerRadius={80} paddingAngle={4} dataKey="count" nameKey="name">
                    {funnelData.map((item, index) => <Cell key={item.name} fill={COLORS[index % COLORS.length]} />)}
                  </Pie>
                  <Tooltip {...tooltipStyle} />
                  <Legend verticalAlign="bottom" height={48} wrapperStyle={{ fontSize: 12, color: 'var(--text-secondary)' }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};

function EmptyChart({ loading }: { loading: boolean }) {
  if (loading) return <div className="h-72 rounded-xl bg-(--bg-secondary) animate-pulse" />;
  return (
    <div className="h-72 flex flex-col items-center justify-center text-center rounded-xl border border-dashed border-(--border-color-light)">
      <p className="font-semibold text-(--text-primary)">No applicants yet</p>
      <p className="text-sm text-(--text-secondary) mt-1">Share your careers page to start receiving applications.</p>
    </div>
  );
}
