import { useMemo, useState } from 'react';
import { Globe, Building, Search } from 'lucide-react';
import { Spinner } from '../../components/ui/kit';
import { useApiData } from '../../hooks/useApiData';

interface PlatformOrganization {
  id: number;
  name: string;
  owner_id: number;
  created_at: string;
  job_count: number;
}

export default function OrganizationsList() {
  const { data, loading, error } = useApiData<PlatformOrganization[]>('/api/superadmin/organizations');
  const [query, setQuery] = useState('');

  const organizations = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = data ?? [];
    return q ? list.filter((org) => org.name.toLowerCase().includes(q)) : list;
  }, [data, query]);

  return (
    <div className="max-w-[1600px] mx-auto animate-fade-in">
      <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-(--text-primary) flex items-center gap-3">
            <Globe className="w-7 h-7 text-(--accent-primary)" /> All organizations
          </h1>
          <p className="text-(--text-secondary) mt-1">{data ? `${data.length} organizations on the platform` : 'Every company using Talvix'}</p>
        </div>
        <label className="relative w-full sm:w-72">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-(--text-muted)" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search organizations" aria-label="Search organizations" className="glass-input w-full pl-9 pr-3 py-2.5 text-sm" />
        </label>
      </div>

      <div className="glass-card overflow-x-auto hover:translate-y-0!">
        {loading ? (
          <div className="p-12 flex justify-center"><Spinner size={28} /></div>
        ) : error ? (
          <p className="p-12 text-center text-(--text-secondary)">Couldn't load organizations.</p>
        ) : (
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-(--border-color) text-(--text-muted) uppercase text-xs tracking-wide">
                <th className="px-5 py-3 font-semibold">Organization</th>
                <th className="px-5 py-3 font-semibold">Owner ID</th>
                <th className="px-5 py-3 font-semibold text-right">Jobs</th>
                <th className="px-5 py-3 font-semibold text-right">Created</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-(--border-color)">
              {organizations.map((org) => (
                <tr key={org.id} className="hover:bg-(--bg-secondary)/50 transition-colors">
                  <td className="px-5 py-3.5">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-lg bg-(--accent-primary)/15 text-(--accent-primary) flex items-center justify-center shrink-0">
                        <Building className="w-4 h-4" />
                      </div>
                      <div>
                        <p className="font-semibold text-(--text-primary)">{org.name}</p>
                        <p className="text-xs text-(--text-muted)">#{org.id}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-5 py-3.5 text-(--text-secondary)">{org.owner_id}</td>
                  <td className="px-5 py-3.5 text-right">
                    <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-(--bg-secondary) text-(--text-primary)">{org.job_count}</span>
                  </td>
                  <td className="px-5 py-3.5 text-right text-(--text-secondary)">{new Date(org.created_at).toLocaleDateString()}</td>
                </tr>
              ))}
              {organizations.length === 0 && (
                <tr>
                  <td colSpan={4} className="px-5 py-12 text-center text-(--text-secondary)">
                    {query ? 'No organizations match your search.' : 'No organizations yet.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
