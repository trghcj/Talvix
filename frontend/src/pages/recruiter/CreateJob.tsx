import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import Editor, { type ContentEditableEvent } from 'react-simple-wysiwyg';
import { Briefcase, CheckCircle2, FileText, MapPin, PlusCircle, UploadCloud, Wallet } from 'lucide-react';
import { apiClient } from '../../services/api';
import { useAuthStore } from '../../store/authStore';
import { apiErrorMessage } from '../../types/api';
import { Badge, PageHeader, Panel, Spinner } from '../../components/ui/kit';
import { buttonStyles, fieldStyles } from '../../components/ui/styles';
import { formatSalary } from '../../utils/safeUrl';

const OPTIONS = {
  work_mode: ['Remote', 'Hybrid', 'On-Site'],
  employment_type: ['Full Time', 'Part Time', 'Contract', 'Internship'],
  job_level: ['Fresher', 'Junior', 'Mid-Level', 'Senior', 'Lead'],
  job_category: ['Tech', 'Non-Tech'],
};

const INITIAL = {
  title: '',
  department: '',
  location: '',
  employment_type: 'Full Time',
  work_mode: 'Remote',
  experience_required: '',
  job_level: 'Mid-Level',
  salary_min: '',
  salary_max: '',
  currency: 'INR',
  openings: '1',
  skills_required: '',
  application_deadline: '',
  job_category: 'Tech',
};

type FormState = typeof INITIAL;

function Field({ label, hint, children, className }: { label: string; hint?: string; children: React.ReactNode; className?: string }) {
  return (
    <label className={`block ${className ?? ''}`}>
      <span className={fieldStyles.label}>{label}</span>
      {children}
      {hint && <span className={`block ${fieldStyles.hint}`}>{hint}</span>}
    </label>
  );
}

const BLANK_ENTITIES = new Set(['&nbsp;', '&#160;', '&#xa0;']);

/**
 * True if the editor's HTML has any visible character outside of tags.
 * Validation only: scans characters instead of parsing or rewriting the HTML,
 * and the result is never rendered.
 */
const hasVisibleText = (html: string) => {
  let inTag = false;
  for (let i = 0; i < html.length; i++) {
    const ch = html[i];
    if (inTag) {
      if (ch === '>') inTag = false;
    } else if (ch === '<') {
      inTag = true;
    } else if (ch === '&') {
      const end = html.indexOf(';', i);
      const entity = end > i && end - i <= 8 ? html.slice(i, end + 1).toLowerCase() : '';
      if (!BLANK_ENTITIES.has(entity)) return true; // e.g. &amp; is visible text
      i = end;
    } else if (ch.trim()) {
      return true;
    }
  }
  return false;
};

