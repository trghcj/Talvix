/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Search, MapPin, Building, Clock, ChevronRight, SlidersHorizontal, X } from 'lucide-react';
import { apiClient } from '../../services/api';
import { formatSalary, isPastDeadline } from '../../utils/safeUrl';

type JobType = Record<string, any>;

const EMPTY_FILTERS = {
  title: '',
  location: '',
  work_mode: '',
  employment_type: '',
  min_salary: '',
  status: 'Open',
  job_category: '',
};

const SELECTS: { name: keyof typeof EMPTY_FILTERS; label: string; options: string[] }[] = [
  { name: 'work_mode', label: 'All work modes', options: ['Remote', 'Hybrid', 'On-Site'] },
  { name: 'employment_type', label: 'All job types', options: ['Full Time', 'Part Time', 'Contract', 'Internship'] },
  { name: 'job_category', label: 'All categories', options: ['Tech', 'Non-Tech'] },
  { name: 'status', label: 'Open & closed', options: ['Open', 'Closed'] },
];

const timeAgo = (date?: string) => {
  if (!date) return '';
  const days = Math.floor((Date.now() - new Date(date).getTime()) / 86_400_000);
  if (days <= 0) return 'Posted today';
  if (days === 1) return 'Posted yesterday';
  if (days < 30) return `Posted ${days} days ago`;
  return `Posted ${new Date(date).toLocaleDateString()}`;
};

