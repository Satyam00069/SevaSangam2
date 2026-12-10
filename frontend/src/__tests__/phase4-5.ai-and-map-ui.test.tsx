import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MultilingualAssistantWidget } from '../components/MultilingualAssistantWidget';
import { AuthProvider } from '../contexts/AuthContext';
import { AppRouter } from '../routes/AppRouter';

function renderAt(route: string) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[route]}>
        <AuthProvider>
          <AppRouter />
        </AuthProvider>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe('Phase 4 & 5 Frontend Tests: Multilingual AI, Map & Admin Analytics', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('runs MultilingualAssistantWidget and displays fallback warning when AI is offline', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      if (String(url).endsWith('/ai/assist')) {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              outputText: 'Need urgent rescue',
              targetLanguage: 'Hindi (हिन्दी)',
              mode: 'TRANSLATE',
              modelVersion: 'manual-fallback',
              fallbackUsed: true,
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(JSON.stringify({ success: false }), { status: 404 });
    });

    const user = userEvent.setup();
    render(<MultilingualAssistantWidget />);

    await user.type(
      screen.getByPlaceholderText(/Enter text to translate/i),
      'Need urgent rescue'
    );
    await user.click(screen.getByRole('button', { name: /run assistant/i }));

    await waitFor(() => {
      expect(
        screen.getByText(/Gemini API unavailable — showing original text fallback/i)
      ).toBeInTheDocument();
    });
  });

  it('renders AdminDashboardPage with live database analytics metrics', async () => {
    localStorage.setItem('seva_sangam_access_token', 'admin-token-123');
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      const urlStr = String(url);
      if (urlStr.endsWith('/auth/me')) {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              user: {
                id: 'adm-1',
                fullName: 'State Admin',
                email: 'admin@sevasangam.org',
                countryCode: '+91',
                phoneNumber: '9888822222',
                phoneE164: '+919888822222',
                preferredLanguage: 'en',
                locationText: 'Assam',
                country: 'IN',
                role: 'ADMIN',
                isEmailVerified: true,
                isPhoneVerified: true,
                isActive: true,
                termsAcceptedAt: null,
                lastLoginAt: null,
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString(),
              },
              permissions: {
                id: 'perm-1',
                userId: 'adm-1',
                canManageDisasters: true,
                canVerifyNgos: true,
                canManageVolunteers: true,
                canMonitorRequests: true,
                canManageResources: true,
                canViewAnalytics: true,
                canPublishAnnouncements: true,
                authorisedRegions: ['Assam'],
                grantedBy: 'ma-1',
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString(),
              },
              redirectPath: '/admin/dashboard',
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }

      if (urlStr.endsWith('/admin/analytics')) {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              analytics: {
                activeDisasters: 2,
                totalRequests: 14,
                criticalRequests: 3,
                verifiedNgos: 4,
                activeVolunteers: 18,
                pendingVerifications: 1,
                resourceShortages: 0,
                responseStatistics: {
                  pendingCount: 5,
                  acceptedOrInProgressCount: 6,
                  resolvedOrCompletedCount: 3,
                  averageAcceptanceMinutes: null,
                },
                geographicDistribution: [{ region: 'Silchar, Assam', count: 8 }],
                recentActivity: [],
              },
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }

      if (urlStr.endsWith('/admin/disasters')) {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              disasters: [
                {
                  id: 'dis-1',
                  title: 'Assam Monsoon Floods',
                  disasterType: 'FLOOD',
                  description: null,
                  severity: 'CRITICAL',
                  country: 'IN',
                  stateRegion: 'Assam',
                  isActive: true,
                  startedAt: new Date().toISOString(),
                  epicenterLat: 26.14,
                  epicenterLng: 91.73,
                },
              ],
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }

      return new Response(JSON.stringify({ success: false }), { status: 404 });
    });

    renderAt('/admin/dashboard');

    await waitFor(() => {
      expect(screen.getByText('Operational Analytics & Disaster Command')).toBeInTheDocument();
      expect(screen.getByText('Assam Monsoon Floods')).toBeInTheDocument();
      expect(screen.getByText('Silchar, Assam')).toBeInTheDocument();
      expect(screen.getByText('14 / 3')).toBeInTheDocument();
    });
  });

  it('renders /map with privacy-protected public view and filters', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      if (String(url).includes('/map/public')) {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              scope: 'public',
              disasters: [],
              boundaries: [],
              reliefCentres: [],
              verifiedNgos: [],
              requestClusters: [
                {
                  id: 'c-1',
                  disasterType: 'FLOOD',
                  categories: ['FOOD'],
                  priority: 'HIGH',
                  status: 'PENDING',
                  approximateLat: 26.14,
                  approximateLng: 91.74,
                  areaLabel: 'Assam',
                },
              ],
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(JSON.stringify({ success: false }), { status: 404 });
    });

    renderAt('/map');

    await waitFor(() => {
      expect(screen.getByText('Live Disaster & Relief Coordination Map')).toBeInTheDocument();
      expect(screen.getByText('Privacy-Protected Public View')).toBeInTheDocument();
      expect(screen.getByText('1 mapped request location(s)')).toBeInTheDocument();
    });
  });
});
