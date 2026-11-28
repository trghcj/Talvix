import React, { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Briefcase, Camera, FileText, GraduationCap, Mail, Pencil, Phone, Sparkles, UploadCloud, Wrench } from 'lucide-react';
import { apiClient } from '../services/api';
import { useAuthStore } from '../store/authStore';
import { useApiData } from '../hooks/useApiData';
import { apiErrorMessage, type Candidate } from '../types/api';
import { Avatar, Badge, EmptyState, PageLoader, Panel, Spinner } from '../components/ui/kit';
import { buttonStyles } from '../components/ui/styles';
import { safeUrl } from '../utils/safeUrl';

const MAX_RESUME_MB = 5;
const MAX_IMAGE_MB = 2;

interface ExperienceEntry { title: string; subtitle?: string; dates?: string; points: string[] }

const BULLET = /^[•\-*▪◦●➢✓]\s*/;
const MONTH = '(?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\\.?\\s*|\\d{1,2}\\s*/\\s*)';
const DATE_RANGE = new RegExp(`${MONTH}?(?:19|20)\\d{2}\\s*(?:-|–|—|to)\\s*(?:${MONTH}?(?:19|20)\\d{2}|present|current|now|till date)`, 'i');
const SENTENCE_END = /[.!?;]$/;

/** "Pragmys | Technical Intern 08/2026 - Present" -> title, role and dates. */
const toEntry = (line: string): ExperienceEntry => {
  const dates = line.match(DATE_RANGE)?.[0];
  const rest = (dates ? line.replace(dates, '') : line).replace(/[\s|,–—-]+$/, '').trim();
  const parts = rest.split(/\s+\|\s+|\s[–—-]\s/).map((p) => p.trim()).filter(Boolean);
  return { title: parts[0] || rest, subtitle: parts.slice(1).join(' · ') || undefined, dates, points: [] };
};

const isTitle = (line: string) =>
  (DATE_RANGE.test(line) && line.split(/\s+/).length <= 16) ||
  (line.split(/\s+/).length <= 8 && !SENTENCE_END.test(line) && /^[A-Z0-9]/.test(line));

/**
 * Turns experience text into entries with bullet points. New uploads arrive as title lines
 * and "• " bullets; older ones are raw PDF lines, so wrapped sentences are rejoined here too.
 */
