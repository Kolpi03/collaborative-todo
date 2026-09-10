import { Navigate, Route, Routes } from 'react-router-dom';
import { AppLayout } from './components/layout/AppLayout';
import { ProtectedRoute, PublicOnlyRoute } from './components/layout/ProtectedRoute';
import LoginPage from './pages/Login';
import RegisterPage from './pages/Register';
import DashboardPage from './pages/Dashboard';
import OrganizationsPage from './pages/Organizations';
import OrganizationOverviewPage from './pages/OrganizationOverview';
import TasksPage from './pages/Tasks';
import TeamsPage from './pages/Teams';
import MembersPage from './pages/Members';
import TaskDetailPage from './pages/TaskDetail';
import ProfilePage from './pages/Profile';
import SettingsPage from './pages/Settings';
import NotificationsPage from './pages/Notifications';
import NotFoundPage from './pages/NotFound';

export default function App() {
  return (
    <Routes>
      <Route element={<PublicOnlyRoute />}>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
      </Route>

      <Route element={<ProtectedRoute />}>
        <Route element={<AppLayout />}>
          <Route path="/" element={<Navigate to="/dashboard" replace />} />
          <Route path="/dashboard" element={<DashboardPage />} />

          <Route path="/organizations" element={<OrganizationsPage />} />
          <Route path="/organizations/:organizationId" element={<OrganizationOverviewPage />} />
          <Route path="/organizations/:organizationId/tasks" element={<TasksPage />} />
          <Route path="/organizations/:organizationId/teams" element={<TeamsPage />} />
          <Route path="/organizations/:organizationId/members" element={<MembersPage />} />

          <Route path="/tasks/:taskId" element={<TaskDetailPage />} />
          <Route path="/profile" element={<ProfilePage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/notifications" element={<NotificationsPage />} />
        </Route>
      </Route>

      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
