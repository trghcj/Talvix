import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Calendar, ClipboardList, ExternalLink, FileText, MessageSquareQuote, PartyPopper, Video } from 'lucide-react';
import { apiClient } from '../../services/api';
import { useApiData } from '../../hooks/useApiData';
import { apiErrorMessage, type Application } from '../../types/api';
import { EmptyState, PageHeader, Skeleton, StageBadge } from '../../components/ui/kit';
import { buttonStyles } from '../../components/ui/styles';
import { safeUrl } from '../../utils/safeUrl';

// The steps a candidate sees; interview stages are shown as one step.
const STEPS = ['Applied', 'Screening', 'Interview', 'Offer', 'Hired'];
const stepIndex = (status: string) => ({
  Applied: 0, Screening: 1, Shortlisted: 1, 'Technical Interview': 2, 'HR Interview': 2, 'Offer Extended': 3, Hired: 4,
} as Record<string, number>)[status] ?? 0;

const FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'active', label: 'In progress' },
  { key: 'offers', label: 'Offers' },
  { key: 'closed', label: 'Closed' },
] as const;
type FilterKey = typeof FILTERS[number]['key'];

const isClosed = (s: string) => s === 'Rejected' || s === 'Withdrawn';

function ProgressSteps({ status }: { status: string }) {
  if (isClosed(status)) {
    return <p className="text-sm text-(--text-secondary)">{status === 'Rejected' ? "The company decided not to move forward this time. Keep going — there are more roles waiting." : 'You withdrew this application.'}</p>;
  }
  const current = stepIndex(status);
  return (
    <ol className="flex items-center gap-2" aria-label={`Progress: ${status}`}>
      {STEPS.map((step, i) => (
        <li key={step} className="flex-1 min-w-0">
          <div className={`h-1.5 rounded-full ${i <= current ? 'bg-(--accent-primary)' : 'bg-(--bg-secondary)'}`} />
          <p className={`mt-1.5 text-[11px] font-medium truncate ${i === current ? 'text-(--accent-primary)' : i < current ? 'text-(--text-secondary)' : 'text-(--text-muted)'}`}>{step}</p>
        </li>
      ))}
    </ol>
  );
}

