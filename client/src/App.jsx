import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { AppLayout } from './components/layout/AppLayout.jsx';
import { ProtectedRoute } from './components/ui/ProtectedRoute.jsx';
import { AuthProvider } from './context/AuthContext.jsx';
import { ToastProvider } from './context/ToastContext.jsx';
import { CheckHistoryPage } from './pages/CheckHistoryPage.jsx';
import { CreateMonitorPage } from './pages/CreateMonitorPage.jsx';
import { DashboardPage } from './pages/DashboardPage.jsx';
import { EditMonitorPage } from './pages/EditMonitorPage.jsx';
import { IncidentDetailsPage } from './pages/IncidentDetailsPage.jsx';
import { IncidentsListPage } from './pages/IncidentsListPage.jsx';
import { LoginPage } from './pages/LoginPage.jsx';
import { MonitorDetailsPage } from './pages/MonitorDetailsPage.jsx';
import { MonitorsListPage } from './pages/MonitorsListPage.jsx';
import { MemberManagementPage } from './pages/MemberManagementPage.jsx';
import { NotFoundPage } from './pages/NotFoundPage.jsx';
import { ProfileSettingsPage } from './pages/ProfileSettingsPage.jsx';
import { PublicStatusPage } from './pages/PublicStatusPage.jsx';
import { RegisterPage } from './pages/RegisterPage.jsx';
import { WebhookChannelsPage } from './pages/WebhookChannelsPage.jsx';
import { WorkspaceSettingsPage } from './pages/WorkspaceSettingsPage.jsx';

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/status/:slug" element={<PublicStatusPage />} />

      <Route
        path="/"
        element={
          <ProtectedRoute>
            <AppLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<DashboardPage />} />
        <Route path="monitors" element={<MonitorsListPage />} />
        <Route path="monitors/new" element={<CreateMonitorPage />} />
        <Route path="monitors/:id" element={<MonitorDetailsPage />} />
        <Route path="monitors/:id/edit" element={<EditMonitorPage />} />
        <Route path="monitors/:id/checks" element={<CheckHistoryPage />} />
        <Route path="incidents" element={<IncidentsListPage />} />
        <Route path="incidents/:id" element={<IncidentDetailsPage />} />
        <Route path="settings/workspace" element={<WorkspaceSettingsPage />} />
        <Route path="settings/members" element={<MemberManagementPage />} />
        <Route path="settings/channels" element={<WebhookChannelsPage />} />
        <Route path="settings/profile" element={<ProfileSettingsPage />} />
      </Route>

      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}
