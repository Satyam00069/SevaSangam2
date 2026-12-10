import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  ClipboardList,
  Clock,
  MapPin,
  Package,
  Users,
} from 'lucide-react';
import { Alert } from '../../components/ui/Alert';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardContent, CardHeader } from '../../components/ui/Card';
import { DashboardLayout, type NavItem } from '../../layouts/DashboardLayout';
import { ngoService } from '../../services/ngoService';
import { getNgoStatusBadgeVariant } from '../../utils/operationsConstants';

export const NGO_NAV: NavItem[] = [
  { to: '/ngo/dashboard', label: 'Operations Overview', icon: Building2 },
  { to: '/ngo/requests', label: 'Request Coordination', icon: ClipboardList },
  { to: '/ngo/inventory', label: 'Warehouses & Inventory', icon: Package },
  { to: '/map', label: 'Live Disaster Map', icon: MapPin },
];

export function NgoDashboardPage() {
  const dashQuery = useQuery({
    queryKey: ['ngo', 'dashboard'],
    queryFn: () => ngoService.getDashboard(),
  });

  const requestsQuery = useQuery({
    queryKey: ['ngo', 'requests-preview'],
    queryFn: () => ngoService.listOperationalRequests(),
    enabled: dashQuery.data?.ngo.verificationStatus === 'VERIFIED',
  });

  const ngo = dashQuery.data?.ngo;
  const stats = dashQuery.data?.stats;

  return (
    <DashboardLayout navItems={NGO_NAV} sectionTitle="NGO Operations">
      <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-heading text-2xl font-bold text-slate-900">
                {ngo?.organisationName ?? 'NGO Operations Dashboard'}
              </h1>
              {ngo && (
                <Badge variant={getNgoStatusBadgeVariant(ngo.verificationStatus)}>
                  {ngo.verificationStatus}
                </Badge>
              )}
            </div>
            <p className="text-sm text-slate-600">
              {ngo
                ? `Regions: ${ngo.operationalRegions.join(', ')}`
                : 'Loading organisation metrics...'}
            </p>
          </div>
          <Link to="/ngo/requests">
            <Button>
              <ClipboardList className="h-4 w-4" />
              Manage Requests
            </Button>
          </Link>
        </div>

        {dashQuery.isError && (
          <Alert variant="error">{(dashQuery.error as Error).message}</Alert>
        )}

        {ngo && ngo.verificationStatus !== 'VERIFIED' && (
          <Alert variant="warning" title="Verification Required">
            Your NGO status is currently {ngo.verificationStatus}. Operational request
            acceptance is enabled only after verification approval.
          </Alert>
        )}

        {/* Operational Metrics Grid */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {[
            { label: 'Total Requests', value: stats?.totalRequests ?? 0, icon: ClipboardList },
            { label: 'Critical Requests', value: stats?.criticalRequests ?? 0, icon: AlertTriangle, danger: true },
            { label: 'Pending Pool', value: stats?.pendingRequests ?? 0, icon: Clock },
            { label: 'Active Operations', value: stats?.activeOperations ?? 0, icon: Building2 },
            { label: 'Completed Ops', value: stats?.completedOperations ?? 0, icon: CheckCircle2 },
          ].map((metric) => {
            const Icon = metric.icon;
            return (
              <Card key={metric.label}>
                <CardContent className="flex items-center justify-between p-4">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      {metric.label}
                    </p>
                    <p
                      className={`mt-1 font-heading text-2xl font-bold ${
                        metric.danger ? 'text-[#DC2626]' : 'text-slate-900'
                      }`}
                    >
                      {dashQuery.isLoading ? '—' : metric.value}
                    </p>
                  </div>
                  <Icon
                    className={`h-6 w-6 ${
                      metric.danger ? 'text-[#DC2626]' : 'text-[#0F766E]'
                    }`}
                  />
                </CardContent>
              </Card>
            );
          })}
        </div>

        {/* Resources, Volunteers, and Geographic Preview */}
        <div className="grid gap-6 lg:grid-cols-3">
          <Card>
            <CardHeader className="flex items-center gap-2">
              <Package className="h-4 w-4 text-[#0F766E]" />
              <h2 className="font-heading text-base font-bold text-slate-900">
                Resources & Inventory
              </h2>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-600">Available Resource Units</span>
                <span className="font-bold text-slate-900">
                  {stats?.availableResources ?? 0}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Resource Shortages</span>
                <Badge variant={(stats?.resourceShortages ?? 0) > 0 ? 'warning' : 'success'}>
                  {stats?.resourceShortages ?? 0} alerts
                </Badge>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex items-center gap-2">
              <Users className="h-4 w-4 text-[#0F766E]" />
              <h2 className="font-heading text-base font-bold text-slate-900">
                Volunteer Readiness
              </h2>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-600">Total Volunteers</span>
                <span className="font-bold text-slate-900">
                  {stats?.totalVolunteers ?? 0}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Available Now</span>
                <span className="font-bold text-[#16A34A]">
                  {stats?.availableVolunteers ?? 0}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Assigned to Requests</span>
                <span className="font-bold text-slate-900">
                  {stats?.assignedVolunteers ?? 0}
                </span>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex items-center gap-2">
              <MapPin className="h-4 w-4 text-[#0F766E]" />
              <h2 className="font-heading text-base font-bold text-slate-900">
                Geographic Operations Preview
              </h2>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              {(requestsQuery.data?.requests ?? []).slice(0, 4).map((item) => (
                <div
                  key={item.request.id}
                  className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2"
                >
                  <span className="truncate font-medium text-slate-800">
                    {item.request.manualLocation}
                  </span>
                  <span className="ml-2 shrink-0 font-mono text-slate-500">
                    {item.request.latitude && item.request.longitude
                      ? `${item.request.latitude.toFixed(2)}, ${item.request.longitude.toFixed(2)}`
                      : item.request.status}
                  </span>
                </div>
              ))}
              {(requestsQuery.data?.requests.length ?? 0) === 0 && (
                <p className="text-slate-500">
                  Active request coordinates will appear here as requests arrive. Full
                  Leaflet disaster mapping launches in Phase 5.
                </p>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </DashboardLayout>
  );
}
