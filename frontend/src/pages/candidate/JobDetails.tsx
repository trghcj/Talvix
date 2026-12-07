import { useEffect, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import DOMPurify from 'dompurify';
import toast from 'react-hot-toast';
import { ArrowLeft, Briefcase, Building, Clock, FileText, Globe, MapPin, Users, Wallet, GraduationCap } from 'lucide-react';
import { apiClient } from '../../services/api';
import { formatSalary, isPastDeadline, safeUrl } from '../../utils/safeUrl';

interface JobData {
  title: string;
  department?: string;
  location?: string;
  employment_type?: string;
  work_mode?: string;
  experience_required?: string;
  job_level?: string;
  salary_min?: number;
  salary_max?: number;
  currency?: string;
  openings?: number;
  skills_required?: string;
  description: string;
  application_deadline?: string;
  jd_pdf_url?: string;
  job_category?: string;
  status: string;
  organization?: { name: string; logo_url?: string; website_url?: string };
}

const JobDetails = () => {
  const { jobId } = useParams<{ jobId: string }>();
  const navigate = useNavigate();
  const [job, setJob] = useState<JobData | null>(null);
  const [loading, setLoading] = useState(true);
  const [applying, setApplying] = useState(false);

  useEffect(() => {
    const fetchJob = async () => {
      try {
        const response = await apiClient.get(`/api/jobs/${jobId}`);
        setJob(response.data);
      } catch (error) {
        console.error(error);
      } finally {
        setLoading(false);
      }
    };
    fetchJob();
  }, [jobId]);

  const handleApply = async () => {
    try {
      setApplying(true);
      await apiClient.post('/api/applications', { job_id: Number(jobId) });
      toast.success('Application sent! Good luck.');
      navigate('/dashboard/candidate/applications');
    } catch (err: unknown) {
      const detail = (err as { response?: { data?: { detail?: unknown } } })?.response?.data?.detail;
      toast.error(typeof detail === 'string' ? detail : 'Failed to apply. Please complete your profile first.');
    } finally {
      setApplying(false);
    }
  };

  if (loading) {
    return <div className="max-w-[1600px] mx-auto h-96 rounded-2xl bg-(--bg-card) border border-(--border-color) animate-pulse" />;
  }

  if (!job) {
    return (
      <div className="max-w-xl mx-auto glass-card p-10 text-center">
        <p className="font-semibold text-(--text-primary)">This job is no longer available</p>
        <p className="text-sm text-(--text-secondary) mt-1">It may have been filled or taken down.</p>
        <Link to="/dashboard/candidate/jobs" className="inline-block mt-4 font-semibold">Browse other jobs</Link>
      </div>
    );
  }

  const isClosed = job.status === 'Closed' || isPastDeadline(job.application_deadline);
  const salary = formatSalary(job.salary_min, job.salary_max, job.currency);
  const website = safeUrl(job.organization?.website_url);
  const jdPdf = safeUrl(job.jd_pdf_url);
  const skills = (job.skills_required || '').split(',').map((s) => s.trim()).filter(Boolean);

  const facts = [
    { icon: Briefcase, label: 'Job type', value: job.employment_type },
    { icon: MapPin, label: 'Work mode', value: job.work_mode },
    { icon: GraduationCap, label: 'Experience', value: job.experience_required || job.job_level },
    { icon: Wallet, label: 'Salary / stipend', value: salary || 'Not disclosed' },
    { icon: Users, label: 'Openings', value: job.openings ? String(job.openings) : undefined },
  ].filter((f) => f.value);

  const applyButton = (
    <button
      onClick={handleApply}
      disabled={applying || isClosed}
      className="w-full px-6 py-3 rounded-xl font-bold text-white bg-(--accent-primary) hover:bg-(--accent-hover) shadow-lg shadow-(--accent-glow) transition disabled:bg-(--bg-secondary) disabled:text-(--text-muted) disabled:shadow-none disabled:cursor-not-allowed"
    >
      {isClosed ? 'Applications closed' : applying ? 'Applying…' : 'Apply now'}
    </button>
  );

  return (
    <div className="max-w-[1600px] mx-auto animate-fade-in">
      <Link to="/dashboard/candidate/jobs" className="inline-flex items-center gap-1.5 text-sm font-medium text-(--text-secondary)! hover:text-(--text-primary)! mb-4">
        <ArrowLeft className="w-4 h-4" /> Back to jobs
      </Link>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          {/* Header */}
          <section className="glass-card p-6 sm:p-8">
            <div className="flex items-start gap-4">
              <div className="w-14 h-14 rounded-xl bg-(--bg-secondary) flex items-center justify-center shrink-0 overflow-hidden">
                {safeUrl(job.organization?.logo_url) ? (
                  <img src={safeUrl(job.organization?.logo_url)} alt="" className="w-full h-full object-contain bg-white p-1" />
                ) : (
                  <span className="text-xl font-bold text-(--accent-primary)">{job.organization?.name?.[0] || '?'}</span>
                )}
              </div>
              <div className="min-w-0">
                <h1 className="text-2xl sm:text-3xl font-bold text-(--text-primary) leading-tight">{job.title}</h1>
                <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-(--text-secondary)">
                  {job.organization?.name && (
                    website ? (
                      <a href={website} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-medium">
                        {job.organization.name} <Globe className="w-3.5 h-3.5" />
                      </a>
                    ) : <span className="font-medium">{job.organization.name}</span>
                  )}
                  {job.department && <span className="inline-flex items-center gap-1"><Building className="w-4 h-4" />{job.department}</span>}
                  <span className="inline-flex items-center gap-1"><MapPin className="w-4 h-4" />{job.location || 'Remote'}</span>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {job.job_category && <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-(--accent-primary)/15 text-(--accent-primary)">{job.job_category}</span>}
                  {isClosed && <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-(--error)/15 text-(--error)">Closed</span>}
                </div>
              </div>
            </div>
          </section>

          {/* Description */}
          <section className="glass-card p-6 sm:p-8">
            <h2 className="text-xl font-bold text-(--text-primary) mb-4">About the role</h2>
            <div
              className="job-description text-(--text-secondary) leading-relaxed"
              dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(job.description) }}
            />
            {skills.length > 0 && (
              <>
                <h3 className="text-lg font-semibold text-(--text-primary) mt-8 mb-3">Skills we're looking for</h3>
                <div className="flex flex-wrap gap-2">
                  {skills.map((skill) => (
                    <span key={skill} className="px-3 py-1 rounded-full text-sm font-medium bg-(--bg-secondary) text-(--text-primary) border border-(--border-color)">{skill}</span>
                  ))}
                </div>
              </>
            )}
          </section>
        </div>

        {/* Sidebar */}
        <aside className="space-y-4 lg:sticky lg:top-6 self-start">
          <section className="glass-card p-6 space-y-5">
            {applyButton}
            {job.application_deadline && (
              <p className={`flex items-center gap-2 text-sm font-medium ${isClosed ? 'text-(--error)' : 'text-amber-500'}`}>
                <Clock className="w-4 h-4" />
                {isClosed ? 'Closed on ' : 'Apply by '}
                {new Date(job.application_deadline).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}
              </p>
            )}
            <dl className="space-y-4 pt-1">
              {facts.map(({ icon: Icon, label, value }) => (
                <div key={label} className="flex items-start gap-3">
                  <Icon className="w-5 h-5 mt-0.5 text-(--text-muted) shrink-0" />
                  <div>
                    <dt className="text-xs uppercase tracking-wide text-(--text-muted)">{label}</dt>
                    <dd className="font-semibold text-(--text-primary)">{value}</dd>
                  </div>
                </div>
              ))}
            </dl>
            {jdPdf && (
              <a href={jdPdf} target="_blank" rel="noopener noreferrer" className="flex items-center justify-center gap-2 w-full px-4 py-2.5 rounded-xl border border-(--border-color) bg-(--bg-surface) text-(--text-primary)! font-semibold hover:bg-(--bg-secondary) transition">
                <FileText className="w-4 h-4" /> Full job description (PDF)
              </a>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
};

export default JobDetails;
