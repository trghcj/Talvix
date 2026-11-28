import React, { useState, useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { FileText, UploadCloud, Camera, CheckCircle2, Briefcase, ArrowRight, Sparkles } from 'lucide-react';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { apiClient } from '../services/api';
import { useAuthStore } from '../store/authStore';

const MAX_RESUME_MB = 5;
const MAX_IMAGE_MB = 2;

type Profile = { phone: string; education: string; skills: string; experience: string };
type ApplicationSummary = {
  id: number;
  status: string;
  current_stage?: string;
  applied_at: string;
  job?: { title?: string; organization?: { name?: string } };
};

const errorMessage = (err: unknown, fallback: string): string => {
  const detail = (err as { response?: { data?: { detail?: unknown } } })?.response?.data?.detail;
  return typeof detail === 'string' ? detail : fallback;
};

const statusTone = (status: string) =>
  status === 'Rejected' || status === 'Withdrawn'
    ? 'bg-(--error)/15 text-(--error)'
    : status === 'Hired' || status === 'Offer Extended'
      ? 'bg-(--success)/15 text-(--success)'
      : 'bg-(--accent-primary)/15 text-(--accent-primary)';

const textareaClass = 'input-field w-full min-h-24 resize-y';

export const CandidateDashboard = () => {
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const resumeInput = useRef<HTMLInputElement>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  const [profile, setProfile] = useState<Profile>({ phone: '', education: '', skills: '', experience: '' });
  const [resumeUrl, setResumeUrl] = useState<string | null>(null);
  const [profilePictureUrl, setProfilePictureUrl] = useState<string | null>(null);
  const [applications, setApplications] = useState<ApplicationSummary[]>([]);

  const applyProfile = (data: Partial<Profile> & { resume_url?: string; profile_picture_url?: string }) => {
    setProfile({
      phone: data.phone || '',
      education: data.education || '',
      skills: data.skills || '',
      experience: data.experience || '',
    });
    setResumeUrl(data.resume_url || null);
    setProfilePictureUrl(data.profile_picture_url || null);
  };

  useEffect(() => {
    Promise.all([
      apiClient.get('/api/candidate/profile').then((res) => applyProfile(res.data)),
      apiClient.get('/api/applications').then((res) => setApplications(res.data)),
    ])
      .catch((err) => {
        console.error('Failed to load dashboard', err);
        toast.error('Could not load your profile. Please refresh.');
      })
      .finally(() => setLoading(false));
  }, []);

  const update = (field: keyof Profile) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setProfile((prev) => ({ ...prev, [field]: e.target.value }));

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiClient.put('/api/candidate/profile', profile);
      toast.success('Profile saved');
    } catch (err) {
      toast.error(errorMessage(err, 'Failed to update profile.'));
    } finally {
      setSaving(false);
    }
  };

  const handleProfilePictureUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) return void toast.error('Please choose an image file.');
    if (file.size > MAX_IMAGE_MB * 1024 * 1024) return void toast.error(`Images must be under ${MAX_IMAGE_MB} MB.`);

    const formData = new FormData();
    formData.append('file', file);
    try {
      const res = await apiClient.post('/api/candidate/profile-picture', formData);
      setProfilePictureUrl(res.data.profile_picture_url);
      toast.success('Profile picture updated');
    } catch (err) {
      toast.error(errorMessage(err, 'Failed to upload profile picture.'));
    }
  };

  const handleResumeUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.pdf')) return void toast.error('Please upload your resume as a PDF.');
    if (file.size > MAX_RESUME_MB * 1024 * 1024) return void toast.error(`Resumes must be under ${MAX_RESUME_MB} MB.`);

    setUploading(true);
    const formData = new FormData();
    formData.append('file', file);
    try {
      const res = await apiClient.post('/api/candidate/resume', formData);
      // The server parsed the resume and filled in the profile; show what it found.
      applyProfile(res.data);
      toast.success('Resume uploaded — we filled in your profile from it. Review and save any changes.');
    } catch (err) {
      toast.error(errorMessage(err, 'Failed to upload resume.'));
    } finally {
      setUploading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <span className="loader" />
      </div>
    );
  }

  const displayName = user?.displayName || user?.email?.split('@')[0] || 'there';
  const completion = [profile.phone, profile.education, profile.skills, profile.experience, resumeUrl].filter(Boolean).length * 20;
  const skillChips = profile.skills.split(',').map((s) => s.trim()).filter(Boolean);

  return (
    <div className="animate-fade-in max-w-6xl mx-auto space-y-6">
      {/* Header */}
      <section className="glass-card p-6 flex flex-col sm:flex-row sm:items-center gap-5">
        <label className="relative w-20 h-20 rounded-full overflow-hidden bg-(--bg-secondary) border-2 border-(--border-color-light) shrink-0 cursor-pointer group" title="Change profile picture">
          {profilePictureUrl ? (
            <img src={profilePictureUrl} alt="Profile" className="w-full h-full object-cover" />
          ) : (
            <span className="w-full h-full flex items-center justify-center text-2xl font-bold text-(--text-secondary)">
              {displayName[0]?.toUpperCase()}
            </span>
          )}
          <span className="absolute inset-0 bg-black/50 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
            <Camera className="w-5 h-5 text-white" />
          </span>
          <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="sr-only" onChange={handleProfilePictureUpload} />
        </label>

        <div className="flex-1 min-w-0">
          <h1 className="text-2xl font-bold text-(--text-primary)">Welcome back, {displayName}</h1>
          <p className="text-(--text-secondary) text-sm mt-1">
            {completion === 100 ? 'Your profile is complete — recruiters see your full details.' : 'Complete your profile to rank higher with recruiters.'}
          </p>
          <div className="mt-3 flex items-center gap-3">
            <div className="h-2 flex-1 max-w-xs rounded-full bg-(--bg-secondary) overflow-hidden">
              <div className="h-full rounded-full bg-(--accent-primary) transition-all duration-500" style={{ width: `${completion}%` }} />
            </div>
            <span className="text-xs font-semibold text-(--text-secondary)">{completion}%</span>
          </div>
        </div>

        <Button onClick={() => navigate('/dashboard/candidate/jobs')} className="shrink-0">
          Browse jobs
        </Button>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        {/* Profile form */}
        <section className="glass-card p-6 lg:col-span-3">
          <h2 className="text-lg font-semibold text-(--text-primary) mb-5">Your profile</h2>
          <form onSubmit={handleSaveProfile} className="space-y-1">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4">
              <Input label="Phone number" placeholder="+91 98765 43210" value={profile.phone} onChange={update('phone')} maxLength={30} />
              <Input label="College / University" placeholder="e.g. Delhi University" value={profile.education} onChange={update('education')} maxLength={255} />
            </div>
            <div className="input-wrapper input-full">
              <label className="input-label" htmlFor="skills">Skills</label>
              <textarea id="skills" className={textareaClass} placeholder="React, Python, SQL…" value={profile.skills} onChange={update('skills')} maxLength={2000} />
              {skillChips.length > 0 && (
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {skillChips.slice(0, 20).map((skill) => (
                    <span key={skill} className="px-2 py-0.5 rounded-full text-xs font-medium bg-(--accent-primary)/12 text-(--accent-primary)">{skill}</span>
                  ))}
                </div>
              )}
            </div>
            <div className="input-wrapper input-full">
              <label className="input-label" htmlFor="experience">Experience</label>
              <textarea id="experience" className={`${textareaClass} min-h-32`} placeholder="2 years at TechCorp building scalable web apps…" value={profile.experience} onChange={update('experience')} maxLength={5000} />
            </div>
            <div className="pt-3">
              <Button type="submit" isLoading={saving} fullWidth>Save profile</Button>
            </div>
          </form>
        </section>

        <div className="lg:col-span-2 space-y-6">
          {/* Resume */}
          <section className="glass-card p-6">
            <h2 className="text-lg font-semibold text-(--text-primary) flex items-center gap-2">
              <FileText className="w-5 h-5 text-(--accent-primary)" /> Resume
            </h2>
            <p className="text-sm text-(--text-secondary) mt-1 mb-4 flex items-start gap-1.5">
              <Sparkles className="w-4 h-4 mt-0.5 shrink-0 text-(--accent-primary)" />
              Upload a PDF and we'll fill in your skills, education and experience automatically.
            </p>

            {resumeUrl && (
              <div className="mb-4 flex items-center justify-between gap-3 rounded-xl px-4 py-3 bg-(--success)/10 border border-(--success)/25">
                <span className="flex items-center gap-2 text-sm font-medium text-(--success)">
                  <CheckCircle2 className="w-4 h-4" /> Resume on file
                </span>
                <a href={resumeUrl} target="_blank" rel="noopener noreferrer" className="text-sm font-semibold">View</a>
              </div>
            )}

            <button
              type="button"
              onClick={() => resumeInput.current?.click()}
              disabled={uploading}
              className="w-full rounded-xl border-2 border-dashed border-(--border-color-light) hover:border-(--accent-primary) hover:bg-(--accent-primary)/5 transition-colors p-6 text-center disabled:opacity-60 disabled:cursor-wait"
            >
              {uploading ? (
                <span className="flex flex-col items-center gap-2 text-sm text-(--text-secondary)">
                  <span className="loader" /> Reading your resume…
                </span>
              ) : (
                <span className="flex flex-col items-center gap-2">
                  <UploadCloud className="w-8 h-8 text-(--accent-primary)" />
                  <span className="font-semibold text-(--text-primary)">{resumeUrl ? 'Replace resume' : 'Upload resume'}</span>
                  <span className="text-xs text-(--text-muted)">PDF, up to {MAX_RESUME_MB} MB</span>
                </span>
              )}
            </button>
            <input ref={resumeInput} type="file" accept="application/pdf,.pdf" className="sr-only" onChange={handleResumeUpload} />
          </section>

          {/* Applications */}
          <section className="glass-card p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold text-(--text-primary) flex items-center gap-2">
                <Briefcase className="w-5 h-5 text-(--accent-primary)" /> Recent applications
              </h2>
              {applications.length > 0 && (
                <Link to="/dashboard/candidate/applications" className="text-sm font-semibold inline-flex items-center gap-1">
                  All <ArrowRight className="w-4 h-4" />
                </Link>
              )}
            </div>

            {applications.length === 0 ? (
              <p className="text-sm text-(--text-muted)">You haven't applied anywhere yet. Find a role that fits you.</p>
            ) : (
              <ul className="space-y-3">
                {applications.slice(0, 5).map((app) => (
                  <li key={app.id} className="rounded-xl p-4 bg-(--bg-secondary) border border-(--border-color)">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-medium text-(--text-primary) truncate">{app.job?.title || 'Job'}</p>
                        <p className="text-sm text-(--text-secondary) truncate">{app.job?.organization?.name}</p>
                      </div>
                      <span className={`shrink-0 px-2.5 py-1 rounded-full text-xs font-semibold ${statusTone(app.status)}`}>
                        {app.current_stage || app.status}
                      </span>
                    </div>
                    <p className="text-xs text-(--text-muted) mt-2">Applied {new Date(app.applied_at).toLocaleDateString()}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
