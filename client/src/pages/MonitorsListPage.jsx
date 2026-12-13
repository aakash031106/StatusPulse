import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Pause, Play, Plus, Radio, Search, Zap } from 'lucide-react';
import { getApiErrorMessage } from '../api/client.js';
import { monitorsApi } from '../api/endpoints.js';
import { EmptyState } from '../components/ui/EmptyState.jsx';
import { ErrorAlert } from '../components/ui/ErrorAlert.jsx';
import { Pagination } from '../components/ui/Pagination.jsx';
import { PageLoader } from '../components/ui/Spinner.jsx';
import { StatusBadge } from '../components/ui/StatusBadge.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useApi } from '../hooks/useApi.js';
import {
  canRolePerform,
  formatInterval,
  formatLatency,
  formatRelativeTime,
} from '../utils/formatters.js';

export function MonitorsListPage() {
  const { user } = useAuth();
  const { addToast } = useToast();
  const canWrite = canRolePerform(user?.role, 'monitor:write');
  const canControl = canRolePerform(user?.role, 'monitor:control');

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [healthFilter, setHealthFilter] = useState('all');
  const [sortBy, setSortBy] = useState('createdAt');
  const [busyId, setBusyId] = useState(null);

  const { data, loading, error, refetch } = useApi(
    ({ signal }) =>
      monitorsApi.list(
        {
          page,
          limit: 12,
          search: search.trim() || undefined,
          status: statusFilter,
          lastStatus: healthFilter,
          sortBy,
          sortOrder: sortBy === 'name' ? 'asc' : 'desc',
        },
        { signal }
      ),
    [page, search, statusFilter, healthFilter, sortBy]
  );

  async function handleTogglePause(monitor) {
    setBusyId(monitor.id);
    try {
      if (monitor.status === 'paused') {
        await monitorsApi.resume(monitor.id);
        addToast(`Resumed ${monitor.name}`, 'success');
      } else {
        await monitorsApi.pause(monitor.id);
        addToast(`Paused ${monitor.name}`, 'info');
      }
      refetch();
    } catch (err) {
      addToast(getApiErrorMessage(err), 'error');
    } finally {
      setBusyId(null);
    }
  }

  async function handleCheckNow(monitor) {
    setBusyId(monitor.id);
    try {
      const res = await monitorsApi.checkNow(monitor.id);
      addToast(
        res.check.ok
          ? `${monitor.name}: OK (${res.check.latencyMs} ms)`
          : `${monitor.name}: Failed (${res.check.errorType})`,
        res.check.ok ? 'success' : 'error'
      );
      refetch();
    } catch (err) {
      addToast(getApiErrorMessage(err), 'error');
    } finally {
      setBusyId(null);
    }
  }

  const monitors = data?.items || [];
  const pagination = data?.pagination || { page: 1, totalPages: 1, total: 0 };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Monitors</h1>
          <p className="text-sm text-slate-500">
            Configure HTTP/HTTPS endpoints, check intervals, and failure thresholds
          </p>
        </div>

        {canWrite && (
          <Link
            to="/monitors/new"
            className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700"
          >
            <Plus className="h-4 w-4" />
            Create Monitor
          </Link>
        )}
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-4">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="search"
            value={search}
            maxLength={60}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search name or URL..."
            className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
          />
        </div>

        <select
          aria-label="Filter by state"
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
        >
          <option value="all">All States</option>
          <option value="active">Active</option>
          <option value="paused">Paused</option>
        </select>

        <select
          aria-label="Filter by health"
          value={healthFilter}
          onChange={(e) => {
            setHealthFilter(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
        >
          <option value="all">All Health Statuses</option>
          <option value="operational">Operational</option>
          <option value="degraded">Degraded</option>
          <option value="down">Down</option>
          <option value="unknown">Pending</option>
        </select>

        <select
          aria-label="Sort monitors"
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
        >
          <option value="createdAt">Newest first</option>
          <option value="name">Name (A-Z)</option>
          <option value="lastCheckedAt">Last checked</option>
          <option value="lastLatencyMs">Highest latency</option>
        </select>
      </div>

      <ErrorAlert message={error} onRetry={refetch} />

      {loading && !data ? (
        <PageLoader label="Loading monitors..." />
      ) : monitors.length === 0 ? (
        <EmptyState
          icon={Radio}
          title="No monitors found"
          description="Create your first API monitor to start tracking uptime and latency."
          action={
            canWrite && (
              <Link
                to="/monitors/new"
                className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700"
              >
                <Plus className="h-4 w-4" />
                Create Monitor
              </Link>
            )
          }
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Monitor</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Interval</th>
                  <th className="px-4 py-3">Latency</th>
                  <th className="px-4 py-3">Last Checked</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {monitors.map((m) => (
                  <tr key={m.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3.5">
                      <Link
                        to={`/monitors/${m.id}`}
                        className="font-semibold text-slate-900 hover:text-brand-600"
                      >
                        {m.name}
                      </Link>
                      <p className="truncate max-w-xs text-xs font-mono text-slate-500">
                        {m.method} {m.url}
                      </p>
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusBadge status={m.status === 'paused' ? 'paused' : m.lastStatus} />
                    </td>
                    <td className="px-4 py-3.5 text-slate-600">{formatInterval(m.intervalSec)}</td>
                    <td className="px-4 py-3.5 font-mono text-slate-700">
                      {formatLatency(m.lastLatencyMs)}
                    </td>
                    <td className="px-4 py-3.5 text-slate-500">
                      {formatRelativeTime(m.lastCheckedAt)}
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {canControl && m.status === 'active' && (
                          <button
                            type="button"
                            disabled={busyId === m.id}
                            onClick={() => handleCheckNow(m)}
                            title="Run immediate check"
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                          >
                            <Zap className="h-3.5 w-3.5 text-brand-600" />
                            Check
                          </button>
                        )}
                        {canControl && (
                          <button
                            type="button"
                            disabled={busyId === m.id}
                            onClick={() => handleTogglePause(m)}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                          >
                            {m.status === 'paused' ? (
                              <>
                                <Play className="h-3.5 w-3.5 text-emerald-600" />
                                Resume
                              </>
                            ) : (
                              <>
                                <Pause className="h-3.5 w-3.5 text-amber-600" />
                                Pause
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <Pagination
            page={pagination.page}
            totalPages={pagination.totalPages}
            total={pagination.total}
            onPageChange={setPage}
          />
        </div>
      )}
    </div>
  );
}
