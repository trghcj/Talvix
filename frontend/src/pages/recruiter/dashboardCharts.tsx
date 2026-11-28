import { Link } from 'react-router-dom';
import {
  Area, AreaChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import { chartTooltip, stageColor } from '../../components/ui/styles';

const shortDate = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

export function ApplicationsOverTime({ data }: { data: { date: string; applications: number }[] }) {
  return (
    <div className="h-64">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
          <defs>
            <linearGradient id="appsFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--accent-primary)" stopOpacity={0.35} />
              <stop offset="100%" stopColor="var(--accent-primary)" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border-color)" vertical={false} />
          <XAxis dataKey="date" tickFormatter={shortDate} stroke="var(--text-muted)" tick={{ fontSize: 12 }} tickLine={false} axisLine={false} minTickGap={24} />
          <YAxis allowDecimals={false} stroke="var(--text-muted)" tick={{ fontSize: 12 }} tickLine={false} axisLine={false} />
          <Tooltip {...chartTooltip} labelFormatter={(v) => shortDate(String(v))} formatter={(v) => [v, 'Applications']} />
          <Area type="monotone" dataKey="applications" stroke="var(--accent-primary)" strokeWidth={2.5} fill="url(#appsFill)" activeDot={{ r: 5 }} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Horizontal funnel: one bar per stage, width relative to the biggest stage. */
export function PipelineFunnel({ funnel }: { funnel: Record<string, number> }) {
  const stages = Object.entries(funnel);
  const max = Math.max(1, ...stages.map(([, n]) => n));
  const total = stages.reduce((sum, [, n]) => sum + n, 0);
  return (
    <ul className="space-y-3">
      {stages.map(([stage, n]) => (
        <li key={stage}>
          <div className="flex items-center justify-between text-sm mb-1.5">
            <span className="font-medium text-(--text-secondary)">{stage}</span>
            <span className="font-semibold text-(--text-primary) tabular-nums">
              {n}
              <span className="ml-1.5 text-xs font-normal text-(--text-muted)">{total ? Math.round((n / total) * 100) : 0}%</span>
            </span>
          </div>
          <div className="h-2.5 rounded-full bg-(--bg-secondary) overflow-hidden">
            <div className="h-full rounded-full transition-all duration-700" style={{ width: `${(n / max) * 100}%`, background: stageColor(stage) }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

export function StageDonut({ funnel }: { funnel: Record<string, number> }) {
  const data = Object.entries(funnel).map(([name, value]) => ({ name, value })).filter((d) => d.value > 0);
  const total = data.reduce((sum, d) => sum + d.value, 0);
  return (
    <div className="flex flex-col sm:flex-row lg:flex-col xl:flex-row items-center gap-6">
      <div className="relative w-44 h-44 shrink-0">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={data} dataKey="value" nameKey="name" innerRadius={56} outerRadius={80} paddingAngle={3} stroke="none">
              {data.map((d) => <Cell key={d.name} fill={stageColor(d.name)} />)}
            </Pie>
            <Tooltip {...chartTooltip} />
          </PieChart>
        </ResponsiveContainer>
        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
          <span className="text-2xl font-bold text-(--text-primary)">{total}</span>
          <span className="text-xs text-(--text-muted)">applicants</span>
        </div>
      </div>
      <ul className="w-full space-y-2 text-sm">
        {data.map((d) => (
          <li key={d.name} className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-2 text-(--text-secondary)">
              <span className="w-2.5 h-2.5 rounded-full" style={{ background: stageColor(d.name) }} />
              {d.name}
            </span>
            <span className="font-semibold text-(--text-primary) tabular-nums">{d.value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function TopJobs({ jobs }: { jobs: { job_id: number; title: string; applicants: number }[] }) {
  const max = Math.max(1, ...jobs.map((j) => j.applicants));
  return (
    <ul className="space-y-4">
      {jobs.map((job, i) => (
        <li key={job.job_id}>
          <Link to={`/dashboard/jobs/${job.job_id}/applicants`} className="group block">
            <div className="flex items-center justify-between gap-3 text-sm mb-1.5">
              <span className="flex items-center gap-2 min-w-0">
                <span className="w-5 text-xs font-bold text-(--text-muted)">{i + 1}</span>
                <span className="font-medium text-(--text-primary) truncate group-hover:text-(--accent-primary) transition-colors">{job.title}</span>
              </span>
              <span className="font-semibold text-(--text-primary) tabular-nums">{job.applicants}</span>
            </div>
            <div className="ml-7 h-1.5 rounded-full bg-(--bg-secondary) overflow-hidden">
              <div className="h-full rounded-full bg-linear-to-r from-(--accent-primary) to-violet-500" style={{ width: `${(job.applicants / max) * 100}%` }} />
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}
