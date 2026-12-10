import { Navigate, Route, Routes } from 'react-router-dom';
import { AdminDashboardPage } from '../pages/admin/AdminDashboardPage';
import { NgoVerificationsPage } from '../pages/admin/NgoVerificationsPage';
import { ReliefCentresPage } from '../pages/admin/ReliefCentresPage';
import { LoginPage } from '../pages/auth/LoginPage';
import { RegisterPage } from '../pages/auth/RegisterPage';
import { AdministratorsPage } from '../pages/master-admin/AdministratorsPage';
import { AuditLogsPage } from '../pages/master-admin/AuditLogsPage';
import { MasterAdminDashboardPage } from '../pages/master-admin/MasterAdminDashboardPage';
import { UsersDirectoryPage } from '../pages/master-admin/UsersDirectoryPage';
import { NgoDashboardPage } from '../pages/ngo/NgoDashboardPage';
import { NgoInventoryPage } from '../pages/ngo/NgoInventoryPage';
import { NgoRegisterPage } from '../pages/ngo/NgoRegisterPage';
import { NgoRequestsPage } from '../pages/ngo/NgoRequestsPage';
import { DisasterMapPage } from '../pages/public/DisasterMapPage';
import { HomePage } from '../pages/public/HomePage';
import { PrivacyPage } from '../pages/public/PrivacyPage';
import { TermsPage } from '../pages/public/TermsPage';
import { RequestHelpPage } from '../pages/user/RequestHelpPage';
import { TrackRequestPage } from '../pages/user/TrackRequestPage';
import { UserDashboardPage } from '../pages/user/UserDashboardPage';
import { VolunteerDashboardPage } from '../pages/volunteer/VolunteerDashboardPage';
import { VolunteerRegisterPage } from '../pages/volunteer/VolunteerRegisterPage';
import { ProtectedRoute } from './ProtectedRoute';

export function AppRouter() {
  return (
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/terms" element={<TermsPage />} />
      <Route path="/privacy" element={<PrivacyPage />} />

      {/* Public or Authenticated Emergency Request, Map & Tracking */}
      <Route path="/request-help" element={<RequestHelpPage />} />
      <Route path="/track" element={<TrackRequestPage />} />
      <Route path="/track/:id" element={<TrackRequestPage />} />
      <Route path="/map" element={<DisasterMapPage />} />

      {/* Master Admin Routes */}
      <Route
        path="/master-admin/dashboard"
        element={
          <ProtectedRoute allowedRoles={['MASTER_ADMIN']}>
            <MasterAdminDashboardPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/master-admin/administrators"
        element={
          <ProtectedRoute allowedRoles={['MASTER_ADMIN']}>
            <AdministratorsPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/master-admin/users"
        element={
          <ProtectedRoute allowedRoles={['MASTER_ADMIN']}>
            <UsersDirectoryPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/master-admin/audit-logs"
        element={
          <ProtectedRoute allowedRoles={['MASTER_ADMIN']}>
            <AuditLogsPage />
          </ProtectedRoute>
        }
      />

      {/* Platform Admin Routes */}
      <Route
        path="/admin/dashboard"
        element={
          <ProtectedRoute allowedRoles={['ADMIN', 'MASTER_ADMIN']}>
            <AdminDashboardPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/ngos"
        element={
          <ProtectedRoute allowedRoles={['ADMIN', 'MASTER_ADMIN']}>
            <NgoVerificationsPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/relief-centres"
        element={
          <ProtectedRoute allowedRoles={['ADMIN', 'MASTER_ADMIN']}>
            <ReliefCentresPage />
          </ProtectedRoute>
        }
      />

      {/* NGO Onboarding & Operational Routes */}
      <Route
        path="/ngo/register"
        element={
          <ProtectedRoute allowedRoles={['COMMON_USER', 'VOLUNTEER', 'NGO_ADMIN']}>
            <NgoRegisterPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/ngo/dashboard"
        element={
          <ProtectedRoute allowedRoles={['NGO_ADMIN']}>
            <NgoDashboardPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/ngo/requests"
        element={
          <ProtectedRoute allowedRoles={['NGO_ADMIN']}>
            <NgoRequestsPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/ngo/inventory"
        element={
          <ProtectedRoute allowedRoles={['NGO_ADMIN']}>
            <NgoInventoryPage />
          </ProtectedRoute>
        }
      />

      {/* Volunteer Routes */}
      <Route
        path="/volunteer/register"
        element={
          <ProtectedRoute allowedRoles={['COMMON_USER', 'VOLUNTEER']}>
            <VolunteerRegisterPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/volunteer/dashboard"
        element={
          <ProtectedRoute allowedRoles={['VOLUNTEER']}>
            <VolunteerDashboardPage />
          </ProtectedRoute>
        }
      />

      {/* Citizen / Victim Routes */}
      <Route
        path="/user/dashboard"
        element={
          <ProtectedRoute allowedRoles={['COMMON_USER']}>
            <UserDashboardPage />
          </ProtectedRoute>
        }
      />

      <Route path="*" element={<Navigate to="/login" replace />} />
    </Routes>
  );
}
