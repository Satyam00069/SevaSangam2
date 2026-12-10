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

describe('Phase 6-8 Frontend Tests: Offline Drafts, Volunteer Dashboard & NGO Inventory', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    Object.defineProperty(navigator, 'onLine', {
      configurable: true,
      value: true,
    });
  });

  it('saves offline emergency request draft when offline and warns NOT YET RECEIVED', async () => {
    Object.defineProperty(navigator, 'onLine', {
      configurable: true,
      value: false,
    });

    const user = userEvent.setup();
    renderAt('/request-help');

    await user.type(
      screen.getByPlaceholderText(/Describe the situation/i),
      'Offline emergency request needing water and rescue.'
    );
    await user.type(
      screen.getByPlaceholderText(/Ward 4, Silchar/i),
      'Jorhat Ward 2'
    );
    await user.click(
      screen.getByRole('button', { name: /submit emergency assistance request/i })
    );

    await waitFor(() => {
      expect(screen.getByText(/Saved Offline Draft \(NOT YET RECEIVED\)/i)).toBeInTheDocument();
      expect(screen.getByText(/OFFLINE_DRAFT_PENDING_SYNC/i)).toBeInTheDocument();
    });
  });

  it('renders VolunteerDashboardPage with assigned tasks and availability toggle', async () => {
    localStorage.setItem('seva_sangam_access_token', 'vol-token-123');
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      const urlStr = String(url);
      if (urlStr.endsWith('/auth/me')) {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              user: {
                id: 'vol-u1',
                fullName: 'Kiran Volunteer',
                email: 'kiran@example.org',
                countryCode: '+91',
                phoneNumber: '9844400003',
                phoneE164: '+919844400003',
                preferredLanguage: 'en',
                locationText: 'Guwahati',
                country: 'IN',
                role: 'VOLUNTEER',
                isEmailVerified: true,
                isPhoneVerified: true,
                isActive: true,
                termsAcceptedAt: null,
                lastLoginAt: null,
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString(),
              },
              permissions: null,
              redirectPath: '/volunteer/dashboard',
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }

      if (urlStr.endsWith('/volunteers/dashboard')) {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              profile: {
                id: 'vol-1',
                userId: 'vol-u1',
                fullName: 'Kiran Volunteer',
                phoneE164: '+919844400003',
                ngoId: 'ngo-1',
                ngoName: 'Assam Care',
                experienceYears: 4,
                serviceArea: 'Guwahati',
                languages: ['en', 'hi'],
                skills: ['FIRST_AID'],
                emergencyContactName: 'Meera',
                emergencyContactPhone: '+919844400099',
                isVerified: true,
                isAvailable: true,
                availabilityNotes: null,
              },
              tasks: [
                {
                  id: 'task-1',
                  requestId: 'req-1',
                  requestReferenceCode: 'SS-20261210-VOL1',
                  requestLocation: 'Guwahati Ward 3',
                  requestDescription: 'Deliver medical kits',
                  ngoName: 'Assam Care',
                  status: 'ASSIGNED',
                  progressNotes: null,
                  completionReport: null,
                  assignedAt: new Date().toISOString(),
                },
              ],
              opportunities: [],
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }

      return new Response(JSON.stringify({ success: false }), { status: 404 });
    });

    renderAt('/volunteer/dashboard');

    await waitFor(() => {
      expect(screen.getByText('Volunteer Field Workspace')).toBeInTheDocument();
      expect(screen.getByText('Guwahati Ward 3')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Available for Dispatch/i })).toBeInTheDocument();
    });
  });

  it('renders NgoInventoryPage with warehouses, resource stock, and shortage alert', async () => {
    localStorage.setItem('seva_sangam_access_token', 'ngo-token-123');
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      const urlStr = String(url);
      if (urlStr.endsWith('/auth/me')) {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              user: {
                id: 'ngo-u1',
                fullName: 'NGO Lead',
                email: 'ngo-lead@example.org',
                countryCode: '+91',
                phoneNumber: '9855500001',
                phoneE164: '+919855500001',
                preferredLanguage: 'en',
                locationText: 'Guwahati',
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

      if (urlStr.endsWith('/inventory')) {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              warehouses: [
                {
                  id: 'wh-1',
                  ngoId: 'ngo-1',
                  name: 'Central Hub',
                  address: 'Guwahati',
                  latitude: null,
                  longitude: null,
                },
              ],
              resources: [
                {
                  id: 'res-1',
                  warehouseId: 'wh-1',
                  warehouseName: 'Central Hub',
                  category: 'WATER',
                  itemName: 'Bottled Water Packs',
                  unit: 'cases',
                  availableQuantity: 8,
                  reservedQuantity: 10,
                  dispatchedQuantity: 5,
                  reorderThreshold: 15,
                  isShortage: true,
                },
              ],
              shortages: [
                {
                  id: 'res-1',
                  warehouseId: 'wh-1',
                  category: 'WATER',
                  itemName: 'Bottled Water Packs',
                  unit: 'cases',
                  availableQuantity: 8,
                  reservedQuantity: 10,
                  dispatchedQuantity: 5,
                  reorderThreshold: 15,
                  isShortage: true,
                },
              ],
              transactions: [],
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }

      return new Response(JSON.stringify({ success: false }), { status: 404 });
    });

    renderAt('/ngo/inventory');

    await waitFor(() => {
      expect(screen.getByText('Warehouses & Atomic Inventory')).toBeInTheDocument();
      expect(screen.getByText('Resource Shortage Alerts')).toBeInTheDocument();
      expect(screen.getByText('Bottled Water Packs')).toBeInTheDocument();
    });
  });
});
