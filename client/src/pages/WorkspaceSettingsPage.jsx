import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ExternalLink } from 'lucide-react';
import { getApiErrorMessage } from '../api/client.js';
import { workspaceApi } from '../api/endpoints.js';
import { Card } from '../components/ui/Card.jsx';
import { ErrorAlert } from '../components/ui/ErrorAlert.jsx';
import { PageLoader } from '../components/ui/Spinner.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useApi } from '../hooks/useApi.js';
import { canRolePerform } from '../utils/formatters.js';

function WorkspaceSettingsForm({ workspace, canEdit, onSaved }) {
  const { refreshUser } = useAuth();
  const { addToast } = useToast();

  const [name, setName] = useState(workspace.name || '');
  const [enabled, setEnabled] = useState(Boolean(workspace.statusPage?.enabled));
  const [title, setTitle] = useState(workspace.statusPage?.title || '');
  const [description, setDescription] = useState(workspace.statusPage?.description || '');
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setSaving(true);
    try {
      await workspaceApi.update({
        name: name.trim(),
        statusPage: {
          enabled,
          title: title.trim(),
          description: description.trim(),
        },
      });
      await refreshUser();
      onSaved();
      addToast('Workspace settings saved', 'success');
    } catch (err) {
      addToast(getApiErrorMessage(err), 'error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div>
        <label htmlFor="ws-name" className="block text-sm font-medium text-slate-700">
          Workspace Name
        </label>
        <input
          id="ws-name"
          type="text"
          required
          disabled={!canEdit}
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm disabled:bg-slate-100"
        />
      </div>

      <div>
        <label className="block text-sm font-medium text-slate-700">Public Slug</label>
        <input
          type="text"
          readOnly
          value={workspace.slug || ''}
          className="mt-1.5 w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm font-mono text-slate-600"
        />
      </div>

      <div className="flex items-center justify-between border-t border-slate-200 pt-4">
        <div>
          <p className="text-sm font-medium text-slate-900">Enable Public Status Page</p>
          <p className="text-xs text-slate-500">
            Allow unauthenticated visitors to view public monitors at /status/{workspace.slug}
          </p>
        </div>
        <input
          type="checkbox"
          disabled={!canEdit}
          checked={enabled}
          onChange={(e) => setEnabled(e.target.checked)}
          className="h-4 w-4 rounded border-slate-300 text-brand-600"
          aria-label="Enable Public Status Page"
        />
      </div>

      <div>
        <label htmlFor="sp-title" className="block text-sm font-medium text-slate-700">
          Status Page Title
        </label>
        <input
          id="sp-title"
          type="text"
          disabled={!canEdit}
          maxLength={120}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm disabled:bg-slate-100"
        />
      </div>

      <div>
        <label htmlFor="sp-desc" className="block text-sm font-medium text-slate-700">
          Status Page Description
        </label>
        <textarea
          id="sp-desc"
          rows={3}
          disabled={!canEdit}
          maxLength={500}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm disabled:bg-slate-100"
        />
      </div>

      {canEdit && (
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-50"
          >
            {saving ? 'Saving...' : 'Save Settings'}
          </button>
        </div>
      )}
    </form>
  );
}

export function WorkspaceSettingsPage() {
  const { user } = useAuth();
  const canEdit = canRolePerform(user?.role, 'workspace:write');

  const { data, loading, error, refetch } = useApi(
    ({ signal }) => workspaceApi.get({ signal }),
    []
  );

  if (loading && !data) {
    return <PageLoader label="Loading workspace settings..." />;
  }

  if (error) {
    return <ErrorAlert message={error} onRetry={refetch} />;
  }

  const ws = data?.workspace;

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Workspace Settings</h1>
        <p className="text-sm text-slate-500">
          Manage your workspace profile and public status page configuration
        </p>
      </div>

      <Card
        title="General & Public Status Page"
        action={
          ws?.slug && (
            <Link
              to={`/status/${ws.slug}`}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-brand-600 hover:underline"
            >
              View Status Page
              <ExternalLink className="h-3.5 w-3.5" />
            </Link>
          )
        }
      >
        {ws && (
          <WorkspaceSettingsForm
            key={ws.id}
            workspace={ws}
            canEdit={canEdit}
            onSaved={refetch}
          />
        )}
      </Card>
    </div>
  );
}
