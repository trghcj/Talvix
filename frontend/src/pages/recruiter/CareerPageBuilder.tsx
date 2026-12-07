import React, { useState } from 'react';
import toast from 'react-hot-toast';
import { Copy, ExternalLink, Globe, MapPin, Briefcase, ChevronRight, Check } from 'lucide-react';
import { apiClient } from '../../services/api';
import { useAuthStore } from '../../store/authStore';
import { useApiData } from '../../hooks/useApiData';
import { apiErrorMessage, type Job } from '../../types/api';
import { PageHeader, PageLoader, Panel, Spinner } from '../../components/ui/kit';
import { buttonStyles, fieldStyles } from '../../components/ui/styles';
import { readableTextOn, safeUrl, toSlug } from '../../utils/safeUrl';

interface CareerPageData {
  slug: string;
  title: string | null;
  description: string | null;
  logo_url: string | null;
  website_url: string | null;
  primary_color: string | null;
}

const PRESETS = ['#2563EB', '#7C3AED', '#DB2777', '#DC2626', '#EA580C', '#16A34A', '#0D9488', '#0F172A'];

export default function CareerPageBuilder() {
  const { activeOrganization } = useAuthStore();
  const orgId = activeOrganization?.id;
  const { data: page, loading } = useApiData<CareerPageData>(orgId ? `/api/organizations/${orgId}/career-page` : null);
  const { data: jobs } = useApiData<Job[]>(orgId ? `/api/recruiter/jobs?organization_id=${orgId}` : null);

  if (!activeOrganization) return null;
  if (loading || !page) return <PageLoader />;
  return <Builder key={`${orgId}-${page.slug}`} orgId={activeOrganization.id} orgName={activeOrganization.name} initial={page} jobs={(jobs ?? []).filter((j) => j.status === 'Open')} />;
}

