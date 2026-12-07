import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Plus, Users, Search, Briefcase, Pencil } from 'lucide-react';
import { Spinner } from '../../components/ui/kit';
import { apiClient } from '../../services/api';
import { useAuthStore } from '../../store/authStore';
import { useApiData } from '../../hooks/useApiData';
import { apiErrorMessage, type Job } from '../../types/api';
import { isPastDeadline } from '../../utils/safeUrl';

const STATUS_STYLES: Record<string, string> = {
  Open: 'bg-(--success)/15 text-(--success)',
  Closed: 'bg-(--bg-secondary) text-(--text-secondary)',
  Draft: 'bg-amber-500/15 text-amber-500',
};

const JobManagement = () => {
  const { activeOrganization, isOrgAdmin } = useAuthStore();
  const orgId = activeOrganization?.id;
  const { data, loading, setData } = useApiData<Job[]>(orgId ? `/api/recruiter/jobs?organization_id=${orgId}` : null);
  const jobs = useMemo(() => data ?? [], [data]);

  const [statusFilter, setStatusFilter] = useState('All');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [query, setQuery] = useState('');

  const setStatus = async (job: Job, status: 'Open' | 'Closed') => {
    if (status === 'Closed' && !window.confirm(`Close "${job.title}"? Candidates will no longer be able to apply.`)) return;
    try {
      await apiClient.patch(`/api/jobs/${job.id}/status`, { status });
      setData((prev) => prev?.map((j) => (j.id === job.id ? { ...j, status } : j)) ?? null);
      toast.success(status === 'Open' ? (job.status === 'Draft' ? 'Job published' : 'Job reopened') : 'Job closed');
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to update the job'));
    }
  };

  const filteredJobs = useMemo(() => {
    const q = query.trim().toLowerCase();
    return jobs.filter((job) =>
      (statusFilter === 'All' || job.status === statusFilter) &&
      (categoryFilter === 'All' || job.job_category === categoryFilter) &&
      (!q || job.title.toLowerCase().includes(q) || (job.department || '').toLowerCase().includes(q)),
    );
  }, [jobs, statusFilter, categoryFilter, query]);

  const counts = useMemo(() => ({
    Open: jobs.filter((j) => j.status === 'Open').length,
    Closed: jobs.filter((j) => j.status === 'Closed').length,
  }), [jobs]);

  return (
    <div className="max-w-[1600px] mx-auto animate-fade-in">
      <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-(--text-primary)">Jobs</h1>
          <p className="text-(--text-secondary) mt-1">
            {loading ? 'Loading…' : `${counts.Open} open · ${counts.Closed} closed`}
          </p>
        </div>
        <Link to="/dashboard/jobs/create" className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-(--accent-primary) hover:bg-(--accent-hover) text-white! font-semibold shadow-lg shadow-(color:--accent-glow) transition">
          <Plus className="w-4 h-4" /> Post a job
        </Link>
      </div>

      {!loading && jobs.length === 0 ? (
        <div className="glass-card p-12 text-center">
          <Briefcase className="w-10 h-10 mx-auto text-(--text-muted)" />
          <p className="font-semibold text-(--text-primary) mt-3">No jobs posted yet</p>
          <p className="text-sm text-(--text-secondary) mt-1">Post your first role and it will appear on your careers page.</p>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap gap-3 mb-4">
            <label className="relative flex-1 min-w-48">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-(--text-muted)" />
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by title or department" aria-label="Search jobs" className="glass-input w-full pl-9 pr-3 py-2.5 text-sm" />
            </label>
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} aria-label="Status" className="glass-input px-3 py-2.5 text-sm">
              <option value="All">All statuses</option>
              <option value="Open">Open</option>
              <option value="Closed">Closed</option>
              <option value="Draft">Draft</option>
            </select>
            <select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} aria-label="Category" className="glass-input px-3 py-2.5 text-sm">
              <option value="All">All categories</option>
              <option value="Tech">Tech</option>
              <option value="Non-Tech">Non-Tech</option>
            </select>
          </div>

          <div className="glass-card overflow-x-auto hover:translate-y-0!">
            {loading ? (
              <div className="p-12 flex justify-center"><Spinner size={28} /></div>
            ) : (
              <table className="w-full text-left text-sm min-w-180">
                <thead>
                  <tr className="border-b border-(--border-color) text-(--text-muted) uppercase text-xs tracking-wide">
                    <th className="px-5 py-3 font-semibold">Job</th>
                    <th className="px-5 py-3 font-semibold">Type</th>
                    <th className="px-5 py-3 font-semibold">Status</th>
                    <th className="px-5 py-3 font-semibold">Posted</th>
                    <th className="px-5 py-3 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-(--border-color)">
                  {filteredJobs.map((job) => {
                    const expired = job.status === 'Open' && isPastDeadline(job.application_deadline);
                    return (
                      <tr key={job.id} className="hover:bg-(--bg-secondary)/50 transition-colors">
                        <td className="px-5 py-4">
                          <p className="font-semibold text-(--text-primary)">{job.title}</p>
                          <p className="text-xs text-(--text-secondary) mt-0.5">
                            {[job.department, job.location || 'Remote', job.job_category].filter(Boolean).join(' · ')}
                          </p>
                        </td>
                        <td className="px-5 py-4 text-(--text-secondary)">{[job.employment_type, job.work_mode].filter(Boolean).join(' · ') || '—'}</td>
                        <td className="px-5 py-4">
                          <span className={`px-2.5 py-1 rounded-full text-xs font-semibold ${STATUS_STYLES[job.status] ?? STATUS_STYLES.Closed}`}>{job.status}</span>
                          {expired && <span className="block text-xs text-amber-500 mt-1">Deadline passed</span>}
                        </td>
                        <td className="px-5 py-4 text-(--text-secondary)">{new Date(job.created_at).toLocaleDateString()}</td>
                        <td className="px-5 py-4">
                          <div className="flex items-center justify-end gap-2">
                            <Link to={`/dashboard/jobs/${job.id}/applicants`} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold hover:bg-(--accent-primary)/10">
                              <Users className="w-4 h-4" /> Applicants
                            </Link>
                            {isOrgAdmin && (
                              <Link to={`/dashboard/jobs/${job.id}/edit`} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold text-(--text-primary) hover:bg-(--bg-secondary)">
                                <Pencil className="w-4 h-4" /> Edit
                              </Link>
                            )}
                            {job.status === 'Open' ? (
                              <button onClick={() => setStatus(job, 'Closed')} className="px-3 py-1.5 rounded-lg font-semibold text-amber-500 hover:bg-amber-500/10">Close</button>
                            ) : (
                              <button onClick={() => setStatus(job, 'Open')} className="px-3 py-1.5 rounded-lg font-semibold text-(--success) hover:bg-(--success)/10">{job.status === 'Draft' ? 'Publish' : 'Reopen'}</button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {filteredJobs.length === 0 && (
                    <tr><td colSpan={5} className="px-5 py-12 text-center text-(--text-secondary)">No jobs match these filters.</td></tr>
                  )}
                </tbody>
              </table>
            )}
          </div>
        </>
      )}
    </div>
  );
};

export default JobManagement;
