import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  Briefcase, Users, CalendarCheck, Send, TrendingUp, Building2, KeyRound, ArrowRight, Plus, Gauge, Globe, Inbox,
} from 'lucide-react';
import { apiClient } from '../services/api';
import { useAuthStore } from '../store/authStore';
import { useApiData } from '../hooks/useApiData';
import { apiErrorMessage } from '../types/api';
import { EmptyState, PageHeader, Panel, Skeleton, StatCard } from '../components/ui/kit';
import { buttonStyles } from '../components/ui/styles';
import { ApplicationsOverTime, PipelineFunnel, StageDonut, TopJobs } from './recruiter/dashboardCharts';

interface RecruiterDashboardData {
  metrics: {
    active_jobs: number;
    total_applicants: number;
    interviews_scheduled: number;
    offers_extended: number;
    hired: number;
    hiring_rate: string;
    average_score: number | null;
    applications_last_30_days: number;
  };
  funnel: Record<string, number>;
  timeline: { date: string; applications: number }[];
  top_jobs: { job_id: number; title: string; applicants: number }[];
}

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

  const m = data?.metrics;
  const hasApplicants = (m?.total_applicants ?? 0) > 0;

  return (
    <div className="max-w-[1600px] mx-auto animate-fade-in">
      <PageHeader
        title="Hiring overview"
        subtitle={activeOrganization.name}
        actions={
          <>
            <Link to="/dashboard/career-page" className={buttonStyles.secondary}><Globe className="w-4 h-4" /> Careers page</Link>
            <Link to="/dashboard/jobs/create" className={buttonStyles.primary}><Plus className="w-4 h-4" /> Post a job</Link>
          </>
        }
      />

      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4 mb-6">
        <StatCard label="Active jobs" value={m?.active_jobs ?? 0} icon={Briefcase} tone="blue" loading={loading} />
        <StatCard label="Applicants" value={m?.total_applicants ?? 0} icon={Users} tone="violet" loading={loading} hint={m ? `${m.applications_last_30_days} in the last 30 days` : undefined} />
        <StatCard label="In interviews" value={m?.interviews_scheduled ?? 0} icon={CalendarCheck} tone="amber" loading={loading} />
        <StatCard label="Offers out" value={m?.offers_extended ?? 0} icon={Send} tone="teal" loading={loading} />
        <StatCard label="Hiring rate" value={m?.hiring_rate ?? '0%'} icon={TrendingUp} tone="emerald" loading={loading} hint={m ? `${m.hired} hired` : undefined} />
        <StatCard label="Avg. match" value={m?.average_score != null ? `${m.average_score}%` : '—'} icon={Gauge} tone="rose" loading={loading} />
      </div>

      {!loading && !hasApplicants ? (
        <Panel>
          <EmptyState
            icon={Inbox}
            title="No applicants yet"
            description="Post a job and share your careers page. Charts appear here as soon as people apply."
            action={<Link to="/dashboard/career-page" className={buttonStyles.primary}>Open careers page builder</Link>}
          />
        </Panel>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <Panel title="Applications, last 30 days" className="lg:col-span-2">
            {loading || !data ? <Skeleton className="h-64" /> : <ApplicationsOverTime data={data.timeline} />}
          </Panel>

          <Panel title="Candidates by stage">
            {loading || !data ? <Skeleton className="h-44" /> : <StageDonut funnel={data.funnel} />}
          </Panel>

          <Panel
            title="Pipeline"
            className="lg:col-span-2"
            action={<Link to="/dashboard/applicants" className="text-sm font-semibold inline-flex items-center gap-1">Open board <ArrowRight className="w-4 h-4" /></Link>}
          >
            {loading || !data ? <Skeleton className="h-72" /> : <PipelineFunnel funnel={data.funnel} />}
          </Panel>

          <Panel
            title="Most applied-to jobs"
            action={<Link to="/dashboard/jobs" className="text-sm font-semibold inline-flex items-center gap-1">All jobs <ArrowRight className="w-4 h-4" /></Link>}
          >
            {loading || !data ? <Skeleton className="h-56" /> : data.top_jobs.length ? <TopJobs jobs={data.top_jobs} /> : (
              <p className="text-sm text-(--text-secondary)">No applications yet.</p>
            )}
          </Panel>
        </div>
      )}
    </div>
  );
};
