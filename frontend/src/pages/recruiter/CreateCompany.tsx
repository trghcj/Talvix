import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Building2, Briefcase, Globe, ImagePlus, MapPin, Users } from 'lucide-react';
import { apiClient } from '../../services/api';
import { useAuthStore } from '../../store/authStore';
import { apiErrorMessage, type Organization } from '../../types/api';
import { Badge, PageHeader, Panel, Spinner } from '../../components/ui/kit';
import { buttonStyles, fieldStyles } from '../../components/ui/styles';
import { readableTextOn, safeUrl } from '../../utils/safeUrl';
import { COMPANY_SIZES, INDUSTRIES } from '../../utils/company';

const COLORS = ['#A3264A', '#7C3AED', '#2563EB', '#0D9488', '#16A34A', '#EA580C', '#DB2777', '#0F172A'];
const MAX_LOGO_MB = 2;

const EMPTY = {
  name: '',
  tagline: '',
  about: '',
  industry: '',
  company_size: '',
  headquarters: '',
  website_url: '',
  logo_url: '',
  primary_color: COLORS[0],
};

function Field({ label, hint, children, className }: { label: string; hint?: string; children: React.ReactNode; className?: string }) {
  return (
    <label className={`block ${className ?? ''}`}>
      <span className={fieldStyles.label}>{label}</span>
      {children}
      {hint && <span className={`block ${fieldStyles.hint}`}>{hint}</span>}
    </label>
  );
}