const CreateJob = () => {
  const { activeOrganization } = useAuthStore();
  const navigate = useNavigate();
  const [form, setForm] = useState<FormState>(INITIAL);
  const [description, setDescription] = useState('');
  const [jdPdfUrl, setJdPdfUrl] = useState<string | null>(null);
  const [jdName, setJdName] = useState('');
  const [isUploadingJd, setIsUploadingJd] = useState(false);
  const [submitting, setSubmitting] = useState<'Open' | 'Draft' | null>(null);

  const set = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm({ ...form, [e.target.name]: e.target.value });

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.pdf')) return void toast.error('Job descriptions must be PDF files.');
    if (file.size > 10 * 1024 * 1024) return void toast.error('PDFs must be under 10 MB.');

    const uploadFormData = new FormData();
    uploadFormData.append('file', file);
    setIsUploadingJd(true);
    try {
      const res = await apiClient.post('/api/jobs/upload-jd', uploadFormData);
      setJdPdfUrl(res.data.url);
      setJdName(file.name);
      toast.success('PDF attached');
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to upload JD PDF'));
    } finally {
      setIsUploadingJd(false);
    }
  };

  const submit = async (status: 'Open' | 'Draft') => {
    const min = form.salary_min ? Number(form.salary_min) : null;
    const max = form.salary_max ? Number(form.salary_max) : null;
    if (!form.title.trim()) return void toast.error('Add a job title');
    if (!hasVisibleText(description)) return void toast.error('Add a job description');
    if (min !== null && max !== null && min > max) return void toast.error('Minimum salary must be less than the maximum');
    if (form.application_deadline && new Date(form.application_deadline) < new Date()) return void toast.error('The application deadline is in the past');

    setSubmitting(status);
    try {
      await apiClient.post('/api/jobs', {
        ...form,
        title: form.title.trim(),
        organization_id: activeOrganization?.id,
        description,
        salary_min: min,
        salary_max: max,
        openings: Math.max(1, Number(form.openings) || 1),
        jd_pdf_url: jdPdfUrl,
        application_deadline: form.application_deadline ? new Date(form.application_deadline).toISOString() : null,
        status,
      });
      toast.success(status === 'Open' ? 'Job published — it is live on your careers page' : 'Draft saved');
      navigate('/dashboard/jobs');
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to save the job'));
    } finally {
      setSubmitting(null);
    }
  };

  const select = (name: keyof typeof OPTIONS) => (
    <select name={name} value={form[name]} onChange={set} className={fieldStyles.input}>
      {OPTIONS[name].map((o) => <option key={o}>{o}</option>)}
    </select>
  );

  const salary = formatSalary(Number(form.salary_min) || null, Number(form.salary_max) || null, form.currency);
  const skills = form.skills_required.split(',').map((s) => s.trim()).filter(Boolean);

  return (
    <div className="max-w-6xl mx-auto animate-fade-in">
      <PageHeader title="Post a job" subtitle={`Publishing for ${activeOrganization?.name}`} icon={PlusCircle} back={{ to: '/dashboard/jobs', label: 'Back to jobs' }} />

      <form onSubmit={(e) => { e.preventDefault(); submit('Open'); }} className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        <div className="lg:col-span-2 space-y-6">
          <Panel title="The basics">
            <div className="grid sm:grid-cols-2 gap-4">
              <Field label="Job title" className="sm:col-span-2">
                <input required name="title" value={form.title} onChange={set} placeholder="e.g. Senior Frontend Engineer" maxLength={150} className={fieldStyles.input} />
              </Field>
              <Field label="Department"><input name="department" value={form.department} onChange={set} placeholder="e.g. Engineering" className={fieldStyles.input} /></Field>
              <Field label="Location"><input name="location" value={form.location} onChange={set} placeholder="e.g. Bengaluru, or leave blank for remote" className={fieldStyles.input} /></Field>
              <Field label="Work mode">{select('work_mode')}</Field>
              <Field label="Job type">{select('employment_type')}</Field>
            </div>
          </Panel>

          <Panel title="Requirements">
            <div className="grid sm:grid-cols-2 gap-4">
              <Field label="Level">{select('job_level')}</Field>
              <Field label="Category">{select('job_category')}</Field>
              <Field label="Experience" hint="Shown to candidates and used in match scoring">
                <input name="experience_required" value={form.experience_required} onChange={set} placeholder="e.g. 3-5 years" className={fieldStyles.input} />
              </Field>
              <Field label="Openings"><input type="number" min={1} name="openings" value={form.openings} onChange={set} className={fieldStyles.input} /></Field>
              <Field label="Skills" hint="Comma separated. Candidates are scored on how many they match." className="sm:col-span-2">
                <input name="skills_required" value={form.skills_required} onChange={set} placeholder="React, TypeScript, Node.js" className={fieldStyles.input} />
              </Field>
            </div>
          </Panel>

          <Panel title="Compensation and deadline">
            <div className="grid sm:grid-cols-3 gap-4">
              <Field label="Currency">
                <select name="currency" value={form.currency} onChange={set} className={fieldStyles.input}>
                  <option value="INR">INR (₹)</option>
                  <option value="USD">USD ($)</option>
                </select>
              </Field>
              <Field label="Minimum"><input type="number" min={0} name="salary_min" value={form.salary_min} onChange={set} placeholder="e.g. 600000" className={fieldStyles.input} /></Field>
              <Field label="Maximum"><input type="number" min={0} name="salary_max" value={form.salary_max} onChange={set} placeholder="e.g. 900000" className={fieldStyles.input} /></Field>
              <Field label="Application deadline" hint="Optional. The job stops accepting applications after this." className="sm:col-span-3">
                <input type="datetime-local" name="application_deadline" value={form.application_deadline} onChange={set} className={fieldStyles.input} />
              </Field>
            </div>
          </Panel>

          <Panel title="Description">
            <div className="job-editor rounded-xl overflow-hidden border border-(--border-color)">
              <Editor value={description} onChange={(e: ContentEditableEvent) => setDescription(e.target.value)} containerProps={{ style: { minHeight: 260 } }} />
            </div>
            <label className="mt-4 flex items-center gap-3 rounded-xl border border-dashed border-(--border-color-light) p-4 cursor-pointer hover:border-(--accent-primary) hover:bg-(--accent-primary)/5 transition">
              {isUploadingJd ? <Spinner size={20} /> : jdPdfUrl ? <CheckCircle2 className="w-5 h-5 text-(--success)" /> : <UploadCloud className="w-5 h-5 text-(--accent-primary)" />}
              <span className="text-sm">
                <span className="font-semibold text-(--text-primary)">{jdPdfUrl ? jdName || 'PDF attached' : 'Attach a PDF job description'}</span>
                <span className="block text-(--text-muted)">{jdPdfUrl ? 'Click to replace' : 'Optional · PDF up to 10 MB'}</span>
              </span>
              <input type="file" accept="application/pdf,.pdf" onChange={handleFileUpload} className="sr-only" />
            </label>
          </Panel>
        </div>

        <aside className="lg:sticky lg:top-0 space-y-4">
          <Panel title="Preview">
            <div className="rounded-xl border border-(--border-color) bg-(--bg-base) p-4">
              <p className="font-semibold text-(--text-primary)">{form.title || 'Job title'}</p>
              <p className="text-sm text-(--text-secondary) mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                {form.department && <span className="inline-flex items-center gap-1"><Briefcase className="w-3.5 h-3.5" />{form.department}</span>}
                <span className="inline-flex items-center gap-1"><MapPin className="w-3.5 h-3.5" />{form.location || 'Remote'}</span>
              </p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                <Badge>{form.employment_type}</Badge>
                <Badge>{form.work_mode}</Badge>
                <Badge>{form.job_level}</Badge>
                {salary && <Badge tone="emerald"><Wallet className="w-3 h-3" />{salary}</Badge>}
              </div>
              {skills.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {skills.slice(0, 6).map((s) => <Badge key={s} tone="blue">{s}</Badge>)}
                </div>
              )}
              {jdPdfUrl && <p className="mt-3 text-xs text-(--text-muted) inline-flex items-center gap-1"><FileText className="w-3.5 h-3.5" /> PDF attached</p>}
            </div>
          </Panel>

          <div className="space-y-2">
            <button type="submit" disabled={submitting !== null} className={`${buttonStyles.primary} w-full py-3`}>
              {submitting === 'Open' ? <Spinner size={18} /> : 'Publish job'}
            </button>
            <button type="button" onClick={() => submit('Draft')} disabled={submitting !== null} className={`${buttonStyles.secondary} w-full`}>
              {submitting === 'Draft' ? <Spinner size={18} /> : 'Save as draft'}
            </button>
            <p className="text-xs text-center text-(--text-muted)">Drafts stay private until you open them from the Jobs page.</p>
          </div>
        </aside>
      </form>
    </div>
  );
};

export default CreateJob;
