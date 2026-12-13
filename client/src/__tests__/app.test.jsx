import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../App.jsx';
import { AuthProvider } from '../context/AuthContext.jsx';
import { ToastProvider } from '../context/ToastContext.jsx';
import { authApi, incidentsApi, monitorsApi, overviewApi } from '../api/endpoints.js';

vi.mock('../api/endpoints.js', () => ({
  authApi: {
    me: vi.fn(),
    login: vi.fn(),
    register: vi.fn(),
    logout: vi.fn(),
    updateProfile: vi.fn(),
  },
  overviewApi: {
    get: vi.fn(),
    stats: vi.fn(),
  },
  monitorsApi: {
    list: vi.fn(),
    get: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    remove: vi.fn(),
    pause: vi.fn(),
    resume: vi.fn(),
    checkNow: vi.fn(),
    checks: vi.fn(),
    stats: vi.fn(),
  },
  incidentsApi: {
    list: vi.fn(),
    get: vi.fn(),
    acknowledge: vi.fn(),
    addNote: vi.fn(),
    resolve: vi.fn(),
  },
  workspaceApi: {
    get: vi.fn(),
    update: vi.fn(),
    listMembers: vi.fn(),
    addMember: vi.fn(),
    updateMemberRole: vi.fn(),
    removeMember: vi.fn(),
  },
  channelsApi: {
    list: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    remove: vi.fn(),
  },
  publicApi: {
    status: vi.fn(),
  },
}));

function renderAt(initialRoute = '/') {
  return render(
    <MemoryRouter initialEntries={[initialRoute]}>
      <ToastProvider>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </ToastProvider>
    </MemoryRouter>
  );
}

const demoUser = {
  id: 'u1',
  name: 'Olivia Owner',
  email: 'owner@demo.statuspulse.dev',
  role: 'owner',
  workspaceId: 'w1',
  workspace: { id: 'w1', name: 'Acme Cloud', slug: 'acme-cloud-1234' },
};

