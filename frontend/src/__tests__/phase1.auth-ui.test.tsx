import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../contexts/AuthContext';
import { AppRouter } from '../routes/AppRouter';

function renderApp(initialRoute: string) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialRoute]}>
        <AuthProvider>
          <AppRouter />
        </AuthProvider>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe('Phase 1 Frontend Email OTP Authentication & Role Routing Tests', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders unified /login without any role selector and completes Email OTP login flow', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      const urlStr = String(url);
      if (urlStr.endsWith('/auth/send-otp')) {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              email: 'master@sevasangam.org',
              expiresInSeconds: 300,
              resendAvailableInSeconds: 60,
              mode: 'smtp',
              previewUrl: 'https://ethereal.email/message/test-preview',
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }

      if (urlStr.endsWith('/auth/verify-otp')) {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              accessToken: 'mock-token-12345',
              redirectPath: '/master-admin/dashboard',
              user: {
                id: 'ma-1',
                fullName: 'Root Master Admin',
                email: 'master@sevasangam.org',
                countryCode: '+91',
                phoneNumber: null,
                phoneE164: null,
                preferredLanguage: 'en',
                locationText: 'New Delhi',
                country: 'IN',
                role: 'MASTER_ADMIN',
                isEmailVerified: true,
                isPhoneVerified: false,
                isActive: true,
                termsAcceptedAt: null,
                lastLoginAt: null,
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString(),
              },
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }

      if (urlStr.endsWith('/auth/me')) {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              user: {
                id: 'ma-1',
                fullName: 'Root Master Admin',
                email: 'master@sevasangam.org',
                countryCode: '+91',
                phoneNumber: null,
                phoneE164: null,
                preferredLanguage: 'en',
                locationText: 'New Delhi',
                country: 'IN',
                role: 'MASTER_ADMIN',
                isEmailVerified: true,
                isPhoneVerified: false,
                isActive: true,
                termsAcceptedAt: null,
                lastLoginAt: null,
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString(),
              },
              permissions: null,
              redirectPath: '/master-admin/dashboard',
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }

      if (urlStr.includes('/master-admin/overview')) {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              stats: {
                totalUsers: 5,
                verifiedUsers: 5,
                activeAdmins: 1,
                ngoAdmins: 0,
                volunteers: 0,
                pendingNgos: 0,
                verifiedNgos: 0,
                activeDisasters: 0,
                totalAuditEvents: 2,
              },
              systemHealth: {
                apiStatus: 'HEALTHY',
                timestamp: new Date().toISOString(),
                uptimeSeconds: 120,
              },
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }

      if (urlStr.includes('/master-admin/audit-logs')) {
        return new Response(
          JSON.stringify({ success: true, data: { logs: [] } }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }

      return new Response(JSON.stringify({ success: false }), { status: 404 });
    });

    const user = userEvent.setup();
    renderApp('/login');

    expect(screen.getByText('Sign in to Seva Sangam')).toBeInTheDocument();
    expect(screen.getAllByText('Terms of Service').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Privacy Policy').length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByLabelText(/role/i)).not.toBeInTheDocument();

    await user.type(screen.getByLabelText(/email address/i), 'master@sevasangam.org');
    await user.click(screen.getByRole('button', { name: /send otp/i }));

    await waitFor(() => {
      expect(screen.getByLabelText(/6-digit verification code/i)).toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: /change email/i })).toBeInTheDocument();
    expect(screen.getByText(/resend otp in 60s/i)).toBeInTheDocument();

    await user.type(screen.getByLabelText(/6-digit verification code/i), '112233');
    await user.click(screen.getByRole('button', { name: /verify & sign in/i }));

    await waitFor(() => {
      expect(screen.getByText('Master Admin Command Center')).toBeInTheDocument();
    });
    expect(fetchMock).toHaveBeenCalled();
  });

  it('blocks unauthenticated access to /master-admin/dashboard and redirects to /login', async () => {
    renderApp('/master-admin/dashboard');

    await waitFor(() => {
      expect(screen.getByText('Sign in to Seva Sangam')).toBeInTheDocument();
    });
  });

  it('renders /register without any role selection input', () => {
    renderApp('/register');

    expect(screen.getByText('Create your Seva Sangam account')).toBeInTheDocument();
    expect(screen.queryByLabelText(/role/i)).not.toBeInTheDocument();
  });

  it('redirects a COMMON_USER away from /master-admin/dashboard to /user/dashboard', async () => {
    localStorage.setItem('seva_sangam_access_token', 'common-user-token-123');
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      if (String(url).endsWith('/auth/me')) {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              user: {
                id: 'u-1',
                fullName: 'Asha Devi',
                email: 'asha@example.org',
                countryCode: '+91',
                phoneNumber: null,
                phoneE164: null,
                preferredLanguage: 'hi',
                locationText: 'Patna',
                country: 'IN',
                role: 'COMMON_USER',
                isEmailVerified: true,
                isPhoneVerified: false,
                isActive: true,
                termsAcceptedAt: null,
                lastLoginAt: null,
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString(),
              },
              permissions: null,
              redirectPath: '/user/dashboard',
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(JSON.stringify({ success: false }), { status: 403 });
    });

    renderApp('/master-admin/dashboard');

    await waitFor(() => {
      expect(screen.getByText('Welcome, Asha Devi')).toBeInTheDocument();
    });
  });
});
