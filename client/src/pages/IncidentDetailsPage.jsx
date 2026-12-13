import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, MessageSquarePlus, ShieldCheck } from 'lucide-react';
import { getApiErrorMessage } from '../api/client.js';
import { incidentsApi } from '../api/endpoints.js';
import { Card } from '../components/ui/Card.jsx';
import { ErrorAlert } from '../components/ui/ErrorAlert.jsx';
import { PageLoader } from '../components/ui/Spinner.jsx';
import { StatusBadge } from '../components/ui/StatusBadge.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useApi } from '../hooks/useApi.js';
import { canRolePerform, formatDateTime, formatDuration } from '../utils/formatters.js';

export function IncidentDetailsPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const { addToast } = useToast();
  const canWrite = canRolePerform(user?.role, 'incident:write');

  const [noteText, setNoteText] = useState('');
  const [busy, setBusy] = useState(false);

  const { data, loading, error, refetch } = useApi(
    ({ signal }) => incidentsApi.get(id, { signal }),
    [id]
  );

  if (loading && !data) {
    return <PageLoader label="Loading incident..." />;
  }

  if (error) {
    return <ErrorAlert message={error} onRetry={refetch} />;
  }

  const incident = data?.incident;
  if (!incident) return null;

  async function handleAcknowledge() {
    setBusy(true);
    try {
      await incidentsApi.acknowledge(id);
      addToast('Incident acknowledged', 'success');
      refetch();
    } catch (err) {
      addToast(getApiErrorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  }

  async function handleResolve() {
    setBusy(true);
    try {
      await incidentsApi.resolve(id);
      addToast('Incident marked as resolved', 'success');
      refetch();
    } catch (err) {
      addToast(getApiErrorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  }

  async function handleAddNote(e) {
    e.preventDefault();
    if (!noteText.trim()) return;
    setBusy(true);
    try {
      await incidentsApi.addNote(id, noteText.trim());
      setNoteText('');
      addToast('Note added to timeline', 'success');
      refetch();
    } catch (err) {
      addToast(getApiErrorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link
            to="/incidents"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
          >
            <ArrowLeft className="h-4 w-4" />
            All Incidents
          </Link>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">{incident.title}</h1>
            <StatusBadge status={incident.status} size="md" />
          </div>
          <p className="mt-1 text-sm text-slate-600">
            Affected Monitor:{' '}
            <Link
              to={`/monitors/${incident.monitorId}`}
              className="font-medium text-brand-600 hover:underline"
            >
              {incident.monitor?.name || incident.monitorId}
            </Link>
          </p>
        </div>

        {canWrite && incident.isActive && (
          <div className="flex items-center gap-2">
            {incident.status === 'open' && (
              <button
                type="button"
                disabled={busy}
                onClick={handleAcknowledge}
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2 text-sm font-medium text-amber-800 hover:bg-amber-100 disabled:opacity-50"
              >
                <ShieldCheck className="h-4 w-4" />
                Acknowledge
              </button>
            )}
            <button
              type="button"
              disabled={busy}
              onClick={handleResolve}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              <CheckCircle2 className="h-4 w-4" />
              Resolve Incident
            </button>
          </div>
        )}
      </div>

      {/* Metadata Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Started At</p>
          <p className="mt-1 text-sm font-semibold text-slate-900">
            {formatDateTime(incident.startedAt)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Acknowledged At</p>
          <p className="mt-1 text-sm font-semibold text-slate-900">
            {formatDateTime(incident.acknowledgedAt)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Resolved At</p>
          <p className="mt-1 text-sm font-semibold text-slate-900">
            {formatDateTime(incident.resolvedAt)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Duration</p>
          <p className="mt-1 text-sm font-semibold text-slate-900">
            {formatDuration(incident.startedAt, incident.resolvedAt)}
          </p>
        </div>
      </div>

      <Card title="Root Cause">
        <p className="text-sm text-slate-700 font-mono break-words">{incident.cause}</p>
      </Card>

      {/* Timeline */}
      <Card title="Incident Timeline" subtitle="Chronological audit log of detection, notes, and resolution">
        <ol className="relative border-l border-slate-200 ml-3 space-y-5 pl-6">
          {(incident.timeline || []).map((entry, idx) => (
            <li key={`${entry.type}-${idx}`} className="relative">
              <span className="absolute -left-[31px] top-1 flex h-3 w-3 rounded-full border-2 border-white bg-brand-600 ring-1 ring-slate-200" />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wide text-slate-700">
                  {entry.type}
                </span>
                <span className="text-xs text-slate-400">{formatDateTime(entry.at)}</span>
              </div>
              <p className="mt-1 text-sm text-slate-700">{entry.message}</p>
            </li>
          ))}
        </ol>

        {canWrite && (
          <form onSubmit={handleAddNote} className="mt-6 border-t border-slate-200 pt-4">
            <label htmlFor="incident-note" className="block text-sm font-medium text-slate-700">
              Add Investigation Note
            </label>
            <div className="mt-2 flex gap-2">
              <input
                id="incident-note"
                type="text"
                maxLength={1000}
                value={noteText}
                onChange={(e) => setNoteText(e.target.value)}
                placeholder="Share status update or root cause finding..."
                className="flex-1 rounded-lg border border-slate-300 px-3.5 py-2 text-sm focus:border-brand-500 focus:outline-none"
              />
              <button
                type="submit"
                disabled={busy || !noteText.trim()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-50"
              >
                <MessageSquarePlus className="h-4 w-4" />
                Add Note
              </button>
            </div>
          </form>
        )}
      </Card>
    </div>
  );
}