describe('StatusPulse Frontend Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('redirects unauthenticated users to login and logs in successfully', async () => {
    authApi.me.mockRejectedValueOnce(new Error('Unauthorized'));
    authApi.login.mockResolvedValueOnce({ user: demoUser });
    overviewApi.get.mockResolvedValue({
      counts: {
        totalMonitors: 3,
        operationalMonitors: 2,
        degradedMonitors: 0,
        downMonitors: 1,
        pausedMonitors: 0,
        openIncidents: 1,
      },
      metrics24h: { overallUptime: 99.5, averageLatencyMs: 84 },
      recentIncidents: [],
      recentActivity: [],
    });
    overviewApi.stats.mockResolvedValue({
      uptimeTrends: [],
      latencyTrends: [],
      statusDistribution: [],
    });

    const user = userEvent.setup();
    renderAt('/');

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /Sign in to StatusPulse/i })).toBeInTheDocument();
    });

    await user.type(screen.getByLabelText(/Email address/i), 'owner@demo.statuspulse.dev');
    await user.type(screen.getByLabelText(/Password/i), 'DemoPassword123!');
    await user.click(screen.getByRole('button', { name: /Sign in/i }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /Overview/i })).toBeInTheDocument();
    });
    expect(screen.getByText('99.50%')).toBeInTheDocument();
    expect(screen.getByText('84 ms')).toBeInTheDocument();
  });

  it('validates password length and submits registration form', async () => {
    authApi.me.mockRejectedValueOnce(new Error('Unauthorized'));
    authApi.register.mockResolvedValueOnce({ user: demoUser });
    overviewApi.get.mockResolvedValue({
      counts: { totalMonitors: 0 },
      metrics24h: {},
      recentIncidents: [],
      recentActivity: [],
    });
    overviewApi.stats.mockResolvedValue({
      uptimeTrends: [],
      latencyTrends: [],
      statusDistribution: [],
    });

    const user = userEvent.setup();
    renderAt('/register');

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /Create your StatusPulse workspace/i })).toBeInTheDocument();
    });

    await user.type(screen.getByLabelText(/Full name/i), 'Jane Doe');
    await user.type(screen.getByLabelText(/Workspace name/i), 'Jane Co');
    await user.type(screen.getByLabelText(/Work email/i), 'jane@example.com');
    await user.type(screen.getByLabelText(/^Password$/i), 'short');
    await user.click(screen.getByRole('button', { name: /Create workspace/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/at least 10 characters/i);

    await user.clear(screen.getByLabelText(/^Password$/i));
    await user.type(screen.getByLabelText(/^Password$/i), 'StrongPassword123!');
    await user.click(screen.getByRole('button', { name: /Create workspace/i }));

    await waitFor(() => {
      expect(authApi.register).toHaveBeenCalledTimes(1);
    });
  });

  it('displays API error state on dashboard failure', async () => {
    authApi.me.mockResolvedValueOnce({ user: demoUser });
    overviewApi.get.mockRejectedValueOnce(new Error('Database timeout'));
    overviewApi.stats.mockResolvedValueOnce({
      uptimeTrends: [],
      latencyTrends: [],
      statusDistribution: [],
    });

    renderAt('/');

    expect(await screen.findByRole('alert')).toHaveTextContent(/Database timeout/i);
  });

  it('submits Create Monitor form and navigates to created monitor', async () => {
    authApi.me.mockResolvedValueOnce({ user: demoUser });
    monitorsApi.create.mockResolvedValueOnce({
      monitor: { id: 'm1', name: 'Billing API', url: 'https://api.example.com/health' },
    });
    monitorsApi.get.mockResolvedValueOnce({
      monitor: {
        id: 'm1',
        name: 'Billing API',
        url: 'https://api.example.com/health',
        method: 'GET',
        status: 'active',
        lastStatus: 'unknown',
        intervalSec: 60,
        expectedStatus: { min: 200, max: 299 },
      },
    });
    monitorsApi.stats.mockResolvedValueOnce({
      windows: {},
      dailyUptime: [],
      latencyHistory: [],
      statusDistribution: [],
    });
    monitorsApi.checks.mockResolvedValueOnce({ items: [], pagination: {} });
    incidentsApi.list.mockResolvedValueOnce({ items: [], pagination: {} });

    const user = userEvent.setup();
    renderAt('/monitors/new');

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /Create Monitor/i })).toBeInTheDocument();
    });

    await user.type(screen.getByLabelText(/Monitor Name/i), 'Billing API');
    await user.type(screen.getByLabelText(/Target URL/i), 'https://api.example.com/health');
    await user.click(screen.getByRole('button', { name: /Create Monitor/i }));

    await waitFor(() => {
      expect(monitorsApi.create).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'Billing API',
          url: 'https://api.example.com/health',
          method: 'GET',
        })
      );
    });
  });

  it('handles incident acknowledge, note addition, and resolution actions', async () => {
    authApi.me.mockResolvedValueOnce({ user: demoUser });
    const openIncident = {
      id: 'inc1',
      monitorId: 'm1',
      monitor: { id: 'm1', name: 'Core API' },
      title: 'Core API is down',
      status: 'open',
      isActive: true,
      startedAt: '2026-12-13T09:00:00.000Z',
      cause: 'HTTP 500',
      timeline: [{ type: 'detected', message: 'Opened', at: '2026-12-13T09:00:00.000Z' }],
    };
    incidentsApi.get.mockResolvedValue({ incident: openIncident });
    incidentsApi.acknowledge.mockResolvedValueOnce({
      incident: { ...openIncident, status: 'acknowledged' },
    });
    incidentsApi.addNote.mockResolvedValueOnce({ incident: openIncident });
    incidentsApi.resolve.mockResolvedValueOnce({
      incident: { ...openIncident, status: 'resolved', isActive: false },
    });

    const user = userEvent.setup();
    renderAt('/incidents/inc1');

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /Core API is down/i })).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /Acknowledge/i }));
    await waitFor(() => {
      expect(incidentsApi.acknowledge).toHaveBeenCalledWith('inc1');
    });

    await user.type(screen.getByLabelText(/Add Investigation Note/i), 'Restarted worker');
    await user.click(screen.getByRole('button', { name: /Add Note/i }));
    await waitFor(() => {
      expect(incidentsApi.addNote).toHaveBeenCalledWith('inc1', 'Restarted worker');
    });

    await user.click(screen.getByRole('button', { name: /Resolve Incident/i }));
    await waitFor(() => {
      expect(incidentsApi.resolve).toHaveBeenCalledWith('inc1');
    });
  });
});