const JobBoard = () => {
  const [jobs, setJobs] = useState<JobType[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [filters, setFilters] = useState(EMPTY_FILTERS);

  useEffect(() => {
    const timeoutId = setTimeout(async () => {
      setLoading(true);
      setError(false);
      try {
        const params = new URLSearchParams(Object.entries(filters).filter(([, v]) => v !== ''));
        const response = await apiClient.get(`/api/jobs?${params}`);
        setJobs(response.data);
      } catch (err) {
        console.error('Error fetching jobs', err);
        setError(true);
      } finally {
        setLoading(false);
      }
    }, 300); // debounce typing
    return () => clearTimeout(timeoutId);
  }, [filters]);

  const handleFilterChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    setFilters((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const activeFilterCount = Object.entries(filters).filter(([k, v]) => v !== '' && v !== EMPTY_FILTERS[k as keyof typeof EMPTY_FILTERS]).length;

  return (
    <div className="max-w-[1600px] mx-auto animate-fade-in">
      <div className="mb-6">
        <h1 className="text-2xl sm:text-3xl font-bold text-(--text-primary)">Find your next role</h1>
        <p className="text-(--text-secondary) mt-1">
          {loading ? 'Searching…' : `${jobs.length} ${jobs.length === 1 ? 'job' : 'jobs'} match your search`}
        </p>
      </div>

      {/* Filters */}
      <div className="glass-card p-4 mb-6 space-y-3">
        <div className="flex flex-col md:flex-row gap-3">
          <label className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-(--text-muted)" />
            <input name="title" value={filters.title} placeholder="Job title or keyword" aria-label="Job title" onChange={handleFilterChange} className="glass-input w-full pl-9 pr-3 py-2.5 text-sm" />
          </label>
          <label className="relative md:w-56">
            <MapPin className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-(--text-muted)" />
            <input name="location" value={filters.location} placeholder="Location" aria-label="Location" onChange={handleFilterChange} className="glass-input w-full pl-9 pr-3 py-2.5 text-sm" />
          </label>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <SlidersHorizontal className="w-4 h-4 text-(--text-muted)" />
          {SELECTS.map(({ name, label, options }) => (
            <select key={name} name={name} value={filters[name]} onChange={handleFilterChange} aria-label={label} className="glass-input px-3 py-2 text-sm cursor-pointer">
              <option value="">{label}</option>
              {options.map((o) => <option key={o} value={o}>{o}</option>)}
            </select>
          ))}
          <input type="number" min={0} name="min_salary" value={filters.min_salary} placeholder="Min salary" aria-label="Minimum salary" onChange={handleFilterChange} className="glass-input px-3 py-2 text-sm w-36" />
          {activeFilterCount > 0 && (
            <button type="button" onClick={() => setFilters(EMPTY_FILTERS)} className="inline-flex items-center gap-1 px-3 py-2 text-sm font-semibold text-(--text-secondary) hover:text-(--text-primary)">
              <X className="w-4 h-4" /> Clear
            </button>
          )}
        </div>
      </div>

      {/* Results */}
      {loading ? (
        <div className="grid gap-4">
          {[0, 1, 2].map((i) => <div key={i} className="h-32 rounded-2xl bg-(--bg-card) border border-(--border-color) animate-pulse" />)}
        </div>
      ) : error ? (
        <div className="glass-card p-10 text-center text-(--text-secondary)">Couldn't load jobs. Please check your connection and try again.</div>
      ) : jobs.length === 0 ? (
        <div className="glass-card p-10 text-center">
          <p className="font-semibold text-(--text-primary)">No jobs match these filters</p>
          <p className="text-sm text-(--text-secondary) mt-1">Try removing a filter or searching for a broader title.</p>
        </div>
      ) : (
        <ul className="grid gap-4">
          {jobs.map((job) => {
            const closed = job.status === 'Closed' || isPastDeadline(job.application_deadline);
            const salary = formatSalary(job.salary_min, job.salary_max, job.currency);
            return (
              <li key={job.id}>
                <Link
                  to={`/dashboard/candidate/jobs/${job.id}`}
                  className={`group glass-card flex flex-col md:flex-row md:items-center gap-4 p-5 text-inherit! ${closed ? 'opacity-60' : ''}`}
                >
                  <div className="w-12 h-12 rounded-xl bg-(--bg-secondary) flex items-center justify-center shrink-0 overflow-hidden">
                    {job.organization?.logo_url ? (
                      <img src={job.organization.logo_url} alt="" className="w-full h-full object-contain bg-white p-1" />
                    ) : (
                      <span className="text-lg font-bold text-(--accent-primary)">{job.organization?.name?.[0] || '?'}</span>
                    )}
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-lg font-bold text-(--text-primary) group-hover:text-(--accent-primary) transition-colors">{job.title}</h3>
                      {closed && <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-(--error)/15 text-(--error)">Closed</span>}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-(--text-secondary)">
                      {job.organization?.name && <span className="font-medium">{job.organization.name}</span>}
                      {job.department && <span className="inline-flex items-center gap-1"><Building className="w-3.5 h-3.5" />{job.department}</span>}
                      <span className="inline-flex items-center gap-1"><MapPin className="w-3.5 h-3.5" />{job.location || 'Remote'}</span>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {[job.employment_type, job.work_mode, job.job_level, job.job_category].filter(Boolean).map((tag: string) => (
                        <span key={tag} className="px-2.5 py-1 rounded-full text-xs font-medium bg-(--bg-secondary) text-(--text-secondary)">{tag}</span>
                      ))}
                      {salary && <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-(--success)/15 text-(--success)">{salary}</span>}
                    </div>
                  </div>

                  <div className="flex md:flex-col items-center md:items-end justify-between gap-2 shrink-0 text-xs text-(--text-muted)">
                    <span>
                      {job.application_deadline && !closed ? (
                        <span className="inline-flex items-center gap-1 text-amber-500 font-medium">
                          <Clock className="w-3.5 h-3.5" /> Closes {new Date(job.application_deadline).toLocaleDateString()}
                        </span>
                      ) : timeAgo(job.created_at)}
                    </span>
                    <span className="inline-flex items-center gap-1 text-sm font-semibold text-(--accent-primary)">
                      {closed ? 'View' : 'View & apply'} <ChevronRight className="w-4 h-4" />
                    </span>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};

export default JobBoard;