const MyApplications = () => {
  const { data, loading, reload } = useApiData<Application[]>('/api/applications');
  const applications = useMemo(() => data ?? [], [data]);
  const [filter, setFilter] = useState<FilterKey>('all');
  const [accepting, setAccepting] = useState<number | null>(null);

  const counts = useMemo(() => ({
    all: applications.length,
    active: applications.filter((a) => !isClosed(a.status) && a.status !== 'Hired' && a.status !== 'Offer Extended').length,
    offers: applications.filter((a) => a.status === 'Offer Extended' || a.status === 'Hired').length,
    closed: applications.filter((a) => isClosed(a.status)).length,
  }), [applications]);

  const visible = applications.filter((a) =>
    filter === 'all' ? true
      : filter === 'active' ? !isClosed(a.status) && a.status !== 'Hired' && a.status !== 'Offer Extended'
        : filter === 'offers' ? a.status === 'Offer Extended' || a.status === 'Hired'
          : isClosed(a.status));

  const handleAcceptOffer = async (app: Application) => {
    if (!window.confirm(`Accept the offer for ${app.job?.title}?`)) return;
    setAccepting(app.id);
    try {
      await apiClient.post(`/api/applications/${app.id}/accept-offer`);
      toast.success('Offer accepted — congratulations!');
      reload();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to accept offer'));
    } finally {
      setAccepting(null);
    }
  };

  return (
    <div className="max-w-4xl mx-auto animate-fade-in">
      <PageHeader title="My applications" subtitle="Follow every application from submission to offer." icon={ClipboardList} />

      {loading ? (
        <div className="space-y-4">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-40" />)}</div>
      ) : applications.length === 0 ? (
        <div className="rounded-2xl bg-(--bg-card) border border-(--border-color)">
          <EmptyState
            icon={ClipboardList}
            title="You haven't applied anywhere yet"
            description="Find a role you like and apply in one click with your Talvix profile."
            action={<Link to="/dashboard/candidate/jobs" className={buttonStyles.primary}>Browse jobs</Link>}
          />
        </div>
      ) : (
        <>
          <div className="flex flex-wrap gap-2 mb-5" role="tablist" aria-label="Filter applications">
            {FILTERS.map(({ key, label }) => (
              <button
                key={key}
                role="tab"
                aria-selected={filter === key}
                onClick={() => setFilter(key)}
                className={`px-3.5 py-1.5 rounded-full text-sm font-semibold transition ${filter === key ? 'bg-(--accent-primary) text-white' : 'bg-(--bg-card) border border-(--border-color) text-(--text-secondary) hover:text-(--text-primary)'}`}
              >
                {label} <span className="opacity-70 ml-0.5">{counts[key]}</span>
              </button>
            ))}
          </div>

          {visible.length === 0 && <p className="text-center py-12 text-(--text-secondary)">Nothing here right now.</p>}

          <ul className="space-y-4">
            {visible.map((app) => {
              const website = safeUrl(app.job?.organization?.website_url);
              const meetLink = safeUrl(app.interview?.meet_link);
              const interviewDate = app.interview?.date ? new Date(app.interview.date) : null;
              const interviewPast = interviewDate ? interviewDate < new Date() : false;
              return (
                <li key={app.id} className="rounded-2xl bg-(--bg-card) border border-(--border-color) shadow-(--shadow-sm) overflow-hidden">
                  <div className="p-5 sm:p-6">
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex items-start gap-3 min-w-0">
                        <span className="w-11 h-11 rounded-xl bg-(--bg-secondary) flex items-center justify-center shrink-0 overflow-hidden">
                          {safeUrl(app.job?.organization?.logo_url)
                            ? <img src={safeUrl(app.job?.organization?.logo_url)} alt="" className="w-full h-full object-contain bg-white p-1" />
                            : <span className="font-bold text-(--accent-primary)">{app.job?.organization?.name?.[0] ?? '?'}</span>}
                        </span>
                        <div className="min-w-0">
                          <Link to={`/dashboard/candidate/jobs/${app.job_id}`} className="font-semibold text-(--text-primary)! hover:text-(--accent-primary)! truncate block">{app.job?.title}</Link>
                          <p className="text-sm text-(--text-secondary)">
                            {website ? <a href={website} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1">{app.job?.organization?.name}<ExternalLink className="w-3 h-3" /></a> : app.job?.organization?.name}
                            <span className="text-(--text-muted)"> · Applied {new Date(app.applied_at).toLocaleDateString(undefined, { dateStyle: 'medium' })}</span>
                          </p>
                        </div>
                      </div>
                      <StageBadge stage={app.status} />
                    </div>

                    <div className="mt-5"><ProgressSteps status={app.status} /></div>
                  </div>

                  {interviewDate && app.status !== 'Hired' && !isClosed(app.status) && (
                    <div className="px-5 sm:px-6 py-4 border-t border-(--border-color) bg-amber-500/5 flex flex-wrap items-center justify-between gap-3">
                      <span className="flex items-center gap-2 text-sm font-medium text-(--text-primary)">
                        <Calendar className="w-4 h-4 text-amber-500" />
                        Interview {interviewPast ? 'was on' : 'on'} {interviewDate.toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}
                      </span>
                      {!interviewPast && meetLink && (
                        <a href={meetLink} target="_blank" rel="noopener noreferrer" className={`${buttonStyles.primary} py-2!`}><Video className="w-4 h-4" /> Join meeting</a>
                      )}
                    </div>
                  )}

                  {app.status === 'Offer Extended' && app.offer_letter_url && (
                    <div className="px-5 sm:px-6 py-4 border-t border-emerald-500/20 bg-emerald-500/8 flex flex-wrap items-center justify-between gap-3">
                      <span className="flex items-center gap-2 text-sm font-semibold text-emerald-500"><PartyPopper className="w-4 h-4" /> You have an offer!</span>
                      <div className="flex gap-2">
                        <a href={safeUrl(app.offer_letter_url)} target="_blank" rel="noopener noreferrer" className={`${buttonStyles.secondary} py-2!`}><FileText className="w-4 h-4" /> Offer letter</a>
                        <button onClick={() => handleAcceptOffer(app)} disabled={accepting === app.id} className={`${buttonStyles.primary} py-2! bg-emerald-600! hover:bg-emerald-700!`}>
                          {accepting === app.id ? 'Accepting…' : 'Accept offer'}
                        </button>
                      </div>
                    </div>
                  )}

                  {app.scorecards && app.scorecards.length > 0 && (
                    <details className="group border-t border-(--border-color)">
                      <summary className="px-5 sm:px-6 py-3.5 cursor-pointer list-none flex items-center gap-2 text-sm font-medium text-(--text-secondary) hover:text-(--text-primary)">
                        <MessageSquareQuote className="w-4 h-4" /> Interview feedback ({app.scorecards.length})
                        <span className="ml-auto text-xs group-open:rotate-180 transition">▾</span>
                      </summary>
                      <ul className="px-5 sm:px-6 pb-5 space-y-3">
                        {app.scorecards.map((sc) => (
                          <li key={sc.id} className="rounded-xl bg-(--bg-secondary)/60 p-4">
                            <p className="text-sm font-semibold text-(--text-primary)">{sc.interviewer_name}</p>
                            <p className="text-xs text-(--text-secondary) mt-1">Communication {sc.communication_score}/10 · Technical {sc.technical_score}/10 · Culture {sc.culture_score}/10</p>
                            {sc.comments && <p className="text-sm text-(--text-primary) mt-2">“{sc.comments}”</p>}
                          </li>
                        ))}
                      </ul>
                    </details>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
};

export default MyApplications;