function Builder({ orgId, orgName, initial, jobs }: { orgId: number; orgName: string; initial: CareerPageData; jobs: Job[] }) {
  const toForm = (p: CareerPageData) => ({
    slug: p.slug || '',
    title: p.title || '',
    description: p.description || '',
    logo_url: p.logo_url || '',
    website_url: p.website_url || '',
    primary_color: p.primary_color || '#2563EB',
  });
  const [saved, setSaved] = useState(toForm(initial));
  const [form, setForm] = useState(saved);
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);

  const dirty = JSON.stringify(form) !== JSON.stringify(saved);
  const publicPath = `/careers/${encodeURIComponent(saved.slug)}`;
  const publicUrl = `${window.location.origin}${publicPath}`;
  const brand = /^#[0-9a-f]{6}$/i.test(form.primary_color) ? form.primary_color : '#2563EB';
  const onBrand = readableTextOn(brand);
  const logo = safeUrl(form.logo_url);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: name === 'slug' ? toSlug(value) : value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = { ...form, slug: form.slug.replace(/-+$/, '') };
    setSaving(true);
    try {
      const res = await apiClient.put<CareerPageData>(`/api/organizations/${orgId}/career-page`, payload);
      const next = toForm(res.data);
      setSaved(next);
      setForm(next);
      toast.success('Careers page published');
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to save settings.'));
    } finally {
      setSaving(false);
    }
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(publicUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('Could not copy the link');
    }
  };

  return (
    <div className="max-w-[1600px] mx-auto animate-fade-in">
      <PageHeader
        title="Careers page"
        subtitle="Your public page where candidates discover and apply to open roles."
        icon={Globe}
        actions={
          <>
            <button type="button" onClick={copyLink} className={buttonStyles.secondary}>
              {copied ? <Check className="w-4 h-4 text-(--success)" /> : <Copy className="w-4 h-4" />} {copied ? 'Copied' : 'Copy link'}
            </button>
            <a href={publicPath} target="_blank" rel="noopener noreferrer" className={buttonStyles.secondary}>
              View live <ExternalLink className="w-4 h-4" />
            </a>
          </>
        }
      />

      <div className="grid grid-cols-1 xl:grid-cols-5 gap-6 items-start">
        <form onSubmit={handleSubmit} className="xl:col-span-2 space-y-6">
          <Panel title="Page address">
            <div className="flex rounded-xl overflow-hidden border border-(--border-color) focus-within:ring-2 focus-within:ring-(--accent-primary)/40">
              <span className="px-3 flex items-center bg-(--bg-secondary) text-sm text-(--text-muted) border-r border-(--border-color) whitespace-nowrap">/careers/</span>
              <input name="slug" value={form.slug} onChange={handleChange} required minLength={3} maxLength={60} placeholder="acme" className="flex-1 min-w-0 px-3 py-2.5 text-sm bg-(--bg-surface) text-(--text-primary) outline-none" />
            </div>
            <p className={fieldStyles.hint}>Lowercase letters, numbers and hyphens. Changing it breaks links you've already shared.</p>
          </Panel>

          <Panel title="Content">
            <div className="space-y-4">
              <label className="block">
                <span className={fieldStyles.label}>Headline</span>
                <input name="title" value={form.title} onChange={handleChange} required maxLength={150} placeholder={`Careers at ${orgName}`} className={fieldStyles.input} />
              </label>
              <label className="block">
                <span className={fieldStyles.label}>About the company</span>
                <textarea name="description" value={form.description} onChange={handleChange} rows={5} maxLength={5000} placeholder="Your mission, culture and what it's like to work with you." className={`${fieldStyles.input} resize-y`} />
              </label>
            </div>
          </Panel>

          <Panel title="Branding">
            <div className="space-y-4">
              <div>
                <span className={fieldStyles.label}>Brand colour</span>
                <div className="flex flex-wrap items-center gap-2">
                  {PRESETS.map((color) => (
                    <button
                      key={color}
                      type="button"
                      onClick={() => setForm((f) => ({ ...f, primary_color: color }))}
                      className={`w-8 h-8 rounded-full border-2 transition hover:scale-110 ${form.primary_color.toLowerCase() === color.toLowerCase() ? 'border-(--text-primary) scale-110' : 'border-transparent'}`}
                      style={{ background: color }}
                      aria-label={`Use ${color}`}
                    />
                  ))}
                  <label className="relative w-8 h-8 rounded-full border-2 border-dashed border-(--border-color-light) cursor-pointer overflow-hidden" title="Custom colour">
                    <input type="color" value={brand} onChange={(e) => setForm((f) => ({ ...f, primary_color: e.target.value }))} className="absolute inset-0 opacity-0 cursor-pointer" />
                    <span className="absolute inset-1 rounded-full" style={{ background: 'conic-gradient(red, yellow, lime, cyan, blue, magenta, red)' }} />
                  </label>
                  <span className="ml-1 font-mono text-xs font-semibold text-(--text-secondary) uppercase">{brand}</span>
                </div>
              </div>
              <label className="block">
                <span className={fieldStyles.label}>Logo URL</span>
                <input type="url" name="logo_url" value={form.logo_url} onChange={handleChange} placeholder="https://…/logo.png" className={fieldStyles.input} />
              </label>
              <label className="block">
                <span className={fieldStyles.label}>Company website</span>
                <input type="url" name="website_url" value={form.website_url} onChange={handleChange} placeholder="https://example.com" className={fieldStyles.input} />
              </label>
            </div>
          </Panel>

          <div className="sticky bottom-0 -mx-1 px-1 py-3 bg-linear-to-t from-(--bg-base) via-(--bg-base) to-transparent">
            <button type="submit" disabled={saving || !dirty} className={`${buttonStyles.primary} w-full py-3`}>
              {saving ? <Spinner size={18} /> : dirty ? 'Publish changes' : 'All changes published'}
            </button>
          </div>
        </form>

        {/* Live preview: mirrors the public careers page */}
        <div className="xl:col-span-3 xl:sticky xl:top-0">
          <div className="rounded-2xl border border-(--border-color) shadow-(--shadow-md) overflow-hidden bg-(--bg-base)">
            <div className="flex items-center gap-2 px-4 py-2.5 bg-(--bg-secondary) border-b border-(--border-color)">
              <span className="flex gap-1.5">{['#f87171', '#fbbf24', '#34d399'].map((c) => <span key={c} className="w-2.5 h-2.5 rounded-full" style={{ background: c }} />)}</span>
              <span className="flex-1 truncate text-center text-xs text-(--text-muted) font-mono">{publicUrl.replace(/^https?:\/\//, '')}</span>
            </div>
            <div className="max-h-[70vh] overflow-y-auto custom-scrollbar">
              <div className="relative px-6 pt-6 pb-16" style={{ background: `linear-gradient(135deg, ${brand} 0%, ${brand}CC 60%, ${brand}99 100%)`, color: onBrand }}>
                <div className="flex items-center gap-2.5">
                  {logo && <img src={logo} alt="" className="w-9 h-9 rounded-lg object-contain bg-white p-1" onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }} />}
                  <span className="font-bold">{orgName}</span>
                </div>
                <h2 className="mt-8 text-2xl sm:text-3xl font-extrabold leading-tight">{form.title || `Careers at ${orgName}`}</h2>
                <p className="mt-2 text-sm opacity-90">{jobs.length} open {jobs.length === 1 ? 'role' : 'roles'}</p>
              </div>
              <div className="relative z-10 px-5 -mt-10 pb-6 space-y-4">
                <div className="rounded-xl bg-(--bg-card) border border-(--border-color) p-5 shadow-(--shadow-sm)">
                  <p className="font-semibold text-(--text-primary) mb-1.5">About {orgName}</p>
                  <p className="text-sm text-(--text-secondary) whitespace-pre-wrap">{form.description || 'Your company description will appear here.'}</p>
                </div>
                {jobs.length === 0 ? (
                  <p className="text-sm text-center text-(--text-muted) py-6 rounded-xl border border-dashed border-(--border-color)">Open jobs will be listed here.</p>
                ) : jobs.slice(0, 4).map((job) => (
                  <div key={job.id} className="rounded-xl bg-(--bg-card) border border-(--border-color) p-4 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-semibold text-sm text-(--text-primary) truncate">{job.title}</p>
                      <p className="text-xs text-(--text-secondary) mt-1 flex items-center gap-3">
                        {job.department && <span className="inline-flex items-center gap-1"><Briefcase className="w-3 h-3" />{job.department}</span>}
                        <span className="inline-flex items-center gap-1"><MapPin className="w-3 h-3" />{job.location || 'Remote'}</span>
                      </p>
                    </div>
                    <span className="shrink-0 inline-flex items-center gap-0.5 px-3 py-1.5 rounded-lg text-xs font-semibold" style={{ background: brand, color: onBrand }}>
                      Apply <ChevronRight className="w-3.5 h-3.5" />
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
          <p className="mt-3 text-center text-xs text-(--text-muted)">Live preview · {dirty ? 'unpublished changes' : 'matches your published page'}</p>
        </div>
      </div>
    </div>
  );
}
