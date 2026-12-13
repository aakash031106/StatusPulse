export function formatDateTime(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function formatRelativeTime(value) {
  if (!value) return 'Never';
  const diffSec = Math.floor((Date.now() - new Date(value).getTime()) / 1000);
  if (diffSec < 10) return 'Just now';
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  return `${diffDays}d ago`;
}

export function formatDuration(start, end) {
  if (!start) return '—';
  const endMs = end ? new Date(end).getTime() : Date.now();
  const startMs = new Date(start).getTime();
  const totalSec = Math.max(0, Math.floor((endMs - startMs) / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hrs > 0) return `${hrs}h ${mins}m`;
  if (mins > 0) return `${mins}m ${secs}s`;
  return `${secs}s`;
}

export function formatUptime(pct) {
  if (pct === null || pct === undefined) return 'No data';
  return `${Number(pct).toFixed(2)}%`;
}

export function formatLatency(ms) {
  if (ms === null || ms === undefined) return '—';
  return `${ms} ms`;
}

export function formatInterval(sec) {
  if (sec === 60) return '1 min';
  if (sec === 300) return '5 min';
  if (sec === 900) return '15 min';
  return `${sec}s`;
}

export function canRolePerform(role, permission) {
  const matrix = {
    owner: [
      'monitor:write',
      'monitor:control',
      'monitor:delete',
      'incident:write',
      'channel:read',
      'channel:write',
      'workspace:write',
      'member:manage',
    ],
    admin: [
      'monitor:write',
      'monitor:control',
      'monitor:delete',
      'incident:write',
      'channel:read',
      'channel:write',
      'workspace:write',
      'member:manage',
    ],
    member: ['monitor:write', 'monitor:control', 'incident:write', 'channel:read', 'channel:write'],
    viewer: [],
  };
  return Boolean(matrix[role]?.includes(permission));
}
