import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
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

describe('Phase 2 & 3 Frontend Tests: Emergency Request, Tracking & NGO Coordination', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('submits an anonymous emergency request on /request-help and displays a one-time tracking token', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      if (String(url).endsWith('/requests')) {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              request: {
                id: 'req-1',
                referenceCode: 'SS-20261210-AA11BB',
                requesterId: null,
                isAnonymous: true,
                disasterId: null,
                disasterType: 'FLOOD',
                categories: ['FOOD', 'DRINKING_WATER'],
                description: 'Need water and dry rations urgently near river bank.',
                affectedPeopleCount: 3,
                latitude: null,
                longitude: null,
                manualLocation: 'Guwahati Ward 2',
                landmark: null,
                contactMethod: 'IN_APP',
                contactPhoneMasked: null,
                specialRequirements: null,
                status: 'PENDING',
                priority: 'UNKNOWN',
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString(),
              },
              trackingToken: 'secret-one-time-token-xyz',
              attachments: [],
            },
          }),
          { status: 201, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(JSON.stringify({ success: false }), { status: 404 });
    });

    const user = userEvent.setup();
    renderAt('/request-help');

    await user.type(
      screen.getByPlaceholderText(/Describe the situation/i),
      'Need water and dry rations urgently near river bank.'
    );
    await user.type(
      screen.getByPlaceholderText(/Ward 4, Silchar/i),
      'Guwahati Ward 2'
    );
    await user.click(
      screen.getByRole('button', { name: /submit emergency assistance request/i })
    );

    await waitFor(() => {
      expect(screen.getByText('SS-20261210-AA11BB')).toBeInTheDocument();
      expect(screen.getByText('secret-one-time-token-xyz')).toBeInTheDocument();
    });
  });

  it('tracks an anonymous request on /track via POST credential and displays status timeline', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      if (String(url).includes('/requests/track/SS-20261210-AA11BB')) {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              request: {
                id: 'req-1',
                referenceCode: 'SS-20261210-AA11BB',
                requesterId: null,
                isAnonymous: true,
                disasterId: null,
                disasterType: 'FLOOD',
                categories: ['FOOD'],
                description: 'Need food packets',
                affectedPeopleCount: 2,
                latitude: null,
                longitude: null,
                manualLocation: 'Guwahati Ward 2',
                landmark: null,
                contactMethod: 'IN_APP',
                contactPhoneMasked: null,
                specialRequirements: null,
                status: 'ACCEPTED',
                priority: 'HIGH',
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString(),
              },
              timeline: [
                {
                  id: 'h-1',
                  requestId: 'req-1',
                  previousStatus: null,
                  newStatus: 'PENDING',
                  changedBy: null,
                  note: 'Assistance request submitted',
                  createdAt: new Date().toISOString(),
                },
                {
                  id: 'h-2',
                  requestId: 'req-1',
                  previousStatus: 'PENDING',
                  newStatus: 'ACCEPTED',
                  changedBy: 'ngo-u1',
                  note: 'Accepted by Seva Aid',
                  createdAt: new Date().toISOString(),
                },
              ],
              assignment: {
                id: 'asg-1',
                requestId: 'req-1',
                ngoId: 'ngo-1',
                ngoName: 'Seva Aid',
                assignedBy: 'ngo-u1',
                isActive: true,
                acceptedAt: new Date().toISOString(),
                completedAt: null,
                notes: null,
              },
              attachments: [],
              messages: [],
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(JSON.stringify({ success: false }), { status: 404 });
    });

    const user = userEvent.setup();
    renderAt('/track');

    await user.type(screen.getByPlaceholderText('SS-20261210-A1B2C3'), 'SS-20261210-AA11BB');
    await user.type(
      screen.getByPlaceholderText(/Paste your secure tracking token/i),
      'secret-one-time-token-xyz'
    );
    await user.click(screen.getByRole('button', { name: /track request/i }));

    await waitFor(() => {
      expect(screen.getByText(/Assigned Relief Partner: Seva Aid/i)).toBeInTheDocument();
      expect(screen.getByText('Accepted by Seva Aid')).toBeInTheDocument();
    });
  });

  it('displays NGO operational requests and marks requests already claimed by another NGO', async () => {
    localStorage.setItem('seva_sangam_access_token', 'ngo-admin-token');

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      const urlStr = String(url);
      if (urlStr.endsWith('/auth/me')) {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              user: {
                id: 'ngo-u1',
                fullName: 'NGO Coordinator',
                email: 'ngo@sevaaid.org',
                countryCode: '+91',
                phoneNumber: '9888811111',
                phoneE164: '+919888811111',
                preferredLanguage: 'en',
                locationText: 'Puri',
                country: 'IN',
                role: 'NGO_ADMIN',
                isEmailVerified: true,
                isPhoneVerified: true,
                isActive: true,
                termsAcceptedAt: null,
                lastLoginAt: null,
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString(),
              },
              permissions: null,
              redirectPath: '/ngo/dashboard',
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }

      if (urlStr.includes('/ngos/requests')) {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              ngo: {
                id: 'ngo-1',
                organisationName: 'Seva Aid',
                verificationStatus: 'VERIFIED',
              },
              requests: [
                {
                  request: {
                    id: 'req-claimed',
                    referenceCode: 'SS-20261210-CLM001',
                    requesterId: 'v-1',
                    isAnonymous: false,
                    disasterId: null,
                    disasterType: 'CYCLONE',
                    categories: ['SHELTER'],
                    description: 'Need shelter support',
                    affectedPeopleCount: 5,
                    latitude: null,
                    longitude: null,
                    manualLocation: 'Puri Coast',
                    landmark: null,
                    contactMethod: 'IN_APP',
                    contactPhoneMasked: null,
                    specialRequirements: null,
                    status: 'ACCEPTED',
                    priority: 'HIGH',
                    createdAt: new Date().toISOString(),
                    updatedAt: new Date().toISOString(),
                  },
                  assignment: {
                    id: 'asg-2',
                    requestId: 'req-claimed',
                    ngoId: 'ngo-other',
                    ngoName: 'Coastal Care Trust',
                    assignedBy: 'other-user',
                    isActive: true,
                    acceptedAt: new Date().toISOString(),
                    completedAt: null,
                    notes: null,
                  },
                  claimedByMyNgo: false,
                  claimedByOtherNgo: true,
                },
              ],
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }

      return new Response(JSON.stringify({ success: false }), { status: 404 });
    });

    renderAt('/ngo/requests');

    await waitFor(() => {
      expect(screen.getByText('Request Coordination Queue')).toBeInTheDocument();
      expect(
        screen.getByText(/Already claimed by Coastal Care Trust/i)
      ).toBeInTheDocument();
    });
  });
});
