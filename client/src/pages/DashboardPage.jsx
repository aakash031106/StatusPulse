import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock,
  PauseCircle,
  Plus,
  Radio,
  RefreshCw,
  XCircle,
} from 'lucide-react';
import { overviewApi } from '../api/endpoints.js';
import { LatencyChart } from '../components/charts/LatencyChart.jsx';
import { StatusDistributionChart } from '../components/charts/StatusDistributionChart.jsx';
import { UptimeChart } from '../components/charts/UptimeChart.jsx';
import { Card } from '../components/ui/Card.jsx';
import { ErrorAlert } from '../components/ui/ErrorAlert.jsx';
import { PageLoader } from '../components/ui/Spinner.jsx';
import { StatusBadge } from '../components/ui/StatusBadge.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useApi } from '../hooks/useApi.js';
import {
  canRolePerform,
  formatLatency,
  formatRelativeTime,
  formatUptime,
} from '../utils/formatters.js';

export function DashboardPage() {
  const { user } = useAuth();
  const [period, setPeriod] = useState('7d');

  const overview = useApi(({ signal }) => overviewApi.get({ signal }), [], {
    pollIntervalMs: 30000,
  });
  const stats = useApi(({ signal }) => overviewApi.stats({ period }, { signal }), [period], {
    pollIntervalMs: 30000,
  });

  if (overview.loading && !overview.data) {
    return <PageLoader label="Loading dashboard metrics..." />;
  }

  const counts = overview.data?.counts || {};
  const metrics24h = overview.data?.metrics24h || {};
  const recentIncidents = overview.data?.recentIncidents || [];
  const recentActivity = overview.data?.recentActivity || [];

  const latencySeries = (stats.data?.latencyTrends || []).map((item) => ({
    label: item.bucket.slice(11, 16),
    latencyMs: item.avgLatencyMs ?? 0,
  }));

  const statusDist = (stats.data?.statusDistribution || []).map((item) => ({
    name: item.status || 'unknown',
    count: item.count,
  }));

  const kpis = [
    {
      label: 'Total Monitors',
      value: counts.totalMonitors ?? 0,
      icon: Radio,
      tone: 'text-slate-700 bg-slate-100',
    },
    {
      label: 'Operational',
      value: counts.operationalMonitors ?? 0,
      icon: CheckCircle2,
      tone: 'text-emerald-700 bg-emerald-50',
    },
    {
      label: 'Degraded',
      value: counts.degradedMonitors ?? 0,
      icon: AlertTriangle,
      tone: 'text-amber-700 bg-amber-50',
    },
    {
      label: 'Down',
      value: counts.downMonitors ?? 0,
      icon: XCircle,
      tone: 'text-rose-700 bg-rose-50',
    },
    {
      label: 'Paused',
      value: counts.pausedMonitors ?? 0,
      icon: PauseCircle,
      tone: 'text-slate-600 bg-slate-100',
    },
    {
      label: 'Open Incidents',
      value: counts.openIncidents ?? 0,
      icon: AlertTriangle,
      tone: counts.openIncidents > 0 ? 'text-rose-700 bg-rose-50' : 'text-slate-600 bg-slate-100',
    },
    {
      label: '24h Uptime',
      value: formatUptime(metrics24h.overallUptime),
      icon: Activity,
      tone: 'text-emerald-700 bg-emerald-50',
    },
    {
      label: 'Avg Latency (24h)',
      value: formatLatency(metrics24h.averageLatencyMs),
      icon: Clock,
      tone: 'text-brand-700 bg-brand-50',
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Overview</h1>
          <p className="text-sm text-slate-500">
            Real-time health, uptime, and incident activity across your workspace
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Chart time range"
            value={period}
            onChange={(e) => setPeriod(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700"
          >
            <option value="24h">Last 24 hours</option>
            <option value="7d">Last 7 days</option>
            <option value="30d">Last 30 days</option>
          </select>

          <button
            type="button"
            onClick={() => {
              overview.refetch();
              stats.refetch();
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className="h-4 w-4" />
            Refresh
          </button>

          {canRolePerform(user?.role, 'monitor:write') && (
            <Link
              to="/monitors/new"
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-brand-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-brand-700"
            >
              <Plus className="h-4 w-4 shrink-0" />
              New Monitor
            </Link>
          )}
        </div>
      </div>

      <ErrorAlert
        message={overview.error || stats.error}
        onRetry={() => {
          overview.refetch();
          stats.refetch();
        }}
      />

      {/* KPI Grid */}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div
              key={kpi.label}
              className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500">{kpi.label}</span>
                <span className={`rounded-lg p-1.5 ${kpi.tone}`}>
                  <Icon className="h-4 w-4" />
                </span>
              </div>
              <p className="mt-2 text-2xl font-bold text-slate-900">{kpi.value}</p>
            </div>
          );
        })}
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card title="Uptime Trend" subtitle={`Daily uptime percentage (${period})`} className="lg:col-span-2">
          <UptimeChart data={stats.data?.uptimeTrends || []} />
        </Card>

        <Card title="Monitor Status Distribution" subtitle="Current breakdown across monitors">
          <StatusDistributionChart data={statusDist} nameKey="name" />
        </Card>
      </div>

      <Card title="Response Time Trend (24h)" subtitle="Hourly average latency for successful checks">
        <LatencyChart data={latencySeries} xKey="label" dataKey="latencyMs" />
      </Card>

      {/* Recent Incidents & Recent Activity */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card
          title="Recent Incidents"
          action={
            <Link to="/incidents" className="text-xs font-medium text-brand-600 hover:underline">
              View all
            </Link>
          }
        >
          {recentIncidents.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-500">
              No incidents recorded in this workspace.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {recentIncidents.map((inc) => (
                <li key={inc.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <Link
                      to={`/incidents/${inc.id}`}
                      className="block truncate text-sm font-medium text-slate-900 hover:text-brand-600"
                    >
                      {inc.title}
                    </Link>
                    <p className="truncate text-xs text-slate-500">
                      {inc.monitorName} &middot; {formatRelativeTime(inc.startedAt)}
                    </p>
                  </div>
                  <StatusBadge status={inc.status} />
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card
          title="Recent Monitoring Activity"
          action={
            <Link to="/monitors" className="text-xs font-medium text-brand-600 hover:underline">
              All monitors
            </Link>
          }
        >
          {recentActivity.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-500">
              No checks executed yet.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {recentActivity.map((act) => (
                <li key={act.id} className="py-2.5 flex items-center justify-between gap-3 text-sm">
                  <div className="min-w-0">
                    <Link
                      to={`/monitors/${act.monitorId}`}
                      className="block truncate font-medium text-slate-900 hover:text-brand-600"
                    >
                      {act.monitorName}
                    </Link>
                    <p className="text-xs text-slate-500">
                      {act.ok ? `HTTP ${act.statusCode}` : act.errorType || `HTTP ${act.statusCode}`} &middot;{' '}
                      {formatRelativeTime(act.checkedAt)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-xs font-mono text-slate-600">
                      {formatLatency(act.latencyMs)}
                    </span>
                    <StatusBadge status={act.ok ? 'operational' : 'down'} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
