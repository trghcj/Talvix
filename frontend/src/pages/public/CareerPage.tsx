import { useState, useEffect, useMemo } from 'react';
import { useParams, Link } from 'react-router-dom';
import axios from 'axios';
import { Briefcase, MapPin, Building, ChevronRight, Globe, Search, Clock, Users } from 'lucide-react';
import { safeUrl, readableTextOn, formatSalary } from '../../utils/safeUrl';

const API_URL = import.meta.env.VITE_API_URL || 'https://talvix-api.onrender.com';

export interface PublicJob {
  id: string | number;
  title: string;
  department?: string;
  location?: string;
  work_mode?: string;
  employment_type?: string;
  job_level?: string;
  salary_min?: number;
  salary_max?: number;
  currency?: string;
  application_deadline?: string;
  created_at?: string;
}

interface PublicCareerPageData {
  career_page: {
    title: string;
    description: string;
    logo_url: string;
    website_url: string;
    primary_color: string;
  };
  organization_name: string;
  organization?: { industry?: string | null; company_size?: string | null; headquarters?: string | null } | null;
  jobs: PublicJob[];
}

const DEFAULT_COLOR = '#3B82F6';

export default function CareerPage() {
  const { slug } = useParams<{ slug: string }>();
  const [data, setData] = useState<PublicCareerPageData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [query, setQuery] = useState('');

  useEffect(() => {
    const fetchPage = async () => {
      try {
        const response = await axios.get(`${API_URL}/api/public/careers/${encodeURIComponent(slug || '')}`);
        setData(response.data);
        document.title = response.data.career_page.title || `Careers at ${response.data.organization_name}`;
      } catch (err) {
        console.error('Failed to load career page', err);
        setError(true);
      } finally {
        setLoading(false);
      }
    };
    fetchPage();
  }, [slug]);

  const filteredJobs = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!data) return [];
    if (!q) return data.jobs;
    return data.jobs.filter((job) =>
      [job.title, job.department, job.location, job.work_mode, job.employment_type]
        .filter(Boolean)
        .some((field) => field!.toLowerCase().includes(q)),
    );
  }, [data, query]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-app">
        <div className="animate-spin rounded-full h-12 w-12 border-2 border-(--border-color) border-t-(--accent-primary)" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 bg-app px-4 text-center">
        <Briefcase className="w-12 h-12 text-(--text-muted)" />
        <h1 className="text-3xl font-bold text-(--text-primary)">Career page not found</h1>
        <p className="text-(--text-secondary)">This link may be out of date, or the company has renamed its page.</p>
        <Link to="/login" className="mt-4 font-semibold">Go to Talvix</Link>
      </div>
    );
  }

  const { career_page, organization_name, organization, jobs } = data;
  const facts = [
    organization?.industry && { icon: Briefcase, text: organization.industry },
    organization?.company_size && { icon: Users, text: `${organization.company_size} people` },
    organization?.headquarters && { icon: MapPin, text: organization.headquarters },
  ].filter(Boolean) as { icon: typeof Briefcase; text: string }[];
  const brand = /^#[0-9a-f]{6}$/i.test(career_page.primary_color) ? career_page.primary_color : DEFAULT_COLOR;
  const onBrand = readableTextOn(brand);
  const website = safeUrl(career_page.website_url);
  const logo = safeUrl(career_page.logo_url);
  const departments = new Set(jobs.map((j) => j.department).filter(Boolean)).size;

  return (
    <div className="min-h-screen bg-app flex flex-col">
      {/* Hero */}
      <header
        className="relative overflow-hidden"
        style={{ background: `linear-gradient(135deg, ${brand} 0%, ${brand}CC 55%, ${brand}99 100%)`, color: onBrand }}
      >
        <div className="absolute -top-24 -right-24 w-96 h-96 rounded-full opacity-20" style={{ background: onBrand }} />
        <div className="absolute -bottom-32 -left-16 w-80 h-80 rounded-full opacity-10" style={{ background: onBrand }} />

        <div className="relative max-w-5xl mx-auto px-4 sm:px-6 pt-10 pb-24">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              {logo && (
                <img
                  src={logo}
                  alt={`${organization_name} logo`}
                  className="w-12 h-12 rounded-xl object-contain bg-white p-1.5 shadow-md shrink-0"
                  onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
                />
              )}
              <span className="text-lg font-bold truncate">{organization_name}</span>
            </div>
            {website && (
              <a
                href={website}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold backdrop-blur-sm transition hover:opacity-90 shrink-0"
                style={{ color: onBrand, background: `${onBrand}22`, border: `1px solid ${onBrand}44` }}
              >
                <Globe className="w-4 h-4" /> <span className="hidden sm:inline">Visit website</span>
              </a>
            )}
          </div>

          <h1 className="mt-12 text-4xl sm:text-5xl font-extrabold tracking-tight max-w-3xl leading-tight">
            {career_page.title || `Careers at ${organization_name}`}
          </h1>
          <p className="mt-4 text-lg opacity-90">
            {jobs.length === 0
              ? 'No open roles right now — check back soon.'
              : `${jobs.length} open ${jobs.length === 1 ? 'role' : 'roles'}${departments > 1 ? ` across ${departments} teams` : ''}`}
          </p>
        </div>
      </header>

      <main className="grow max-w-5xl w-full mx-auto px-4 sm:px-6 -mt-14 relative z-10 pb-16">
        {/* About */}
        <section className="bg-(--bg-card) rounded-2xl shadow-xl border border-(--border-color) p-6 sm:p-8 mb-10">
          <h2 className="text-xl font-bold text-(--text-primary) mb-3">About {organization_name}</h2>
          {facts.length > 0 && (
            <ul className="flex flex-wrap gap-2 mb-4">
              {facts.map(({ icon: Icon, text }) => (
                <li key={text} className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-sm font-medium bg-(--bg-secondary) text-(--text-secondary)">
                  <Icon className="w-3.5 h-3.5" style={{ color: brand }} /> {text}
                </li>
              ))}
            </ul>
          )}
          <p className="text-(--text-secondary) whitespace-pre-wrap leading-relaxed">
            {career_page.description || 'Welcome to our career page! Check out our open positions below.'}
          </p>
        </section>

        {/* Jobs */}
        <section>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
            <h2 className="text-2xl font-bold text-(--text-primary) flex items-center gap-3">
              <Briefcase className="w-6 h-6" style={{ color: brand }} />
              Open positions
            </h2>
            {jobs.length > 3 && (
              <label className="relative sm:w-72">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-(--text-muted)" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search roles, teams, locations"
                  aria-label="Search open positions"
                  className="glass-input w-full pl-9 pr-3 py-2.5 text-sm"
                />
              </label>
            )}
          </div>

          {filteredJobs.length === 0 ? (
            <div className="text-center py-16 bg-(--bg-card) rounded-2xl border border-dashed border-(--border-color-light)">
              <p className="text-(--text-primary) font-semibold">
                {jobs.length === 0 ? "We don't have any open positions at the moment." : 'No roles match your search.'}
              </p>
              <p className="text-(--text-secondary) mt-1 text-sm">
                {jobs.length === 0 ? 'Please check back later!' : 'Try a different keyword.'}
              </p>
            </div>
          ) : (
            <ul className="grid gap-4">
              {filteredJobs.map((job) => {
                const salary = formatSalary(job.salary_min, job.salary_max, job.currency);
                return (
                  <li key={job.id}>
                    <Link
                      to={`/dashboard/candidate/jobs/${job.id}`}
                      className="group flex flex-col md:flex-row md:items-center justify-between gap-4 bg-(--bg-card) border border-(--border-color) rounded-2xl p-5 sm:p-6 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg"
                      style={{ ['--brand' as string]: brand }}
                    >
                      <div className="min-w-0">
                        <h3 className="text-lg font-bold text-(--text-primary) group-hover:text-(--brand) transition-colors">
                          {job.title}
                        </h3>
                        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-(--text-secondary)">
                          {job.department && (
                            <span className="inline-flex items-center gap-1.5"><Building className="w-4 h-4" />{job.department}</span>
                          )}
                          {job.location && (
                            <span className="inline-flex items-center gap-1.5"><MapPin className="w-4 h-4" />{job.location}</span>
                          )}
                          {job.application_deadline && (
                            <span className="inline-flex items-center gap-1.5">
                              <Clock className="w-4 h-4" />
                              Apply by {new Date(job.application_deadline).toLocaleDateString(undefined, { dateStyle: 'medium' })}
                            </span>
                          )}
                        </div>
                        <div className="mt-3 flex flex-wrap gap-2">
                          {[job.work_mode, job.employment_type, job.job_level].filter(Boolean).map((tag) => (
                            <span key={tag} className="px-2.5 py-1 rounded-full text-xs font-semibold bg-(--bg-secondary) text-(--text-secondary)">
                              {tag}
                            </span>
                          ))}
                          {salary && (
                            <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-(--success)/15 text-(--success)">
                              {salary}
                            </span>
                          )}
                        </div>
                      </div>

                      <span
                        className="inline-flex items-center justify-center gap-1 px-5 py-2.5 text-sm font-semibold rounded-xl shadow-sm shrink-0 transition group-hover:gap-2"
                        style={{ backgroundColor: brand, color: onBrand }}
                      >
                        View &amp; apply <ChevronRight className="w-4 h-4" />
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </main>

      <footer className="py-8 text-center text-sm text-(--text-muted) border-t border-(--border-color)">
        Powered by <span className="font-bold text-(--text-secondary)">Talvix</span>
      </footer>
    </div>
  );
}
