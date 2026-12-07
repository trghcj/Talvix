import { Link } from 'react-router-dom';
import { formatDistanceToNow } from 'date-fns';
import { BarChart3, Briefcase, CheckCircle2, FileText, Inbox, Users, ArrowRight } from 'lucide-react';
import { useAuthStore } from '../../store/authStore';
import { useApiData } from '../../hooks/useApiData';
import { EmptyState, PageHeader, Panel, Skeleton, StageBadge, StatCard } from '../../components/ui/kit';
import { PipelineFunnel, StageDonut } from '../recruiter/dashboardCharts';

interface RecentApplication {
  id: number;
  candidate_name: string;
  job_title: string;
  current_stage: string | null;
  applied_at: string;
}

interface OrgAnalytics {
  total_jobs: number;
  total_applications: number;
  hired_candidates: number;
  active_recruiters: number;
  recent_applications: RecentApplication[];
  stage_distribution: Record<string, number>;
}

export default function AdminDashboard() {
  const { activeOrganization } = useAuthStore();
  const orgId = activeOrganization?.id;
  const { data: metrics, loading } = useApiData<OrgAnalytics>(orgId ? `/api/admin/analytics?organization_id=${orgId}` : null);

  // Applications created before stages were tracked have no stage; count them as "Applied".
  const stages = Object.entries(metrics?.stage_distribution ?? {}).reduce<Record<string, number>>((acc, [stage, n]) => {
    const key = stage && stage !== 'null' && stage !== 'None' ? stage : 'Applied';
    acc[key] = (acc[key] ?? 0) + n;
    return acc;
  }, {});
  const hireRate = metrics?.total_applications ? Math.round((metrics.hired_candidates / metrics.total_applications) * 100) : 0;

  return (
    <div className="max-w-[1600px] mx-auto animate-fade-in">
      <PageHeader title="Organization analytics" subtitle={`How hiring is going at ${activeOrganization?.name}`} icon={BarChart3} />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <StatCard label="Jobs posted" value={metrics?.total_jobs ?? 0} icon={Briefcase} tone="blue" loading={loading} />
        <StatCard label="Applications" value={metrics?.total_applications ?? 0} icon={FileText} tone="violet" loading={loading} />
        <StatCard label="Hired" value={metrics?.hired_candidates ?? 0} icon={CheckCircle2} tone="emerald" loading={loading} hint={metrics ? `${hireRate}% of applicants` : undefined} />
        <StatCard label="Team members" value={metrics?.active_recruiters ?? 0} icon={Users} tone="amber" loading={loading} />
      </div>

      {!loading && metrics && metrics.total_applications === 0 ? (
        <Panel><EmptyState icon={Inbox} title="No applications yet" description="Analytics will appear here once candidates start applying." /></Panel>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <Panel title="Pipeline" className="lg:col-span-2">
            {loading ? <Skeleton className="h-64" /> : <PipelineFunnel funnel={stages} />}
          </Panel>
          <Panel title="Share by stage">
            {loading ? <Skeleton className="h-44" /> : <StageDonut funnel={stages} />}
          </Panel>

          <Panel
            title="Recent applications"
            className="lg:col-span-3"
            padded={false}
            action={<Link to="/dashboard/applicants" className="text-sm font-semibold inline-flex items-center gap-1">All applicants <ArrowRight className="w-4 h-4" /></Link>}
          >
            {loading ? (
              <div className="p-6"><Skeleton className="h-40" /></div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm min-w-140">
                  <thead>
                    <tr className="border-y border-(--border-color) text-(--text-muted) uppercase text-xs tracking-wide">
                      <th className="px-6 py-3 font-semibold">Candidate</th>
                      <th className="px-6 py-3 font-semibold">Job</th>
                      <th className="px-6 py-3 font-semibold">Stage</th>
                      <th className="px-6 py-3 font-semibold text-right">Applied</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-(--border-color)">
                    {metrics?.recent_applications.map((app) => (
                      <tr key={app.id} className="hover:bg-(--bg-secondary)/50 transition-colors">
                        <td className="px-6 py-3.5 font-semibold text-(--text-primary)">{app.candidate_name}</td>
                        <td className="px-6 py-3.5 text-(--text-secondary)">{app.job_title}</td>
                        <td className="px-6 py-3.5"><StageBadge stage={app.current_stage} /></td>
                        <td className="px-6 py-3.5 text-right text-(--text-secondary)">{formatDistanceToNow(new Date(app.applied_at), { addSuffix: true })}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        </div>
      )}
    </div>
  );
}
