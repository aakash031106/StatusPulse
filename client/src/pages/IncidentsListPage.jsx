import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AlertTriangle, Search } from 'lucide-react';
import { incidentsApi } from '../api/endpoints.js';
import { EmptyState } from '../components/ui/EmptyState.jsx';
import { ErrorAlert } from '../components/ui/ErrorAlert.jsx';
import { Pagination } from '../components/ui/Pagination.jsx';
import { PageLoader } from '../components/ui/Spinner.jsx';
import { StatusBadge } from '../components/ui/StatusBadge.jsx';
import { useApi } from '../hooks/useApi.js';
import { formatDateTime, formatDuration } from '../utils/formatters.js';

export function IncidentsListPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [page, setPage] = useState(1);
  const status = searchParams.get('status') || 'all';
  const [search, setSearch] = useState('');

  const { data, loading, error, refetch } = useApi(
    ({ signal }) =>
      incidentsApi.list(
        {
          page,
          limit: 15,
          status,
          search: search.trim() || undefined,
        },
        { signal }
      ),
    [page, status, search]
  );

  const items = data?.items || [];
  const pagination = data?.pagination || { page: 1, totalPages: 1, total: 0 };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Incidents</h1>
        <p className="text-sm text-slate-500">
          Track active outages, acknowledge alerts, add timeline notes, and review resolutions
        </p>
      </div>

      <div className="flex flex-wrap gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="search"
            maxLength={60}
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search incidents by title or cause..."
            className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
          />
        </div>

        <select
          aria-label="Filter incidents by status"
          value={status}
          onChange={(e) => {
            const nextStatus = e.target.value;
            const nextParams = new URLSearchParams(searchParams);
            if (nextStatus === 'all') {
              nextParams.delete('status');
            } else {
              nextParams.set('status', nextStatus);
            }
            setSearchParams(nextParams);
            setPage(1);
          }}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
        >
          <option value="all">All Statuses</option>
          <option value="open">Open</option>
          <option value="acknowledged">Acknowledged</option>
          <option value="resolved">Resolved</option>
        </select>
      </div>

      <ErrorAlert message={error} onRetry={refetch} />

      {loading && !data ? (
        <PageLoader label="Loading incidents..." />
      ) : items.length === 0 ? (
        <EmptyState
          icon={AlertTriangle}
          title="No incidents found"
          description="Your monitors have not triggered any incidents matching the current filters."
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Incident</th>
                  <th className="px-4 py-3">Monitor</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Started</th>
                  <th className="px-4 py-3">Duration</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((inc) => (
                  <tr key={inc.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3.5">
                      <Link
                        to={`/incidents/${inc.id}`}
                        className="font-semibold text-slate-900 hover:text-brand-600"
                      >
                        {inc.title}
                      </Link>
                      <p className="truncate max-w-md text-xs text-slate-500">{inc.cause}</p>
                    </td>
                    <td className="px-4 py-3.5 text-slate-700">
                      <Link
                        to={`/monitors/${inc.monitorId}`}
                        className="hover:text-brand-600 hover:underline"
                      >
                        {inc.monitor?.name || 'Monitor'}
                      </Link>
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusBadge status={inc.status} />
                    </td>
                    <td className="px-4 py-3.5 text-slate-600">{formatDateTime(inc.startedAt)}</td>
                    <td className="px-4 py-3.5 font-mono text-xs text-slate-600">
                      {formatDuration(inc.startedAt, inc.resolvedAt)}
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
