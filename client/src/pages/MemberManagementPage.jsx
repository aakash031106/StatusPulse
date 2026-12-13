import { useState } from 'react';
import { Trash2, UserPlus } from 'lucide-react';
import { getApiErrorMessage } from '../api/client.js';
import { workspaceApi } from '../api/endpoints.js';
import { Card } from '../components/ui/Card.jsx';
import { ConfirmDialog } from '../components/ui/ConfirmDialog.jsx';
import { ErrorAlert } from '../components/ui/ErrorAlert.jsx';
import { PageLoader } from '../components/ui/Spinner.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useApi } from '../hooks/useApi.js';
import { canRolePerform, formatDateTime } from '../utils/formatters.js';

export function MemberManagementPage() {
  const { user } = useAuth();
  const { addToast } = useToast();
  const canManage = canRolePerform(user?.role, 'member:manage');

  const { data, loading, error, refetch } = useApi(
    ({ signal }) => workspaceApi.listMembers({ signal }),
    []
  );

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState('member');
  const [submitting, setSubmitting] = useState(false);
  const [memberToDelete, setMemberToDelete] = useState(null);

  if (loading && !data) {
    return <PageLoader label="Loading workspace members..." />;
  }

  const members = data?.members || [];

  async function handleAddMember(e) {
    e.preventDefault();
    setSubmitting(true);
    try {
      await workspaceApi.addMember({
        name: name.trim(),
        email: email.trim(),
        password,
        role,
      });
      setName('');
      setEmail('');
      setPassword('');
      addToast('Member added to workspace', 'success');
      refetch();
    } catch (err) {
      addToast(getApiErrorMessage(err), 'error');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRoleChange(memberId, nextRole) {
    try {
      await workspaceApi.updateMemberRole(memberId, nextRole);
      addToast('Member role updated', 'success');
      refetch();
    } catch (err) {
      addToast(getApiErrorMessage(err), 'error');
    }
  }

  async function handleRemove() {
    if (!memberToDelete) return;
    try {
      await workspaceApi.removeMember(memberToDelete.id);
      addToast('Member removed', 'success');
      setMemberToDelete(null);
      refetch();
    } catch (err) {
      addToast(getApiErrorMessage(err), 'error');
    }
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Member Management</h1>
        <p className="text-sm text-slate-500">
          Control team access and role-based permissions inside this workspace
        </p>
      </div>

      <ErrorAlert message={error} onRetry={refetch} />

      {canManage && (
        <Card title="Add Workspace Member">
          <form onSubmit={handleAddMember} className="grid grid-cols-1 gap-4 sm:grid-cols-4">
            <input
              type="text"
              required
              placeholder="Full Name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              type="email"
              required
              placeholder="Email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              type="password"
              required
              minLength={10}
              placeholder="Password (min 10 chars)"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <div className="flex gap-2">
              <select
                aria-label="New member role"
                value={role}
                onChange={(e) => setRole(e.target.value)}
                className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {user?.role === 'owner' && <option value="admin">Admin</option>}
                <option value="member">Member</option>
                <option value="viewer">Viewer</option>
              </select>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-1 rounded-lg bg-brand-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-50"
              >
                <UserPlus className="h-4 w-4" />
                Add
              </button>
            </div>
          </form>
        </Card>
      )}

      <Card title={`Team Members (${members.length})`}>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 text-xs font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="pb-3">Member</th>
                <th className="pb-3">Role</th>
                <th className="pb-3">Joined</th>
                {canManage && <th className="pb-3 text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {members.map((m) => {
                const isSelf = m.id === user?.id;
                const isOwner = m.role === 'owner';
                const canEditTarget =
                  canManage &&
                  !isSelf &&
                  !isOwner &&
                  (user?.role === 'owner' || (user?.role === 'admin' && m.role !== 'admin'));

                return (
                  <tr key={m.id}>
                    <td className="py-3">
                      <p className="font-medium text-slate-900">
                        {m.name} {isSelf && <span className="text-xs text-slate-400">(You)</span>}
                      </p>
                      <p className="text-xs text-slate-500">{m.email}</p>
                    </td>
                    <td className="py-3">
                      {canEditTarget ? (
                        <select
                          aria-label={`Role for ${m.name}`}
                          value={m.role}
                          onChange={(e) => handleRoleChange(m.id, e.target.value)}
                          className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium capitalize"
                        >
                          {user?.role === 'owner' && <option value="admin">admin</option>}
                          <option value="member">member</option>
                          <option value="viewer">viewer</option>
                        </select>
                      ) : (
                        <span className="inline-flex rounded bg-slate-100 px-2.5 py-0.5 text-xs font-medium capitalize text-slate-700">
                          {m.role}
                        </span>
                      )}
                    </td>
                    <td className="py-3 text-xs text-slate-500">{formatDateTime(m.createdAt)}</td>
                    {canManage && (
                      <td className="py-3 text-right">
                        {canEditTarget && (
                          <button
                            type="button"
                            onClick={() => setMemberToDelete(m)}
                            className="inline-flex items-center gap-1 rounded-md p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                            aria-label={`Remove ${m.name}`}
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      <ConfirmDialog
        open={Boolean(memberToDelete)}
        title="Remove workspace member"
        message={`Remove ${memberToDelete?.name} (${memberToDelete?.email}) from this workspace?`}
        confirmLabel="Remove Member"
        onConfirm={handleRemove}
        onCancel={() => setMemberToDelete(null)}
      />
    </div>
  );
}
