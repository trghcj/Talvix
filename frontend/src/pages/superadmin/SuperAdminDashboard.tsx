import { Link } from 'react-router-dom';
import { Server, Users, Globe, Briefcase, FileText, ArrowRight } from 'lucide-react';
import { useApiData } from '../../hooks/useApiData';

interface PlatformMetrics {
  total_users: number;
  total_organizations: number;
  total_jobs: number;
  total_applications: number;
}

const CARDS = [
  { key: 'total_users', label: 'Users', icon: Users, tone: 'bg-blue-500/15 text-blue-500' },
  { key: 'total_organizations', label: 'Organizations', icon: Globe, tone: 'bg-purple-500/15 text-purple-500' },
  { key: 'total_jobs', label: 'Jobs', icon: Briefcase, tone: 'bg-emerald-500/15 text-emerald-500' },
  { key: 'total_applications', label: 'Applications', icon: FileText, tone: 'bg-amber-500/15 text-amber-500' },
] as const;

export default function SuperAdminDashboard() {
  const { data: metrics, loading, error } = useApiData<PlatformMetrics>('/api/superadmin/analytics');

  return (
    <div className="max-w-[1600px] mx-auto animate-fade-in">
      <div className="flex flex-wrap items-end justify-between gap-4 mb-8">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-(--text-primary) flex items-center gap-3">
            <Server className="w-7 h-7 text-(--accent-primary)" /> Platform overview
          </h1>
          <p className="text-(--text-secondary) mt-1">Activity across every organization on Talvix.</p>
        </div>
        <Link to="/dashboard/superadmin/organizations" className="inline-flex items-center gap-1.5 font-semibold">
          All organizations <ArrowRight className="w-4 h-4" />
        </Link>
      </div>

      {error ? (
        <div className="glass-card p-10 text-center text-(--text-secondary)">Couldn't load platform metrics.</div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {CARDS.map(({ key, label, icon: Icon, tone }) => (
            <div key={key} className="glass-card p-5 flex items-center gap-4">
              <div className={`p-3 rounded-xl ${tone}`}><Icon className="w-6 h-6" /></div>
              <div>
                <p className="text-sm text-(--text-secondary)">{label}</p>
                {loading || !metrics ? (
                  <div className="h-8 w-16 mt-1 rounded bg-(--bg-secondary) animate-pulse" />
                ) : (
                  <p className="text-2xl font-bold text-(--text-primary)">{metrics[key].toLocaleString()}</p>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
