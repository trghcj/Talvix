import { useEffect, useState, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { DragDropContext, Droppable, Draggable } from '@hello-pangea/dnd';
import type { DropResult } from '@hello-pangea/dnd';
import {
  Search, SlidersHorizontal, Download, Users, UserCheck, Calendar, Award, CheckCircle2,
  X, FileText, Inbox, Trash2, LayoutGrid, List, Mail, Phone, GraduationCap, Briefcase, Video, Star,
} from 'lucide-react';
import { apiClient } from '../../services/api';
import { useApiData } from '../../hooks/useApiData';
import { useAuthStore } from '../../store/authStore';
import { apiErrorMessage, type Application, type Scorecard } from '../../types/api';
import { Avatar, Badge, EmptyState, PageHeader, Spinner, StageBadge, StatCard } from '../../components/ui/kit';
import { buttonStyles, fieldStyles, stageColor } from '../../components/ui/styles';
import { safeUrl } from '../../utils/safeUrl';

const STATUSES = ['Applied', 'Screening', 'Shortlisted', 'Technical Interview', 'HR Interview', 'Offer Extended', 'Hired', 'Rejected', 'Withdrawn'];
const INTERVIEW_STAGES = ['Technical Interview', 'HR Interview'];
const EMPTY_SCORECARD = { interviewer_name: '', communication_score: 7, technical_score: 7, culture_score: 7, comments: '' };

const splitSkills = (skills?: string | null): string[] =>
  (skills || '').split(',').map((s) => s.trim()).filter(Boolean);

const scoreTone = (score: number) => (score >= 80 ? 'emerald' : score >= 60 ? 'amber' : 'rose');

/** Quote a CSV cell, and neutralise values a spreadsheet would run as a formula. */
const csvCell = (value: unknown) => {
  let text = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
};

const toLocalInput = (iso?: string | null) => {
  const d = iso ? new Date(iso) : new Date(Date.now() + 86_400_000);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};

const ApplicantManagement = () => {
  const { activeOrganization } = useAuthStore();
  const { jobId } = useParams<{ jobId: string }>();
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [view, setView] = useState<'board' | 'list'>('board');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [filterMinScore, setFilterMinScore] = useState(0);
  const [showFilters, setShowFilters] = useState(false);

  const applicantsUrl = activeOrganization
    ? `/api/recruiter/applicants?organization_id=${activeOrganization.id}${jobId ? `&job_id=${jobId}` : ''}`
    : null;
  const { data, loading, setData } = useApiData<Application[]>(applicantsUrl);
  const applicants = useMemo(() => data ?? [], [data]);
  const setApplicants = (update: (prev: Application[]) => Application[]) => setData((prev) => update(prev ?? []));

  const selected = applicants.find((a) => a.id === selectedId) ?? null;

  const patchLocal = (appId: number, changes: Partial<Application>) =>
    setApplicants((prev) => prev.map((a) => (a.id === appId ? { ...a, ...changes } : a)));

  const moveTo = async (appId: number, newStatus: string) => {
    const previous = applicants.find((a) => a.id === appId);
    if (!previous || previous.status === newStatus) return;
    patchLocal(appId, { status: newStatus, current_stage: newStatus });
    try {
      await apiClient.patch(`/api/applications/${appId}/status`, { status: newStatus, current_stage: newStatus });
      toast.success(`Moved to ${newStatus}`);
    } catch (error) {
      patchLocal(appId, { status: previous.status, current_stage: previous.current_stage });
      toast.error(apiErrorMessage(error, 'Failed to update status'));
    }
  };

  const onDragEnd = ({ destination, source, draggableId }: DropResult) => {
    if (!destination || destination.droppableId === source.droppableId) return;
    moveTo(Number(draggableId.replace('app-', '')), destination.droppableId);
  };

  const deleteApplicant = async (app: Application) => {
    if (!window.confirm(`Delete ${app.candidate?.user?.name || 'this applicant'}'s application? This can't be undone.`)) return;
    try {
      await apiClient.delete(`/api/applications/${app.id}`);
      setApplicants((prev) => prev.filter((a) => a.id !== app.id));
      if (selectedId === app.id) setSelectedId(null);
      toast.success('Application deleted');
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to delete applicant'));
    }
  };

  const metrics = useMemo(() => ({
    total: applicants.length,
    active: applicants.filter((a) => !['Hired', 'Rejected', 'Withdrawn'].includes(a.status)).length,
    interviews: applicants.filter((a) => INTERVIEW_STAGES.includes(a.status)).length,
    offers: applicants.filter((a) => a.status === 'Offer Extended').length,
    hired: applicants.filter((a) => a.status === 'Hired').length,
  }), [applicants]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return applicants.filter((a) =>
      (!q || [a.candidate?.user?.name, a.candidate?.user?.email, a.job?.title, a.candidate?.skills]
        .some((field) => field?.toLowerCase().includes(q))) &&
      (!filterStatus || a.status === filterStatus) &&
      (a.candidate_score ?? 0) >= filterMinScore,
    );
  }, [applicants, searchQuery, filterStatus, filterMinScore]);

  const exportToCSV = () => {
    if (filtered.length === 0) return void toast.error('No candidates to export');
    const header = ['Candidate', 'Email', 'Phone', 'Job', 'Stage', 'Match score', 'Applied'];
    const rows = filtered.map((a) => [
      a.candidate?.user?.name, a.candidate?.user?.email, a.candidate?.phone, a.job?.title, a.status,
      a.candidate_score ?? 0, new Date(a.applied_at).toLocaleDateString(),
    ].map(csvCell).join(','));
    const blob = new Blob([[header.map(csvCell).join(','), ...rows].join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = Object.assign(document.createElement('a'), { href: url, download: `applicants-${new Date().toISOString().slice(0, 10)}.csv` });
    link.click();
    URL.revokeObjectURL(url);
    toast.success(`Exported ${filtered.length} candidates`);
  };

  const jobTitle = jobId ? applicants[0]?.job?.title : undefined;
  const activeFilters = (filterStatus ? 1 : 0) + (filterMinScore > 0 ? 1 : 0);

  return (
    <div className="max-w-[1600px] mx-auto animate-fade-in">
      <PageHeader
        title={jobTitle ? `Applicants · ${jobTitle}` : 'Applicants'}
        subtitle={`${metrics.total} total · ${metrics.active} in progress`}
        back={jobId ? { to: '/dashboard/jobs', label: 'Back to jobs' } : undefined}
        actions={
          <>
            <button onClick={exportToCSV} className={buttonStyles.secondary}><Download className="w-4 h-4" /> Export CSV</button>
          </>
        }
      />

      <div className="grid grid-cols-2 md:grid-cols-5 gap-4 mb-6">
        <StatCard label="Applicants" value={metrics.total} icon={Users} tone="blue" loading={loading} />
        <StatCard label="In progress" value={metrics.active} icon={UserCheck} tone="violet" loading={loading} />
        <StatCard label="Interviews" value={metrics.interviews} icon={Calendar} tone="amber" loading={loading} />
        <StatCard label="Offers" value={metrics.offers} icon={Award} tone="teal" loading={loading} />
        <StatCard label="Hired" value={metrics.hired} icon={CheckCircle2} tone="emerald" loading={loading} />
      </div>

      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-3 mb-5">
        <label className="relative flex-1 min-w-56">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-(--text-muted)" />
          <input value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder="Search by name, email, job or skill" aria-label="Search applicants" className={`${fieldStyles.input} pl-9`} />
        </label>
        <div className="relative">
          <button onClick={() => setShowFilters((s) => !s)} className={`${buttonStyles.secondary} ${activeFilters ? 'ring-2 ring-(--accent-primary)/40' : ''}`} aria-expanded={showFilters}>
            <SlidersHorizontal className="w-4 h-4" /> Filters {activeFilters > 0 && <Badge tone="blue" className="px-1.5! py-0!">{activeFilters}</Badge>}
          </button>
          {showFilters && (
            <div className="absolute right-0 mt-2 w-72 z-30 p-5 rounded-2xl bg-(--bg-card) border border-(--border-color) shadow-(--shadow-md) animate-fade-in">
              <label className="block mb-4">
                <span className={fieldStyles.label}>Stage</span>
                <select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)} className={fieldStyles.input}>
                  <option value="">All stages</option>
                  {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </label>
              <label className="block">
                <span className={fieldStyles.label}>Minimum match score: <strong className="text-(--accent-primary)">{filterMinScore}%</strong></span>
                <input type="range" min={0} max={100} step={10} value={filterMinScore} onChange={(e) => setFilterMinScore(Number(e.target.value))} className="w-full accent-(--accent-primary)" />
              </label>
              <div className="flex justify-between mt-5 pt-4 border-t border-(--border-color)">
                <button onClick={() => { setFilterStatus(''); setFilterMinScore(0); }} className={buttonStyles.ghost}>Clear</button>
                <button onClick={() => setShowFilters(false)} className={`${buttonStyles.primary} py-2!`}>Done</button>
              </div>
            </div>
          )}
        </div>
        <div className="inline-flex p-1 rounded-xl bg-(--bg-secondary) border border-(--border-color)" role="tablist" aria-label="View">
          {([['board', LayoutGrid, 'Board'], ['list', List, 'List']] as const).map(([value, Icon, label]) => (
            <button
              key={value}
              role="tab"
              aria-selected={view === value}
              onClick={() => setView(value)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-semibold transition ${view === value ? 'bg-(--bg-card) text-(--text-primary) shadow-(--shadow-sm)' : 'text-(--text-secondary) hover:text-(--text-primary)'}`}
            >
              <Icon className="w-4 h-4" /> {label}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-20"><Spinner size={32} /></div>
      ) : applicants.length === 0 ? (
        <div className="rounded-2xl bg-(--bg-card) border border-(--border-color)">
          <EmptyState icon={Inbox} title="No applicants yet" description="When candidates apply, they'll show up here so you can move them through your pipeline." />
        </div>
      ) : view === 'board' ? (
        <DragDropContext onDragEnd={onDragEnd}>
          <div className="flex gap-4 overflow-x-auto custom-scrollbar pb-4 -mx-4 px-4 sm:mx-0 sm:px-0">
            {STATUSES.map((status) => {
              const column = filtered.filter((a) => a.status === status);
              return (
                <div key={status} className="w-72 shrink-0 flex flex-col rounded-2xl bg-(--bg-secondary)/60 border border-(--border-color) max-h-[calc(100dvh-22rem)] min-h-64">
                  <div className="flex items-center justify-between px-4 py-3 border-b border-(--border-color)">
                    <span className="flex items-center gap-2 text-sm font-semibold text-(--text-primary)">
                      <span className="w-2.5 h-2.5 rounded-full" style={{ background: stageColor(status) }} />
                      {status}
                    </span>
                    <span className="text-xs font-bold text-(--text-muted) bg-(--bg-card) px-2 py-0.5 rounded-full">{column.length}</span>
                  </div>
                  <Droppable droppableId={status}>
                    {(provided, snapshot) => (
                      <div
                        ref={provided.innerRef}
                        {...provided.droppableProps}
                        className={`flex-1 p-2.5 space-y-2.5 overflow-y-auto custom-scrollbar transition-colors rounded-b-2xl ${snapshot.isDraggingOver ? 'bg-(--accent-primary)/8' : ''}`}
                      >
                        {column.length === 0 && !snapshot.isDraggingOver && (
                          <p className="text-center text-xs text-(--text-muted) py-8 border-2 border-dashed border-(--border-color) rounded-xl">Drop candidates here</p>
                        )}
                        {column.map((app, index) => (
                          <Draggable key={app.id} draggableId={`app-${app.id}`} index={index}>
                            {(dragProvided, dragSnapshot) => (
                              <div
                                ref={dragProvided.innerRef}
                                {...dragProvided.draggableProps}
                                {...dragProvided.dragHandleProps}
                                onClick={() => setSelectedId(app.id)}
                                className={`group rounded-xl bg-(--bg-card) border border-(--border-color) p-3.5 cursor-pointer hover:border-(--accent-primary)/50 hover:shadow-(--shadow-md) transition ${dragSnapshot.isDragging ? 'shadow-(--shadow-md) ring-2 ring-(--accent-primary) rotate-1' : ''}`}
                              >
                                <div className="flex items-start gap-3">
                                  <Avatar name={app.candidate?.user?.name} src={app.candidate?.profile_picture_url} size={36} />
                                  <div className="min-w-0 flex-1">
                                    <p className="font-semibold text-sm text-(--text-primary) truncate">{app.candidate?.user?.name || `Candidate #${app.candidate_id}`}</p>
                                    <p className="text-xs text-(--text-secondary) truncate">{jobId ? app.candidate?.user?.email : app.job?.title}</p>
                                  </div>
                                  <Badge tone={scoreTone(app.candidate_score ?? 0)} className="px-2! py-0.5!">{app.candidate_score ?? 0}%</Badge>
                                </div>
                                {splitSkills(app.candidate?.skills).length > 0 && (
                                  <div className="flex flex-wrap gap-1 mt-3">
                                    {splitSkills(app.candidate?.skills).slice(0, 3).map((skill) => (
                                      <span key={skill} className="px-1.5 py-0.5 rounded-md text-[11px] font-medium bg-(--bg-secondary) text-(--text-secondary) truncate max-w-24">{skill}</span>
                                    ))}
                                    {splitSkills(app.candidate?.skills).length > 3 && (
                                      <span className="px-1 text-[11px] font-semibold text-(--text-muted)">+{splitSkills(app.candidate?.skills).length - 3}</span>
                                    )}
                                  </div>
                                )}
                                <div className="flex items-center justify-between mt-3 text-[11px] text-(--text-muted)">
                                  <span>Applied {new Date(app.applied_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</span>
                                  {app.interview_date && INTERVIEW_STAGES.includes(app.status) && (
                                    <span className="inline-flex items-center gap-1 text-amber-500 font-medium">
                                      <Calendar className="w-3 h-3" />
                                      {new Date(app.interview_date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                                    </span>
                                  )}
                                </div>
                              </div>
                            )}
                          </Draggable>
                        ))}
                        {provided.placeholder}
                      </div>
                    )}
                  </Droppable>
                </div>
              );
            })}
          </div>
        </DragDropContext>
      ) : (
        <div className="rounded-2xl bg-(--bg-card) border border-(--border-color) overflow-x-auto">
          <table className="w-full text-left text-sm min-w-180">
            <thead>
              <tr className="border-b border-(--border-color) text-(--text-muted) uppercase text-xs tracking-wide">
                <th className="px-5 py-3 font-semibold">Candidate</th>
                {!jobId && <th className="px-5 py-3 font-semibold">Job</th>}
                <th className="px-5 py-3 font-semibold">Match</th>
                <th className="px-5 py-3 font-semibold">Stage</th>
                <th className="px-5 py-3 font-semibold">Applied</th>
                <th className="px-5 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-(--border-color)">
              {filtered.map((app) => (
                <tr key={app.id} onClick={() => setSelectedId(app.id)} className="cursor-pointer hover:bg-(--bg-secondary)/50 transition-colors">
                  <td className="px-5 py-3.5">
                    <div className="flex items-center gap-3">
                      <Avatar name={app.candidate?.user?.name} src={app.candidate?.profile_picture_url} size={34} />
                      <div className="min-w-0">
                        <p className="font-semibold text-(--text-primary) truncate">{app.candidate?.user?.name || `Candidate #${app.candidate_id}`}</p>
                        <p className="text-xs text-(--text-secondary) truncate">{app.candidate?.user?.email}</p>
                      </div>
                    </div>
                  </td>
                  {!jobId && <td className="px-5 py-3.5 text-(--text-secondary)">{app.job?.title}</td>}
                  <td className="px-5 py-3.5"><Badge tone={scoreTone(app.candidate_score ?? 0)}>{app.candidate_score ?? 0}%</Badge></td>
                  <td className="px-5 py-3.5" onClick={(e) => e.stopPropagation()}>
                    <select value={app.status} onChange={(e) => moveTo(app.id, e.target.value)} aria-label="Stage" className="glass-input px-2.5 py-1.5 text-xs font-semibold cursor-pointer">
                      {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                    </select>
                  </td>
                  <td className="px-5 py-3.5 text-(--text-secondary)">{new Date(app.applied_at).toLocaleDateString()}</td>
                  <td className="px-5 py-3.5 text-right" onClick={(e) => e.stopPropagation()}>
                    <button onClick={() => deleteApplicant(app)} className="p-2 rounded-lg text-(--text-muted) hover:text-rose-500 hover:bg-rose-500/10" aria-label="Delete application">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr><td colSpan={6} className="px-5 py-12 text-center text-(--text-secondary)">No applicants match these filters.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {selected && (
        <ApplicantDrawer
          app={selected}
          onClose={() => setSelectedId(null)}
          onMove={(status) => moveTo(selected.id, status)}
          onDelete={() => deleteApplicant(selected)}
          onChanged={(changes) => patchLocal(selected.id, changes)}
        />
      )}
    </div>
  );
};

function DrawerSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h3 className="text-xs font-semibold uppercase tracking-wider text-(--text-muted) mb-3">{title}</h3>
      {children}
    </section>
  );
}

function ScorePicker({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  return (
    <div>
      <div className="flex items-center justify-between text-sm mb-1.5">
        <span className="text-(--text-secondary)">{label}</span>
        <span className="font-semibold text-(--text-primary)">{value}/10</span>
      </div>
      <input type="range" min={1} max={10} value={value} onChange={(e) => onChange(Number(e.target.value))} className="w-full accent-(--accent-primary)" aria-label={label} />
    </div>
  );
}

function ApplicantDrawer({ app, onClose, onMove, onDelete, onChanged }: {
  app: Application;
  onClose: () => void;
  onMove: (status: string) => void;
  onDelete: () => void;
  onChanged: (changes: Partial<Application>) => void;
}) {
  const [scorecards, setScorecards] = useState<Scorecard[]>([]);
  const [newScorecard, setNewScorecard] = useState(EMPTY_SCORECARD);
  const [savingScorecard, setSavingScorecard] = useState(false);
  const [interviewDate, setInterviewDate] = useState(toLocalInput(app.interview_date));
  const [meetLink, setMeetLink] = useState(app.interview?.meet_link ?? '');
  const [savingInterview, setSavingInterview] = useState(false);
  const [generatingOffer, setGeneratingOffer] = useState(false);

  useEffect(() => {
    let cancelled = false;
    apiClient.get<Scorecard[]>(`/api/applications/${app.id}/scorecards`)
      .then((res) => { if (!cancelled) setScorecards(res.data); })
      .catch((err) => console.error('Error fetching scorecards', err));
    return () => { cancelled = true; };
  }, [app.id]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const saveInterview = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingInterview(true);
    const payload = { application_id: app.id, date: new Date(interviewDate).toISOString(), mode: 'Video call', meet_link: meetLink.trim() || null, duration: 60 };
    try {
      const res = app.interview_date
        ? await apiClient.patch(`/api/applications/${app.id}/interview`, payload)
        : await apiClient.post(`/api/applications/${app.id}/interview`, payload);
      onChanged({ interview_date: payload.date, interview: res.data });
      toast.success(app.interview_date ? 'Interview updated' : 'Interview scheduled — the candidate has been emailed');
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to schedule interview'));
    } finally {
      setSavingInterview(false);
    }
  };

  const submitScorecard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newScorecard.interviewer_name.trim()) return void toast.error('Interviewer name is required');
    setSavingScorecard(true);
    try {
      const res = await apiClient.post<Scorecard>(`/api/applications/${app.id}/scorecards`, newScorecard);
      setScorecards((prev) => [...prev, res.data]);
      setNewScorecard(EMPTY_SCORECARD);
      toast.success('Scorecard saved');
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to save scorecard'));
    } finally {
      setSavingScorecard(false);
    }
  };

  const generateOffer = async () => {
    setGeneratingOffer(true);
    try {
      const res = await apiClient.post<Application>(`/api/applications/${app.id}/generate-offer`);
      onChanged({ offer_letter_url: res.data.offer_letter_url });
      toast.success('Offer letter generated and emailed');
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to generate offer letter'));
    } finally {
      setGeneratingOffer(false);
    }
  };

  const c = app.candidate;
  const score = app.candidate_score ?? 0;
  const resume = safeUrl(app.resume_snapshot_url || c?.resume_url);
  const avg = (key: 'communication_score' | 'technical_score' | 'culture_score') =>
    scorecards.length ? (scorecards.reduce((sum, s) => sum + s[key], 0) / scorecards.length).toFixed(1) : null;

  // Portal to <body>: inside the page, the animated wrapper's stacking context put
  // the dashboard's top bar over the drawer header.
  return createPortal(
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label="Applicant details">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-lg h-full flex flex-col bg-(--bg-surface) border-l border-(--border-color) shadow-2xl animate-slide-in-right">
        <div className="p-5 sm:p-6 border-b border-(--border-color)">
          <div className="flex items-start gap-4">
            <Avatar name={c?.user?.name} src={c?.profile_picture_url} size={56} />
            <div className="min-w-0 flex-1">
              <h2 className="text-xl font-bold text-(--text-primary) truncate">{c?.user?.name || 'Applicant'}</h2>
              <p className="text-sm text-(--text-secondary) truncate">{app.job?.title}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                <StageBadge stage={app.status} />
                <Badge tone={scoreTone(score)}><Star className="w-3 h-3" /> {score}% match</Badge>
              </div>
            </div>
            <button onClick={onClose} className="p-2 rounded-lg text-(--text-muted) hover:text-(--text-primary) hover:bg-(--bg-secondary)" aria-label="Close">
              <X className="w-5 h-5" />
            </button>
          </div>
          <div className="mt-5 flex flex-wrap gap-2">
            <select value={app.status} onChange={(e) => onMove(e.target.value)} aria-label="Move to stage" className={`${fieldStyles.input} flex-1 min-w-40 font-semibold`}>
              {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
            {resume && <a href={resume} target="_blank" rel="noopener noreferrer" className={buttonStyles.secondary}><FileText className="w-4 h-4" /> Resume</a>}
            <button onClick={onDelete} className={`${buttonStyles.secondary} text-rose-500! hover:bg-rose-500/10!`} aria-label="Delete application"><Trash2 className="w-4 h-4" /></button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto custom-scrollbar p-5 sm:p-6 space-y-8">
          <DrawerSection title="Contact">
            <ul className="space-y-2.5 text-sm">
              {c?.user?.email && <li className="flex items-center gap-3"><Mail className="w-4 h-4 text-(--text-muted)" /><a href={`mailto:${c.user.email}`}>{c.user.email}</a></li>}
              {c?.phone && <li className="flex items-center gap-3"><Phone className="w-4 h-4 text-(--text-muted)" /><a href={`tel:${c.phone}`}>{c.phone}</a></li>}
              {c?.education && <li className="flex items-center gap-3 text-(--text-primary)"><GraduationCap className="w-4 h-4 text-(--text-muted)" />{c.education}</li>}
            </ul>
          </DrawerSection>

          {(INTERVIEW_STAGES.includes(app.status) || app.interview_date) && (
            <DrawerSection title="Interview">
              <form onSubmit={saveInterview} className="rounded-2xl border border-(--border-color) bg-(--bg-card) p-4 space-y-3">
                {app.interview_date && (
                  <p className="flex items-center gap-2 text-sm font-medium text-(--success)">
                    <Calendar className="w-4 h-4" />
                    {new Date(app.interview_date).toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}
                  </p>
                )}
                <div className="grid sm:grid-cols-2 gap-3">
                  <label className="block">
                    <span className={fieldStyles.label}>Date and time</span>
                    <input type="datetime-local" required value={interviewDate} onChange={(e) => setInterviewDate(e.target.value)} className={fieldStyles.input} />
                  </label>
                  <label className="block">
                    <span className={fieldStyles.label}>Meeting link</span>
                    <input type="text" value={meetLink} onChange={(e) => setMeetLink(e.target.value)} placeholder="meet.google.com/…" className={fieldStyles.input} />
                  </label>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button type="submit" disabled={savingInterview} className={`${buttonStyles.primary} flex-1`}>
                    {savingInterview ? <Spinner size={16} /> : <><Video className="w-4 h-4" /> {app.interview_date ? 'Update interview' : 'Schedule & email candidate'}</>}
                  </button>
                  {safeUrl(app.interview?.meet_link) && (
                    <a href={safeUrl(app.interview?.meet_link)} target="_blank" rel="noopener noreferrer" className={buttonStyles.secondary}>Join</a>
                  )}
                </div>
              </form>
            </DrawerSection>
          )}

          {app.status === 'Offer Extended' && (
            <DrawerSection title="Offer letter">
              <div className="rounded-2xl border border-emerald-500/25 bg-emerald-500/8 p-4">
                {app.offer_letter_url ? (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <span className="flex items-center gap-2 text-sm font-medium text-emerald-500"><CheckCircle2 className="w-4 h-4" /> Sent to the candidate</span>
                    <a href={safeUrl(app.offer_letter_url)} target="_blank" rel="noopener noreferrer" className={buttonStyles.secondary}>View PDF</a>
                  </div>
                ) : (
                  <button onClick={generateOffer} disabled={generatingOffer} className={`${buttonStyles.primary} w-full bg-emerald-600! hover:bg-emerald-700!`}>
                    {generatingOffer ? <Spinner size={16} /> : 'Generate & send offer letter'}
                  </button>
                )}
              </div>
            </DrawerSection>
          )}

          {(c?.skills || c?.experience) && (
            <DrawerSection title="Profile">
              {splitSkills(c?.skills).length > 0 && (
                <div className="flex flex-wrap gap-1.5 mb-4">
                  {splitSkills(c?.skills).map((skill) => (
                    <span key={skill} className="px-2.5 py-1 rounded-full text-xs font-medium bg-(--accent-primary)/10 text-(--accent-primary)">{skill}</span>
                  ))}
                </div>
              )}
              {c?.experience && (
                <div className="rounded-2xl border border-(--border-color) bg-(--bg-card) p-4">
                  <p className="flex items-center gap-2 text-sm font-semibold text-(--text-primary) mb-2"><Briefcase className="w-4 h-4 text-(--text-muted)" /> Experience</p>
                  <p className="text-sm text-(--text-secondary) whitespace-pre-line leading-relaxed">{c.experience}</p>
                </div>
              )}
            </DrawerSection>
          )}

          <DrawerSection title={`Scorecards${scorecards.length ? ` (${scorecards.length})` : ''}`}>
            {scorecards.length > 0 && (
              <>
                <div className="grid grid-cols-3 gap-2 mb-3">
                  {([['Communication', 'communication_score'], ['Technical', 'technical_score'], ['Culture', 'culture_score']] as const).map(([label, key]) => (
                    <div key={key} className="rounded-xl bg-(--bg-card) border border-(--border-color) p-3 text-center">
                      <p className="text-lg font-bold text-(--text-primary)">{avg(key)}</p>
                      <p className="text-[11px] text-(--text-muted)">{label} avg</p>
                    </div>
                  ))}
                </div>
                <ul className="space-y-2.5 mb-4">
                  {scorecards.map((sc) => (
                    <li key={sc.id} className="rounded-xl bg-(--bg-card) border border-(--border-color) p-3.5">
                      <div className="flex items-center justify-between text-sm mb-1.5">
                        <span className="font-semibold text-(--text-primary)">{sc.interviewer_name}</span>
                        <span className="text-xs text-(--text-muted)">{new Date(sc.created_at).toLocaleDateString()}</span>
                      </div>
                      <p className="text-xs text-(--text-secondary)">
                        Communication {sc.communication_score} · Technical {sc.technical_score} · Culture {sc.culture_score}
                      </p>
                      {sc.comments && <p className="text-sm text-(--text-primary) mt-2">“{sc.comments}”</p>}
                    </li>
                  ))}
                </ul>
              </>
            )}
            <form onSubmit={submitScorecard} className="rounded-2xl border border-dashed border-(--border-color-light) p-4 space-y-4">
              <p className="text-sm font-semibold text-(--text-primary)">Add feedback</p>
              <input value={newScorecard.interviewer_name} onChange={(e) => setNewScorecard({ ...newScorecard, interviewer_name: e.target.value })} placeholder="Interviewer name" maxLength={120} className={fieldStyles.input} />
              <ScorePicker label="Communication" value={newScorecard.communication_score} onChange={(v) => setNewScorecard({ ...newScorecard, communication_score: v })} />
              <ScorePicker label="Technical" value={newScorecard.technical_score} onChange={(v) => setNewScorecard({ ...newScorecard, technical_score: v })} />
              <ScorePicker label="Culture fit" value={newScorecard.culture_score} onChange={(v) => setNewScorecard({ ...newScorecard, culture_score: v })} />
              <textarea value={newScorecard.comments} onChange={(e) => setNewScorecard({ ...newScorecard, comments: e.target.value })} placeholder="Notes (shared with the candidate)" rows={3} maxLength={5000} className={`${fieldStyles.input} resize-y`} />
              <button type="submit" disabled={savingScorecard} className={`${buttonStyles.primary} w-full`}>
                {savingScorecard ? <Spinner size={16} /> : 'Save scorecard'}
              </button>
            </form>
          </DrawerSection>
        </div>
      </div>
    </div>,
    document.body,
  );
}

export default ApplicantManagement;
