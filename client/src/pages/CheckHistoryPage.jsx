import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { monitorsApi } from '../api/endpoints.js';
import { ErrorAlert } from '../components/ui/ErrorAlert.jsx';
import { Pagination } from '../components/ui/Pagination.jsx';
import { PageLoader } from '../components/ui/Spinner.jsx';
import { StatusBadge } from '../components/ui/StatusBadge.jsx';
import { useApi } from '../hooks/useApi.js';
import { formatDateTime, formatLatency } from '../utils/formatters.js';

export function CheckHistoryPage() {
  const { id } = useParams();
  const [page, setPage] = useState(1);
  const [period, setPeriod] = useState('24h');
  const [okFilter, setOkFilter] = useState('all');

  const monitorRes = useApi(({ signal }) => monitorsApi.get(id, { signal }), [id]);
  const checksRes = useApi(
    ({ signal }) => monitorsApi.checks(id, { page, limit: 25, period, ok: okFilter }, { signal }),
    [id, page, period, okFilter]
  );

  const items = checksRes.data?.items || [];
  const pagination = checksRes.data?.pagination || { page: 1, totalPages: 1, total: 0 };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link
            to={`/monitors/${id}`}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to {monitorRes.data?.monitor?.name || 'Monitor'}
          </Link>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">Check History</h1>
        </div>

        <div className="flex items-center gap-2">
          <select
            aria-label="Time period"
            value={period}
            onChange={(e) => {
              setPeriod(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            <option value="24h">Last 24h</option>
            <option value="7d">Last 7d</option>
            <option value="30d">Last 30d</option>
            <option value="all">All stored (30d)</option>
          </select>

          <select
            aria-label="Outcome filter"
            value={okFilter}
            onChange={(e) => {
              setOkFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            <option value="all">All Outcomes</option>
            <option value="true">Passing Only</option>
            <option value="false">Failures Only</option>
          </select>
        </div>
      </div>

      <ErrorAlert message={checksRes.error} onRetry={checksRes.refetch} />

      {checksRes.loading && !checksRes.data ? (
        <PageLoader label="Loading check history..." />
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Timestamp (Local)</th>
                  <th className="px-4 py-3">Outcome</th>
                  <th className="px-4 py-3">HTTP Status</th>
                  <th className="px-4 py-3">Latency</th>
                  <th className="px-4 py-3">Error Classification</th>
                  <th className="px-4 py-3">Message</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                      No checks match the selected filters.
                    </td>
                  </tr>
                ) : (
                  items.map((c) => (
                    <tr key={c.id}>
                      <td className="px-4 py-3 text-slate-700">{formatDateTime(c.checkedAt)}</td>
                      <td className="px-4 py-3">
                        <StatusBadge status={c.ok ? 'operational' : 'down'} />
                      </td>
                      <td className="px-4 py-3 font-mono">{c.statusCode ?? '—'}</td>
                      <td className="px-4 py-3 font-mono">{formatLatency(c.latencyMs)}</td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-600">
                        {c.errorType || '—'}
                      </td>
                      <td className="px-4 py-3 text-slate-600 max-w-xs truncate">
                        {c.errorMessage || 'OK'}
                      </td>
                    </tr>
                  ))
                )}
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
