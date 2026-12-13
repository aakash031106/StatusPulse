import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Edit, Pause, Play, Trash2, Zap } from 'lucide-react';
import { getApiErrorMessage } from '../api/client.js';
import { incidentsApi, monitorsApi } from '../api/endpoints.js';
import { LatencyChart } from '../components/charts/LatencyChart.jsx';
import { StatusDistributionChart } from '../components/charts/StatusDistributionChart.jsx';
import { UptimeChart } from '../components/charts/UptimeChart.jsx';
import { Card } from '../components/ui/Card.jsx';
import { ConfirmDialog } from '../components/ui/ConfirmDialog.jsx';
import { ErrorAlert } from '../components/ui/ErrorAlert.jsx';
import { PageLoader } from '../components/ui/Spinner.jsx';
import { StatusBadge } from '../components/ui/StatusBadge.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useApi } from '../hooks/useApi.js';
import {
  canRolePerform,
  formatDateTime,
  formatInterval,
  formatLatency,
  formatUptime,
} from '../utils/formatters.js';

export function MonitorDetailsPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { addToast } = useToast();

  const canWrite = canRolePerform(user?.role, 'monitor:write');
  const canControl = canRolePerform(user?.role, 'monitor:control');
  const canDelete = canRolePerform(user?.role, 'monitor:delete');

  const [period, setPeriod] = useState('24h');
  const [actionLoading, setActionLoading] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const monitorRes = useApi(({ signal }) => monitorsApi.get(id, { signal }), [id]);
  const statsRes = useApi(({ signal }) => monitorsApi.stats(id, { period }, { signal }), [
    id,
    period,
  ]);
  const checksRes = useApi(
    ({ signal }) => monitorsApi.checks(id, { page: 1, limit: 10, period: 'all' }, { signal }),
    [id]
  );
  const incidentsRes = useApi(
    ({ signal }) => incidentsApi.list({ monitorId: id, page: 1, limit: 5 }, { signal }),
    [id]
  );

  if (monitorRes.loading && !monitorRes.data) {
    return <PageLoader label="Loading monitor details..." />;
  }

  if (monitorRes.error) {
    return <ErrorAlert message={monitorRes.error} onRetry={monitorRes.refetch} />;
  }

  const monitor = monitorRes.data?.monitor;
  if (!monitor) return null;

  function refreshAll() {
    monitorRes.refetch();
    statsRes.refetch();
    checksRes.refetch();
    incidentsRes.refetch();
  }

  async function handleCheckNow() {
    setActionLoading(true);
    try {
      const res = await monitorsApi.checkNow(id);
      addToast(
        res.check.ok
          ? `Check succeeded: HTTP ${res.check.statusCode} (${res.check.latencyMs} ms)`
          : `Check failed: ${res.check.errorMessage || res.check.errorType}`,
        res.check.ok ? 'success' : 'error'
      );
      refreshAll();
    } catch (err) {
      addToast(getApiErrorMessage(err), 'error');
    } finally {
      setActionLoading(false);
    }
  }

  async function handleTogglePause() {
    setActionLoading(true);
    try {
      if (monitor.status === 'paused') {
        await monitorsApi.resume(id);
        addToast('Monitor resumed', 'success');
      } else {
        await monitorsApi.pause(id);
        addToast('Monitor paused', 'info');
      }
      monitorRes.refetch();
    } catch (err) {
      addToast(getApiErrorMessage(err), 'error');
    } finally {
      setActionLoading(false);
    }
  }

  async function handleDelete() {
    setActionLoading(true);
    try {
      await monitorsApi.remove(id);
      addToast('Monitor deleted', 'success');
      navigate('/monitors');
    } catch (err) {
      addToast(getApiErrorMessage(err), 'error');
      setActionLoading(false);
      setConfirmDelete(false);
    }
  }

  const windows = statsRes.data?.windows || {};
  const latencyPoints = (statsRes.data?.latencyHistory || []).map((p) => ({
    label: new Date(p.checkedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    latencyMs: p.latencyMs,
  }));
  const statusBuckets = (statsRes.data?.statusDistribution || []).map((b) => ({
    name: b.bucket,
    count: b.count,
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link
            to="/monitors"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
          >
            <ArrowLeft className="h-4 w-4" />
            Monitors
          </Link>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">{monitor.name}</h1>
            <StatusBadge
              status={monitor.status === 'paused' ? 'paused' : monitor.lastStatus}
              size="md"
            />
          </div>
          <p className="mt-1 font-mono text-sm text-slate-600 break-all">
            {monitor.method} {monitor.url}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canControl && monitor.status === 'active' && (
            <button
              type="button"
              disabled={actionLoading}
              onClick={handleCheckNow}
              className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-50"
            >
              <Zap className="h-4 w-4" />
              Check Now
            </button>
          )}
          {canControl && (
            <button
              type="button"
              disabled={actionLoading}
              onClick={handleTogglePause}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              {monitor.status === 'paused' ? (
                <>
                  <Play className="h-4 w-4 text-emerald-600" />
                  Resume
                </>
              ) : (
                <>
                  <Pause className="h-4 w-4 text-amber-600" />
                  Pause
                </>
              )}
            </button>
          )}
          {canWrite && (
            <Link
              to={`/monitors/${id}/edit`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <Edit className="h-4 w-4" />
              Edit
            </Link>
          )}
          {canDelete && (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3.5 py-2 text-sm font-medium text-rose-600 hover:bg-rose-50"
            >
              <Trash2 className="h-4 w-4" />
              Delete
            </button>
          )}
        </div>
      </div>

      {/* Config Summary & Multi-Window Uptime */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-6">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">24h Uptime</p>
          <p className="mt-1 text-xl font-bold text-slate-900">
            {formatUptime(windows['24h']?.uptimePercentage)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">7d Uptime</p>
          <p className="mt-1 text-xl font-bold text-slate-900">
            {formatUptime(windows['7d']?.uptimePercentage)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">30d Uptime</p>
          <p className="mt-1 text-xl font-bold text-slate-900">
            {formatUptime(windows['30d']?.uptimePercentage)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">90d Uptime</p>
          <p className="mt-1 text-xl font-bold text-slate-900">
            {formatUptime(windows['90d']?.uptimePercentage)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Avg Latency</p>
          <p className="mt-1 text-xl font-bold text-slate-900">
            {formatLatency(statsRes.data?.summary?.avgLatencyMs)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Interval / Expected</p>
          <p className="mt-1 text-sm font-semibold text-slate-900">
            {formatInterval(monitor.intervalSec)} &middot; {monitor.expectedStatus?.min}-
            {monitor.expectedStatus?.max}
          </p>
        </div>
      </div>

      {/* Period Filter + Charts */}
      <div className="flex items-center justify-between">
        <h2 className="text-base font-semibold text-slate-900">Performance &amp; Uptime</h2>
        <select
          aria-label="Monitor analytics period"
          value={period}
          onChange={(e) => setPeriod(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
        >
          <option value="24h">24 hours</option>
          <option value="7d">7 days</option>
          <option value="30d">30 days</option>
          <option value="90d">90 days</option>
        </select>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card title="Response Time History">
          <LatencyChart data={latencyPoints} xKey="label" dataKey="latencyMs" />
        </Card>
        <Card title="Daily Uptime">
          <UptimeChart data={statsRes.data?.dailyUptime || []} />
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card title="Response Status Distribution">
          <StatusDistributionChart data={statusBuckets} nameKey="name" />
        </Card>

        <Card
          title="Recent Checks"
          className="lg:col-span-2"
          action={
            <Link
              to={`/monitors/${id}/checks`}
              className="text-xs font-medium text-brand-600 hover:underline"
            >
              Full check history
            </Link>
          }
        >
          {(checksRes.data?.items || []).length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-500">No checks recorded yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 text-slate-500">
                  <tr>
                    <th className="pb-2">Time</th>
                    <th className="pb-2">Result</th>
                    <th className="pb-2">Status</th>
                    <th className="pb-2">Latency</th>
                    <th className="pb-2">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {checksRes.data.items.map((c) => (
                    <tr key={c.id}>
                      <td className="py-2 text-slate-600">{formatDateTime(c.checkedAt)}</td>
                      <td className="py-2">
                        <StatusBadge status={c.ok ? 'operational' : 'down'} />
                      </td>
                      <td className="py-2 font-mono">{c.statusCode ?? '—'}</td>
                      <td className="py-2 font-mono">{formatLatency(c.latencyMs)}</td>
                      <td className="py-2 text-slate-500 truncate max-w-[200px]">
                        {c.errorMessage || 'OK'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>

      {/* Incident History */}
      <Card title="Incident History">
        {(incidentsRes.data?.items || []).length === 0 ? (
          <p className="py-4 text-sm text-slate-500">No incidents recorded for this monitor.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {incidentsRes.data.items.map((inc) => (
              <li key={inc.id} className="py-3 flex items-center justify-between gap-4">
                <div>
                  <Link
                    to={`/incidents/${inc.id}`}
                    className="text-sm font-medium text-slate-900 hover:text-brand-600"
                  >
                    {inc.title}
                  </Link>
                  <p className="text-xs text-slate-500">
                    Started {formatDateTime(inc.startedAt)} &middot; {inc.cause}
                  </p>
                </div>
                <StatusBadge status={inc.status} />
              </li>
            ))}
          </ul>
        )}
      </Card>

      <ConfirmDialog
        open={confirmDelete}
        title="Delete monitor"
        message={`Are you sure you want to delete "${monitor.name}"? All check results, daily statistics, and incidents for this monitor will be permanently removed.`}
        confirmLabel="Delete Monitor"
        loading={actionLoading}
        onConfirm={handleDelete}
        onCancel={() => setConfirmDelete(false)}
      />
    </div>
  );
}