const parseExperience = (text: string): ExperienceEntry[] => {
  const entries: ExperienceEntry[] = [];
  let current: ExperienceEntry | null = null;
  const addPoint = (point: string) => {
    if (!current) { current = { title: 'Experience', points: [] }; entries.push(current); }
    current.points.push(point);
  };
  for (const raw of text.split('\n')) {
    const line = raw.trim().replace(/\s+/g, ' ');
    if (!line) continue;
    const entry = current as ExperienceEntry | null;
    const last = entry?.points[entry.points.length - 1];
    const titleLike = DATE_RANGE.test(line) || line.includes(' | ');
    if (BULLET.test(line)) {
      const body = line.replace(BULLET, '');
      if (DATE_RANGE.test(body) && isTitle(body)) { current = toEntry(body); entries.push(current); }
      else addPoint(body);
    } else if (entry && last !== undefined && (/^[a-z(]/.test(line) || (!SENTENCE_END.test(last) && !titleLike))) {
      entry.points[entry.points.length - 1] = `${last} ${line}`; // wrapped line
    } else if (entry && !entry.points.length && !entry.dates && DATE_RANGE.test(line) && DATE_RANGE.exec(line)?.[0] === line) {
      entry.dates = line; // dates on their own line under the title
    } else if (isTitle(line)) {
      current = toEntry(line);
      entries.push(current);
    } else {
      addPoint(line);
    }
  }
  return entries;
};

export const CandidateProfileView = () => {
  const { user, dbUser } = useAuthStore();
  const { data: profile, loading, setData } = useApiData<Candidate>('/api/candidate/profile');
  const [uploading, setUploading] = useState(false);
  const resumeInput = useRef<HTMLInputElement>(null);

  const experience = useMemo(() => parseExperience(profile?.experience || ''), [profile?.experience]);

  const upload = async (endpoint: string, file: File, success: string) => {
    const formData = new FormData();
    formData.append('file', file);
    const res = await apiClient.post<Candidate>(endpoint, formData);
    setData(() => res.data);
    toast.success(success);
  };

  const handleResumeUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.pdf')) return void toast.error('Please upload your resume as a PDF.');
    if (file.size > MAX_RESUME_MB * 1024 * 1024) return void toast.error(`Resumes must be under ${MAX_RESUME_MB} MB.`);
    setUploading(true);
    try {
      await upload('/api/candidate/resume', file, 'Resume uploaded — your profile was updated from it.');
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to upload resume.'));
    } finally {
      setUploading(false);
    }
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) return void toast.error('Please choose an image file.');
    if (file.size > MAX_IMAGE_MB * 1024 * 1024) return void toast.error(`Images must be under ${MAX_IMAGE_MB} MB.`);
    try {
      await upload('/api/candidate/profile-picture', file, 'Profile photo updated');
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to upload photo.'));
    }
  };

  if (loading) return <PageLoader />;

  const name = dbUser?.name || user?.displayName || user?.email?.split('@')[0] || 'Your profile';
  const skills = (profile?.skills || '').split(',').map((s) => s.trim()).filter(Boolean);
  const resume = safeUrl(profile?.resume_url);
  const checklist = [
    { done: !!resume, label: 'Upload your resume' },
    { done: !!profile?.phone, label: 'Add a phone number' },
    { done: !!profile?.education, label: 'Add your education' },
    { done: skills.length > 0, label: 'List your skills' },
    { done: !!profile?.experience, label: 'Describe your experience' },
    { done: !!profile?.profile_picture_url, label: 'Add a profile photo' },
  ];
  const completion = Math.round((checklist.filter((c) => c.done).length / checklist.length) * 100);

  return (
    <div className="max-w-6xl mx-auto animate-fade-in space-y-6">
      {/* Hero */}
      <section className="rounded-3xl overflow-hidden bg-(--bg-card) border border-(--border-color) shadow-(--shadow-sm)">
        <div className="h-32 sm:h-40 bg-linear-to-r from-[#0645D6] via-[#2563EB] to-[#7C3AED] relative">
          <div className="absolute inset-0 opacity-30 bg-[radial-gradient(circle_at_20%_20%,white,transparent_45%)]" />
        </div>
        <div className="px-5 sm:px-8 pb-6">
          <div className="flex flex-col sm:flex-row sm:items-end gap-4 -mt-12 sm:-mt-14">
            <label className="relative w-28 h-28 rounded-full ring-4 ring-(--bg-card) cursor-pointer group shrink-0" title="Change photo">
              <Avatar name={name} src={profile?.profile_picture_url} size={112} />
              <span className="absolute inset-0 rounded-full bg-black/50 flex items-center justify-center opacity-0 group-hover:opacity-100 transition">
                <Camera className="w-6 h-6 text-white" />
              </span>
              <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="sr-only" onChange={handlePhotoUpload} />
            </label>
            <div className="flex-1 min-w-0 sm:pb-1">
              <h1 className="text-2xl sm:text-3xl font-bold text-(--text-primary) truncate">{name}</h1>
              <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-(--text-secondary)">
                {user?.email && <span className="inline-flex items-center gap-1.5"><Mail className="w-4 h-4" />{user.email}</span>}
                {profile?.phone && <span className="inline-flex items-center gap-1.5"><Phone className="w-4 h-4" />{profile.phone}</span>}
              </div>
            </div>
            <div className="flex flex-wrap gap-2 sm:pb-1">
              <Link to="/dashboard" className={buttonStyles.secondary}><Pencil className="w-4 h-4" /> Edit details</Link>
              {resume && <a href={resume} target="_blank" rel="noopener noreferrer" className={buttonStyles.secondary}><FileText className="w-4 h-4" /> Resume</a>}
              <button onClick={() => resumeInput.current?.click()} disabled={uploading} className={buttonStyles.primary}>
                {uploading ? <Spinner size={16} /> : <><UploadCloud className="w-4 h-4" /> {resume ? 'Replace resume' : 'Upload resume'}</>}
              </button>
              <input ref={resumeInput} type="file" accept="application/pdf,.pdf" className="sr-only" onChange={handleResumeUpload} />
            </div>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <Panel title={<span className="inline-flex items-center gap-2"><Briefcase className="w-4 h-4 text-(--accent-primary)" /> Experience</span>}>
            {experience.length === 0 ? (
              <EmptyState icon={Briefcase} title="No experience added yet" description="Upload your resume to fill this in automatically, or write it yourself." action={<Link to="/dashboard" className={buttonStyles.secondary}>Add experience</Link>} />
            ) : (
              <ol className="relative">
                {experience.map((entry, i) => (
                  <li key={i} className="relative pl-8 pb-6 last:pb-0">
                    {i < experience.length - 1 && <span className="absolute left-[7px] top-5 bottom-0 w-px bg-(--border-color-light)" />}
                    <span className="absolute left-0 top-1.5 w-[15px] h-[15px] rounded-full border-[3px] border-(--accent-primary) bg-(--bg-card)" />
                    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                      <h3 className="font-semibold text-(--text-primary)">{entry.title}</h3>
                      {entry.dates && <span className="text-xs font-medium text-(--text-muted) whitespace-nowrap">{entry.dates.replace(/\s*[–—-]\s*|\s+to\s+/i, ' – ')}</span>}
                    </div>
                    {entry.subtitle && <p className="text-sm text-(--accent-primary) font-medium">{entry.subtitle}</p>}
                    {entry.points.length > 0 && (
                      <ul className="mt-2 space-y-1.5">
                        {entry.points.map((point, j) => (
                          <li key={j} className="flex gap-2 text-sm text-(--text-secondary) leading-relaxed">
                            <span className="mt-2 w-1 h-1 rounded-full bg-(--text-muted) shrink-0" />
                            {point}
                          </li>
                        ))}
                      </ul>
                    )}
                  </li>
                ))}
              </ol>
            )}
          </Panel>

          <Panel title={<span className="inline-flex items-center gap-2"><GraduationCap className="w-4 h-4 text-(--accent-primary)" /> Education</span>}>
            {profile?.education ? (
              <div className="flex items-start gap-4">
                <span className="w-11 h-11 rounded-xl bg-(--accent-primary)/12 text-(--accent-primary) flex items-center justify-center shrink-0"><GraduationCap className="w-5 h-5" /></span>
                <p className="font-medium text-(--text-primary) pt-2.5">{profile.education}</p>
              </div>
            ) : (
              <p className="text-sm text-(--text-secondary)">Not added yet.</p>
            )}
          </Panel>
        </div>

        <div className="space-y-6">
          <Panel title="Profile strength">
            <div className="flex items-center gap-4 mb-5">
              <div className="relative w-16 h-16 shrink-0">
                <svg viewBox="0 0 36 36" className="w-16 h-16 -rotate-90">
                  <circle cx="18" cy="18" r="15.5" fill="none" stroke="var(--bg-secondary)" strokeWidth="4" />
                  <circle cx="18" cy="18" r="15.5" fill="none" stroke="var(--accent-primary)" strokeWidth="4" strokeLinecap="round" strokeDasharray={`${completion * 0.974} 100`} />
                </svg>
                <span className="absolute inset-0 flex items-center justify-center text-sm font-bold text-(--text-primary)">{completion}%</span>
              </div>
              <p className="text-sm text-(--text-secondary)">
                {completion === 100 ? 'Your profile is complete. Recruiters see everything they need.' : 'Complete profiles get higher match scores with recruiters.'}
              </p>
            </div>
            <ul className="space-y-2">
              {checklist.map(({ done, label }) => (
                <li key={label} className={`flex items-center gap-2.5 text-sm ${done ? 'text-(--text-muted) line-through' : 'text-(--text-primary)'}`}>
                  <span className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${done ? 'bg-(--success) border-(--success)' : 'border-(--border-color-light)'}`}>
                    {done && <svg viewBox="0 0 12 12" className="w-2.5 h-2.5 text-white"><path d="M2 6l3 3 5-6" fill="none" stroke="currentColor" strokeWidth="2" /></svg>}
                  </span>
                  {label}
                </li>
              ))}
            </ul>
          </Panel>

          <Panel title={<span className="inline-flex items-center gap-2"><Wrench className="w-4 h-4 text-(--accent-primary)" /> Skills</span>}>
            {skills.length ? (
              <div className="flex flex-wrap gap-2">
                {skills.map((skill) => <Badge key={skill} tone="blue">{skill}</Badge>)}
              </div>
            ) : (
              <p className="text-sm text-(--text-secondary) flex items-start gap-2">
                <Sparkles className="w-4 h-4 mt-0.5 text-(--accent-primary) shrink-0" />
                Upload your resume and we'll detect your skills automatically.
              </p>
            )}
          </Panel>
        </div>
      </div>
    </div>
  );
};
