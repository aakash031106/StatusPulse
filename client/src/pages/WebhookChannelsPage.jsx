import { useState } from 'react';
import { Copy, KeyRound, Plus, Trash2 } from 'lucide-react';
import { getApiErrorMessage } from '../api/client.js';
import { channelsApi } from '../api/endpoints.js';
import { Card } from '../components/ui/Card.jsx';
import { ConfirmDialog } from '../components/ui/ConfirmDialog.jsx';
import { EmptyState } from '../components/ui/EmptyState.jsx';
import { ErrorAlert } from '../components/ui/ErrorAlert.jsx';
import { PageLoader } from '../components/ui/Spinner.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useApi } from '../hooks/useApi.js';
import { canRolePerform, formatDateTime } from '../utils/formatters.js';

export function WebhookChannelsPage() {
  const { user } = useAuth();
  const { addToast } = useToast();
  const canRead = canRolePerform(user?.role, 'channel:read');
  const canWrite = canRolePerform(user?.role, 'channel:write');

  const { data, loading, error, refetch } = useApi(
    ({ signal }) => channelsApi.list({ signal }),
    [],
    { enabled: canRead }
  );

  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [events, setEvents] = useState(['incident.opened', 'incident.resolved']);
  const [submitting, setSubmitting] = useState(false);
  const [createdSecret, setCreatedSecret] = useState(null);
  const [channelToDelete, setChannelToDelete] = useState(null);

  if (!canRead) {
    return (
      <div className="max-w-4xl mx-auto space-y-4">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Webhook Channels</h1>
        <Card>
          <p className="text-sm text-slate-600">
            Your workspace role (<strong>{user?.role}</strong>) does not have permission to view or
            manage webhook notification channels.
          </p>
        </Card>
      </div>
    );
  }

  if (loading && !data) {
    return <PageLoader label="Loading webhook channels..." />;
  }

  const channels = data?.channels || [];

  function toggleEvent(ev) {
    setEvents((prev) => (prev.includes(ev) ? prev.filter((x) => x !== ev) : [...prev, ev]));
  }

  async function handleCreate(e) {
    e.preventDefault();
    if (events.length === 0) {
      addToast('Select at least one webhook event', 'error');
      return;
    }
    setSubmitting(true);
    try {
      const res = await channelsApi.create({
        name: name.trim(),
        url: url.trim(),
        events,
        enabled: true,
      });
      setCreatedSecret({ name: res.channel.name, secret: res.channel.secret });
      setName('');
      setUrl('');
      addToast('Webhook channel created', 'success');
      refetch();
    } catch (err) {
      addToast(getApiErrorMessage(err), 'error');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleToggleEnabled(ch) {
    try {
      await channelsApi.update(ch.id, { enabled: !ch.enabled });
      addToast(ch.enabled ? 'Channel disabled' : 'Channel enabled', 'info');
      refetch();
    } catch (err) {
      addToast(getApiErrorMessage(err), 'error');
    }
  }

  async function handleDelete() {
    if (!channelToDelete) return;
    try {
      await channelsApi.remove(channelToDelete.id);
      addToast('Webhook channel deleted', 'success');
      setChannelToDelete(null);
      refetch();
    } catch (err) {
      addToast(getApiErrorMessage(err), 'error');
    }
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Webhook Channels</h1>
        <p className="text-sm text-slate-500">
          Receive HMAC-SHA256 signed incident notifications (max 5 channels per workspace)
        </p>
      </div>

      <ErrorAlert message={error} onRetry={refetch} />

      {createdSecret && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 space-y-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-amber-900 font-semibold text-sm">
              <KeyRound className="h-4 w-4" />
              Save your signing secret for &ldquo;{createdSecret.name}&rdquo;
            </div>
            <button
              type="button"
              onClick={() => setCreatedSecret(null)}
              className="text-xs font-medium text-amber-800 hover:underline"
            >
              Dismiss
            </button>
          </div>
          <p className="text-xs text-amber-800">
            This secret will only be shown once. Verify incoming webhooks using{' '}
            <code>X-StatusPulse-Signature</code> (HMAC-SHA256 of the raw JSON body).
          </p>
          <div className="flex items-center gap-2">
            <code className="flex-1 rounded bg-white px-3 py-2 text-xs font-mono border border-amber-200 break-all">
              {createdSecret.secret}
            </code>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(createdSecret.secret);
                addToast('Secret copied to clipboard', 'success');
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-white px-3 py-2 text-xs font-medium text-amber-900 hover:bg-amber-100"
            >
              <Copy className="h-3.5 w-3.5" />
              Copy
            </button>
          </div>
        </div>
      )}

      {canWrite && (
        <Card title="Add Webhook Channel">
          <form onSubmit={handleCreate} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="ch-name" className="block text-sm font-medium text-slate-700">
                  Channel Name
                </label>
                <input
                  id="ch-name"
                  type="text"
                  required
                  placeholder="e.g. Ops Pager Webhook"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="ch-url" className="block text-sm font-medium text-slate-700">
                  Destination URL
                </label>
                <input
                  id="ch-url"
                  type="url"
                  required
                  placeholder="https://hooks.example.com/statuspulse"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm font-mono"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-4 text-sm text-slate-700">
                <label className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={events.includes('incident.opened')}
                    onChange={() => toggleEvent('incident.opened')}
                  />
                  <code>incident.opened</code>
                </label>
                <label className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={events.includes('incident.resolved')}
                    onChange={() => toggleEvent('incident.resolved')}
                  />
                  <code>incident.resolved</code>
                </label>
              </div>

              <button
                type="submit"
                disabled={submitting || channels.length >= 5}
                className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-50"
              >
                <Plus className="h-4 w-4" />
                {submitting ? 'Creating...' : 'Create Webhook'}
              </button>
            </div>
          </form>
        </Card>
      )}

      {channels.length === 0 ? (
        <EmptyState
          title="No webhook channels configured"
          description="Add a webhook endpoint to receive signed notifications when incidents open or resolve."
        />
      ) : (
        <Card title={`Configured Channels (${channels.length}/5)`}>
          <ul className="divide-y divide-slate-100">
            {channels.map((ch) => (
              <li key={ch.id} className="py-4 flex flex-wrap items-center justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-slate-900">{ch.name}</span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                        ch.enabled
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      {ch.enabled ? 'Enabled' : 'Disabled'}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate max-w-md font-mono text-xs text-slate-500">
                    {ch.url}
                  </p>
                  <p className="mt-1 text-xs text-slate-400">
                    Events: {ch.events.join(', ')} &middot; Last delivery:{' '}
                    {ch.lastDeliveryStatus || 'Never'} ({formatDateTime(ch.lastDeliveryAt)})
                  </p>
                </div>

                {canWrite && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleToggleEnabled(ch)}
                      className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      {ch.enabled ? 'Disable' : 'Enable'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setChannelToDelete(ch)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      aria-label={`Delete ${ch.name}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}

      <ConfirmDialog
        open={Boolean(channelToDelete)}
        title="Delete webhook channel"
        message={`Delete "${channelToDelete?.name}"? Outbound notifications to this URL will stop immediately.`}
        confirmLabel="Delete Channel"
        onConfirm={handleDelete}
        onCancel={() => setChannelToDelete(null)}
      />
    </div>
  );
}