/** Full company setup: the details here are shown on the company's public careers page. */
export default function CreateCompany() {
  const navigate = useNavigate();
  const { fetchOrganizations, setActiveOrganization, setActiveRole } = useAuthStore();
  const [form, setForm] = useState(EMPTY);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  const set = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setForm((f) => ({ ...f, [e.target.name]: e.target.value }));

  const uploadLogo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) return void toast.error('Please choose an image file.');
    if (file.size > MAX_LOGO_MB * 1024 * 1024) return void toast.error(`Logos must be under ${MAX_LOGO_MB} MB.`);
    const data = new FormData();
    data.append('file', file);
    setUploading(true);
    try {
      const res = await apiClient.post('/api/public/upload', data);
      setForm((f) => ({ ...f, logo_url: res.data.url }));
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to upload the logo'));
    } finally {
      setUploading(false);
    }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return; // a second click must not create a second company
    const name = form.name.trim();
    if (!name) return void toast.error('Add the company name');
    setSaving(true);
    try {
      const res = await apiClient.post<Organization>('/api/organizations', {
        ...form,
        name,
        company_size: form.company_size || null,
      });
      await fetchOrganizations();
      setActiveRole('recruiter');
      setActiveOrganization(res.data);
      toast.success(`${name} is ready. Its careers page is live.`);
      navigate('/dashboard');
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to create the company'));
      setSaving(false);
    }
  };

  const brand = form.primary_color;
  const onBrand = readableTextOn(brand);
  const logo = safeUrl(form.logo_url);
  const facts = [
    form.industry && { icon: Briefcase, text: form.industry },
    form.company_size && { icon: Users, text: `${form.company_size} people` },
    form.headquarters && { icon: MapPin, text: form.headquarters },
  ].filter(Boolean) as { icon: typeof Briefcase; text: string }[];

  return (
    <div className="max-w-[1600px] mx-auto animate-fade-in">
      <PageHeader
        title="Create a company"
        subtitle="You'll be the owner. These details appear on your public careers page, and you can change them later."
        icon={Building2}
        back={{ to: '/dashboard', label: 'Back to dashboard' }}
      />

      <form onSubmit={submit} className="grid grid-cols-1 xl:grid-cols-5 gap-6 items-start">
        <div className="xl:col-span-3 space-y-6">
          <Panel title="Company">
            <div className="grid sm:grid-cols-2 gap-4">
              <Field label="Company name *" className="sm:col-span-2">
                <input name="name" value={form.name} onChange={set} required maxLength={120} placeholder="e.g. Acme Technologies" className={fieldStyles.input} />
              </Field>
              <Field label="Industry">
                <input name="industry" value={form.industry} onChange={set} list="industries" maxLength={80} placeholder="e.g. Software" className={fieldStyles.input} />
                <datalist id="industries">{INDUSTRIES.map((i) => <option key={i} value={i} />)}</datalist>
              </Field>
              <Field label="Company size">
                <select name="company_size" value={form.company_size} onChange={set} className={fieldStyles.input}>
                  <option value="">Select size</option>
                  {COMPANY_SIZES.map((s) => <option key={s} value={s}>{s} people</option>)}
                </select>
              </Field>
              <Field label="Headquarters">
                <input name="headquarters" value={form.headquarters} onChange={set} maxLength={120} placeholder="e.g. Bengaluru, India" className={fieldStyles.input} />
              </Field>
              <Field label="Website">
                <input name="website_url" value={form.website_url} onChange={set} placeholder="acme.com" className={fieldStyles.input} />
              </Field>
            </div>
          </Panel>

          <Panel title="Careers page">
            <div className="space-y-4">
              <Field label="Headline" hint="The big title candidates see first.">
                <input name="tagline" value={form.tagline} onChange={set} maxLength={150} placeholder={form.name ? `Careers at ${form.name}` : 'e.g. Build the future of hiring with us'} className={fieldStyles.input} />
              </Field>
              <Field label="About the company" hint="Mission, culture, perks: what makes people want to work with you.">
                <textarea name="about" value={form.about} onChange={set} rows={5} maxLength={5000} placeholder="We're a team of…" className={`${fieldStyles.input} resize-y`} />
              </Field>
            </div>
          </Panel>

          <Panel title="Branding">
            <div className="flex flex-col sm:flex-row gap-6">
              <div>
                <span className={fieldStyles.label}>Logo</span>
                <label className="relative w-24 h-24 rounded-2xl border border-dashed border-(--border-color-light) bg-(--bg-surface) flex items-center justify-center cursor-pointer overflow-hidden hover:border-(--accent-primary) transition">
                  {uploading ? <Spinner /> : logo ? <img src={logo} alt="" className="w-full h-full object-contain p-2" /> : <ImagePlus className="w-7 h-7 text-(--text-muted)" />}
                  <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={uploadLogo} className="sr-only" />
                </label>
                <span className={`block ${fieldStyles.hint}`}>PNG or JPG, up to {MAX_LOGO_MB} MB</span>
              </div>
              <div className="flex-1">
                <span className={fieldStyles.label}>Brand colour</span>
                <div className="flex flex-wrap items-center gap-2">
                  {COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setForm((f) => ({ ...f, primary_color: c }))}
                      className={`w-8 h-8 rounded-full border-2 transition hover:scale-110 ${brand === c ? 'border-(--text-primary) scale-110' : 'border-transparent'}`}
                      style={{ background: c }}
                      aria-label={`Use ${c}`}
                    />
                  ))}
                  <input type="color" value={brand} onChange={(e) => setForm((f) => ({ ...f, primary_color: e.target.value.toUpperCase() }))} className="w-8 h-8 rounded-full cursor-pointer bg-transparent" aria-label="Custom colour" />
                </div>
                <span className={`block ${fieldStyles.hint}`}>Used for the careers page header and buttons.</span>
              </div>
            </div>
          </Panel>
        </div>

        <aside className="xl:col-span-2 xl:sticky xl:top-0 space-y-4">
          <Panel title="Careers page preview" padded={false}>
            <div className="px-5 pb-5">
              <div className="rounded-2xl overflow-hidden border border-(--border-color)">
                <div className="px-5 pt-5 pb-10" style={{ background: `linear-gradient(135deg, ${brand} 0%, ${brand}CC 60%, ${brand}99 100%)`, color: onBrand }}>
                  <div className="flex items-center gap-2.5">
                    {logo && <img src={logo} alt="" className="w-9 h-9 rounded-lg object-contain bg-white p-1" />}
                    <span className="font-bold truncate">{form.name || 'Your company'}</span>
                  </div>
                  <p className="mt-6 text-xl font-extrabold leading-tight">{form.tagline || `Careers at ${form.name || 'your company'}`}</p>
                </div>
                <div className="-mt-6 mx-3 mb-3 rounded-xl bg-(--bg-solid) border border-(--border-color) p-4">
                  {facts.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mb-2">
                      {facts.map(({ icon: Icon, text }) => <Badge key={text}><Icon className="w-3 h-3" />{text}</Badge>)}
                    </div>
                  )}
                  <p className="text-sm text-(--text-secondary) whitespace-pre-wrap line-clamp-5">{form.about || 'Your company description will appear here.'}</p>
                  {form.website_url && <p className="mt-2 text-xs text-(--text-muted) inline-flex items-center gap-1"><Globe className="w-3 h-3" />{form.website_url}</p>}
                </div>
              </div>
            </div>
          </Panel>
          <button type="submit" disabled={saving || uploading || !form.name.trim()} className={`${buttonStyles.primary} w-full py-3`}>
            {saving ? <Spinner size={18} /> : 'Create company'}
          </button>
        </aside>
      </form>
    </div>
  );
}
