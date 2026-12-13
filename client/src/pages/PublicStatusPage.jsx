import { Link, useParams } from 'react-router-dom';
import { Activity, AlertTriangle, CheckCircle2, XCircle } from 'lucide-react';
import { publicApi } from '../api/endpoints.js';
import { Card } from '../components/ui/Card.jsx';
import { ErrorAlert } from '../components/ui/ErrorAlert.jsx';
import { PageLoader } from '../components/ui/Spinner.jsx';
import { StatusBadge } from '../components/ui/StatusBadge.jsx';
import { useApi } from '../hooks/useApi.js';
import { formatDateTime, formatLatency, formatUptime } from '../utils/formatters.js';

export function PublicStatusPage() {
  const { slug } = useParams();
  const { data, loading, error, refetch } = useApi(
    ({ signal }) => publicApi.status(slug, { signal }),
    [slug],
    { pollIntervalMs: 60000 }
  );

  if (loading && !data) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <PageLoader label="Loading service status..." />
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="max-w-md w-full space-y-4">
          <ErrorAlert message={error} onRetry={refetch} />
          <div className="text-center">
            <Link to="/" className="text-sm font-medium text-brand-600 hover:underline">
              Return to StatusPulse
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const overall = data?.overallStatus || 'operational';
  const bannerCfg =
    overall === 'operational'
      ? {
          bg: 'bg-emerald-600 text-white',
          text: 'All Systems Operational',
          Icon: CheckCircle2,
        }
      : overall === 'degraded'
        ? {
            bg: 'bg-amber-500 text-white',
            text: 'Partial System Degradation',
            Icon: AlertTriangle,
          }
        : {
            bg: 'bg-rose-600 text-white',
            text: 'Major Service Disruption',
            Icon: XCircle,
          };

  const BannerIcon = bannerCfg.Icon;

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="max-w-4xl mx-auto px-4 py-6 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-600 text-white">
              <Activity className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-900">{data.workspace.title}</h1>
              {data.workspace.description && (
                <p className="text-sm text-slate-500">{data.workspace.description}</p>
              )}
            </div>
          </div>
          <span className="text-xs text-slate-400">
            Updated {formatDateTime(data.generatedAt)}
          </span>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 py-8 space-y-8">
        <div className={`rounded-xl px-6 py-4 shadow-sm flex items-center gap-3 ${bannerCfg.bg}`}>
          <BannerIcon className="h-6 w-6 shrink-0" />
          <span className="text-lg font-semibold">{bannerCfg.text}</span>
        </div>

        <Card title="Services" subtitle="Current availability and historical uptime">
          {(data.monitors || []).length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-500">
              No public monitors have been published for this workspace.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {data.monitors.map((m) => (
                <div key={m.id} className="py-4 first:pt-0 last:pb-0 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-semibold text-slate-900">{m.name}</p>
                      <p className="text-xs text-slate-500">
                        Uptime: {formatUptime(m.uptimePercentage)} &middot; Latency:{' '}
                        {formatLatency(m.lastLatencyMs)}
                      </p>
                    </div>
                    <StatusBadge status={m.status} />
                  </div>

                  {/* Uptime bar blocks */}
                  {m.dailyHistory && m.dailyHistory.length > 0 && (
                    <div className="flex items-center gap-1 pt-1" aria-label="Daily uptime history">
                      {m.dailyHistory.slice(-45).map((day) => {
                        const pct = day.uptimePercentage ?? 100;
                        const color =
                          pct >= 99.5
                            ? 'bg-emerald-500'
                            : pct >= 95
                              ? 'bg-amber-400'
                              : 'bg-rose-500';
                        return (
                          <div
                            key={day.date}
                            title={`${day.date}: ${pct}% (${day.okChecks}/${day.totalChecks})`}
                            className={`h-6 flex-1 min-w-[3px] rounded-sm ${color}`}
                          />
                        );
                      })}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card title="Recent Incidents">
          {(data.incidents || []).length === 0 ? (
            <p className="py-4 text-sm text-slate-500">No recent incidents reported.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {data.incidents.map((inc) => (
                <li key={inc.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">{inc.title}</p>
                    <p className="text-xs text-slate-500">
                      {inc.monitorName} &middot; Started {formatDateTime(inc.startedAt)}
                      {inc.resolvedAt ? ` · Resolved ${formatDateTime(inc.resolvedAt)}` : ''}
                    </p>
                  </div>
                  <StatusBadge status={inc.status} />
                </li>
              ))}
            </ul>
          )}
        </Card>
      </main>
    </div>
  );
}
