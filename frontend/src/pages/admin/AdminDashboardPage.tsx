import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Building2,
  ClipboardList,
  Flame,
  LayoutDashboard,
  MapPin,
  Megaphone,
  Plus,
  Shield,
  Sparkles,
  Tent,
  Users,
} from 'lucide-react';
import { Alert } from '../../components/ui/Alert';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardContent, CardHeader } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { Select } from '../../components/ui/Select';
import { useAuth } from '../../contexts/AuthContext';
import { useRealtimeSync } from '../../hooks/useRealtimeSync';
import { DashboardLayout, type NavItem } from '../../layouts/DashboardLayout';
import { ApiError } from '../../services/apiClient';
import { aiService, type ResourcePlanRecommendation } from '../../services/aiService';
import { mapAndAdminService } from '../../services/mapAndAdminService';
import { phase6And7Service } from '../../services/phase6And7Service';
import type { DisasterType, PriorityLevel } from '../../types/operations';
import { DISASTER_TYPE_OPTIONS, getStatusBadgeVariant } from '../../utils/operationsConstants';

const ADMIN_NAV: NavItem[] = [
  { to: '/admin/dashboard', label: 'Operations Overview', icon: LayoutDashboard },
  { to: '/admin/ngos', label: 'NGO Verifications', icon: Building2 },
  { to: '/admin/relief-centres', label: 'Relief Centres', icon: Tent },
  { to: '/map', label: 'Live Disaster Map', icon: MapPin },
];

export function AdminDashboardPage() {
  const { user, permissions } = useAuth();
  const queryClient = useQueryClient();

  useRealtimeSync([['admin', 'analytics'], ['admin', 'disasters']]);

  const [createDisasterOpen, setCreateDisasterOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [disasterType, setDisasterType] = useState<DisasterType>('FLOOD');
  const [severity, setSeverity] = useState<PriorityLevel>('HIGH');
  const [stateRegion, setStateRegion] = useState('');
  const [epicenterLat, setEpicenterLat] = useState('26.1445');
  const [epicenterLng, setEpicenterLng] = useState('91.7362');
  const [description, setDescription] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [resourcePlan, setResourcePlan] = useState<ResourcePlanRecommendation | null>(null);
  const [broadcastOpen, setBroadcastOpen] = useState(false);
  const [annTitle, setAnnTitle] = useState('');
  const [annMessage, setAnnMessage] = useState('');
  const [annRegions, setAnnRegions] = useState('ALL');

  const analyticsQuery = useQuery({
    queryKey: ['admin', 'analytics'],
    queryFn: () => mapAndAdminService.getAdminAnalytics(),
  });

  const advancedQuery = useQuery({
    queryKey: ['admin', 'advanced-analytics'],
    queryFn: () => phase6And7Service.getAdvancedAnalytics(),
  });

  const broadcastMutation = useMutation({
    mutationFn: () =>
      phase6And7Service.publishAnnouncement({
        title: annTitle,
        message: annMessage,
        targetRegions: annRegions.split(',').map((s) => s.trim()).filter(Boolean),
        severity: 'HIGH',
      }),
    onSuccess: () => {
      setBroadcastOpen(false);
      setAnnTitle('');
      setAnnMessage('');
      queryClient.invalidateQueries({ queryKey: ['map', 'announcements'] });
    },
  });

  const disastersQuery = useQuery({
    queryKey: ['admin', 'disasters'],
    queryFn: () => mapAndAdminService.listDisasters(),
  });

  const createDisasterMutation = useMutation({
    mutationFn: () =>
      mapAndAdminService.createDisaster({
        title,
        disasterType,
        severity,
        country: 'IN',
        stateRegion,
        description,
        epicenterLat: epicenterLat ? Number(epicenterLat) : null,
        epicenterLng: epicenterLng ? Number(epicenterLng) : null,
        radiusKm: 30,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin'] });
      setCreateDisasterOpen(false);
      setTitle('');
      setStateRegion('');
      setDescription('');
      setFormError(null);
    },
    onError: (err) => {
      setFormError(err instanceof ApiError ? err.message : 'Unable to create disaster event');
    },
  });

  const planMutation = useMutation({
    mutationFn: () => aiService.getResourcePlan(),
    onSuccess: (data) => setResourcePlan(data),
  });

  const stats = analyticsQuery.data?.analytics;

  return (
    <DashboardLayout navItems={ADMIN_NAV} sectionTitle="Platform Administration">
      <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="font-heading text-2xl font-bold text-slate-900">
              Operational Analytics & Disaster Command
            </h1>
            <p className="text-sm text-slate-600">
              Live platform metrics for {user?.fullName}. All figures reflect real
              PostgreSQL records.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link to="/map">
              <Button variant="outline">
                <MapPin className="h-4 w-4" />
                Open Disaster Map
              </Button>
            </Link>
            <Button variant="secondary" onClick={() => setBroadcastOpen(true)}>
              <Megaphone className="h-4 w-4" />
              Emergency Broadcast
            </Button>
            <Button onClick={() => setCreateDisasterOpen(true)}>
              <Plus className="h-4 w-4" />
              Declare Disaster Event
            </Button>
          </div>
        </div>

        {analyticsQuery.isError && (
          <Alert variant="error">{(analyticsQuery.error as Error).message}</Alert>
        )}

        {/* Real DB Metrics */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardContent className="flex items-center justify-between p-5">
              <div>
                <p className="text-xs font-semibold uppercase text-slate-500">
                  Active Disasters
                </p>
                <p className="mt-1 font-heading text-2xl font-bold text-slate-900">
                  {analyticsQuery.isLoading ? '—' : stats?.activeDisasters ?? 0}
                </p>
              </div>
              <Flame className="h-7 w-7 text-[#F59E0B]" />
            </CardContent>
          </Card>

          <Card>
            <CardContent className="flex items-center justify-between p-5">
              <div>
                <p className="text-xs font-semibold uppercase text-slate-500">
                  Total / Critical Requests
                </p>
                <p className="mt-1 font-heading text-2xl font-bold text-slate-900">
                  {analyticsQuery.isLoading
                    ? '—'
                    : `${stats?.totalRequests ?? 0} / ${stats?.criticalRequests ?? 0}`}
                </p>
              </div>
              <AlertTriangle className="h-7 w-7 text-[#DC2626]" />
            </CardContent>
          </Card>

          <Card>
            <CardContent className="flex items-center justify-between p-5">
              <div>
                <p className="text-xs font-semibold uppercase text-slate-500">
                  Verified / Pending NGOs
                </p>
                <p className="mt-1 font-heading text-2xl font-bold text-slate-900">
                  {analyticsQuery.isLoading
                    ? '—'
                    : `${stats?.verifiedNgos ?? 0} / ${stats?.pendingVerifications ?? 0}`}
                </p>
              </div>
              <Building2 className="h-7 w-7 text-[#0F766E]" />
            </CardContent>
          </Card>

          <Card>
            <CardContent className="flex items-center justify-between p-5">
              <div>
                <p className="text-xs font-semibold uppercase text-slate-500">
                  Volunteers / Shortages
                </p>
                <p className="mt-1 font-heading text-2xl font-bold text-slate-900">
                  {analyticsQuery.isLoading
                    ? '—'
                    : `${stats?.activeVolunteers ?? 0} / ${stats?.resourceShortages ?? 0}`}
                </p>
              </div>
              <Users className="h-7 w-7 text-[#0F766E]" />
            </CardContent>
          </Card>
        </div>

        <div className="grid gap-6 lg:grid-cols-3">
          {/* Request Response & Geographic Distribution */}
          <Card className="lg:col-span-2">
            <CardHeader className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ClipboardList className="h-4 w-4 text-[#0F766E]" />
                <h2 className="font-heading text-base font-bold text-slate-900">
                  Request Response & Geographic Distribution
                </h2>
              </div>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-lg bg-amber-50 p-3">
                  <p className="text-xs font-medium text-amber-800">Pending Triage</p>
                  <p className="mt-1 font-heading text-xl font-bold text-amber-900">
                    {stats?.responseStatistics.pendingCount ?? 0}
                  </p>
                </div>
                <div className="rounded-lg bg-teal-50 p-3">
                  <p className="text-xs font-medium text-[#134E4A]">Active / In Progress</p>
                  <p className="mt-1 font-heading text-xl font-bold text-[#0F766E]">
                    {stats?.responseStatistics.acceptedOrInProgressCount ?? 0}
                  </p>
                </div>
                <div className="rounded-lg bg-green-50 p-3">
                  <p className="text-xs font-medium text-green-800">Resolved / Completed</p>
                  <p className="mt-1 font-heading text-xl font-bold text-[#16A34A]">
                    {stats?.responseStatistics.resolvedOrCompletedCount ?? 0}
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Regional Demand Breakdown
                </p>
                {(stats?.geographicDistribution.length ?? 0) === 0 ? (
                  <p className="text-sm text-slate-500">No geographic request records yet.</p>
                ) : (
                  stats?.geographicDistribution.map((g) => (
                    <div key={g.region} className="flex items-center justify-between text-sm">
                      <span className="text-slate-700">{g.region}</span>
                      <Badge variant="primary">{g.count} request(s)</Badge>
                    </div>
                  ))
                )}
              </div>
            </CardContent>
          </Card>

          {/* AI Resource Planner */}
          <Card>
            <CardHeader className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-[#0F766E]" />
                <h2 className="font-heading text-base font-bold text-slate-900">
                  AI Resource Planner
                </h2>
              </div>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <p className="text-xs text-slate-600">
                Generates advisory allocation recommendations from active demand and
                priority. Requires human approval before dispatch.
              </p>
              <Button
                size="sm"
                className="w-full"
                loading={planMutation.isPending}
                onClick={() => planMutation.mutate()}
              >
                <Sparkles className="h-3.5 w-3.5" />
                Generate Allocation Plan
              </Button>
              {resourcePlan && (
                <div className="space-y-2 rounded-lg border border-teal-200 bg-teal-50/50 p-3 text-xs">
                  <p className="font-semibold text-[#134E4A]">{resourcePlan.summary}</p>
                  {resourcePlan.allocations.slice(0, 4).map((a, idx) => (
                    <div key={idx} className="rounded bg-white p-2">
                      <span className="font-semibold">{a.region}</span> — {a.category}:{' '}
                      <strong>{a.recommendedQuantity} units</strong> ({a.priority})
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Active Disasters & Recent Activity */}
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <h2 className="font-heading text-base font-bold text-slate-900">
                Active Disaster Events
              </h2>
            </CardHeader>
            <CardContent className="divide-y divide-slate-100 p-0">
              {(disastersQuery.data?.disasters.length ?? 0) === 0 ? (
                <p className="p-6 text-sm text-slate-500">No active disasters declared.</p>
              ) : (
                disastersQuery.data?.disasters.map((d) => (
                  <div key={d.id} className="flex items-center justify-between p-4 text-sm">
                    <div>
                      <p className="font-semibold text-slate-900">{d.title}</p>
                      <p className="text-xs text-slate-500">
                        {d.disasterType} • {d.stateRegion}
                      </p>
                    </div>
                    <Badge variant={d.severity === 'CRITICAL' ? 'danger' : 'warning'}>
                      {d.severity}
                    </Badge>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex items-center gap-2">
              <Shield className="h-4 w-4 text-[#0F766E]" />
              <h2 className="font-heading text-base font-bold text-slate-900">
                Recent Operational Activity
              </h2>
            </CardHeader>
            <CardContent className="divide-y divide-slate-100 p-0">
              {(stats?.recentActivity.length ?? 0) === 0 ? (
                <p className="p-6 text-sm text-slate-500">No operational activity yet.</p>
              ) : (
                stats?.recentActivity.map((act) => (
                  <div key={act.requestId} className="flex items-center justify-between p-4 text-sm">
                    <div>
                      <p className="font-mono text-xs font-semibold text-slate-600">
                        {act.referenceCode}
                      </p>
                      <p className="text-xs text-slate-500">{act.manualLocation}</p>
                    </div>
                    <Badge variant={getStatusBadgeVariant(act.status as any)}>
                      {act.status}
                    </Badge>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>

        {permissions && (
          <Alert variant="info">
            Your authorised regions: {permissions.authorisedRegions.join(', ')}
          </Alert>
        )}

        {advancedQuery.data?.advancedAnalytics && (
          <Card>
            <CardHeader>
              <h2 className="font-heading text-base font-bold text-slate-900">
                Advanced Operational Analytics & NGO Performance
              </h2>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-3 text-sm">
              <div>
                <p className="text-xs font-semibold uppercase text-slate-500">
                  Disaster Breakdown
                </p>
                <div className="mt-2 space-y-1 text-xs">
                  {advancedQuery.data.advancedAnalytics.disasterSummary.requestsByDisasterType.map(
                    (d) => (
                      <div key={d.type} className="flex justify-between">
                        <span>{d.type}</span>
                        <strong>{d.count}</strong>
                      </div>
                    )
                  )}
                </div>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase text-slate-500">
                  NGO Performance
                </p>
                <div className="mt-2 space-y-1 text-xs">
                  {advancedQuery.data.advancedAnalytics.ngoPerformance.map((n) => (
                    <div key={n.ngoId} className="flex justify-between">
                      <span>{n.organisationName}</span>
                      <strong>
                        {n.completedCount}/{n.claimedCount} done
                      </strong>
                    </div>
                  ))}
                </div>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase text-slate-500">
                  Volunteer Pool & Channels
                </p>
                <p className="mt-2 text-xs text-slate-600">
                  Verified Volunteers:{' '}
                  <strong>
                    {advancedQuery.data.advancedAnalytics.volunteerContribution.verifiedCount}
                  </strong>{' '}
                  (Available:{' '}
                  {advancedQuery.data.advancedAnalytics.volunteerContribution.availableNow})
                </p>
              </div>
            </CardContent>
          </Card>
        )}
      </div>

      {/* Emergency Broadcast Modal */}
      <Modal
        open={broadcastOpen}
        onClose={() => setBroadcastOpen(false)}
        title="Publish Emergency Broadcast"
      >
        <div className="space-y-4">
          <Input
            label="Announcement Title"
            value={annTitle}
            onChange={(e) => setAnnTitle(e.target.value)}
            placeholder="e.g., Flood Evacuation Advisory for Cachar"
          />
          <Input
            label="Message"
            value={annMessage}
            onChange={(e) => setAnnMessage(e.target.value)}
            placeholder="Clear actionable guidance for affected citizens"
          />
          <Input
            label="Target Regions (comma-separated)"
            value={annRegions}
            onChange={(e) => setAnnRegions(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setBroadcastOpen(false)}>Cancel</Button>
            <Button
              loading={broadcastMutation.isPending}
              disabled={annTitle.trim().length < 3 || annMessage.trim().length < 5}
              onClick={() => broadcastMutation.mutate()}
            >
              Publish Broadcast
            </Button>
          </div>
        </div>
      </Modal>

      {/* Create Disaster Modal */}
      <Modal
        open={createDisasterOpen}
        onClose={() => setCreateDisasterOpen(false)}
        title="Declare Active Disaster Event"
      >
        <div className="space-y-4">
          {formError && <Alert variant="error">{formError}</Alert>}
          <Input
            label="Event Title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g., Brahmaputra Valley Flood Response"
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <Select
              label="Disaster Type"
              value={disasterType}
              onChange={(e) => setDisasterType(e.target.value as DisasterType)}
              options={DISASTER_TYPE_OPTIONS.map((d) => ({ value: d.value, label: d.label }))}
            />
            <Select
              label="Severity"
              value={severity}
              onChange={(e) => setSeverity(e.target.value as PriorityLevel)}
              options={[
                { value: 'CRITICAL', label: 'CRITICAL' },
                { value: 'HIGH', label: 'HIGH' },
                { value: 'MEDIUM', label: 'MEDIUM' },
                { value: 'LOW', label: 'LOW' },
              ]}
            />
          </div>
          <Input
            label="State / Region"
            value={stateRegion}
            onChange={(e) => setStateRegion(e.target.value)}
            placeholder="e.g., Assam"
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="Epicenter Latitude"
              value={epicenterLat}
              onChange={(e) => setEpicenterLat(e.target.value)}
            />
            <Input
              label="Epicenter Longitude"
              value={epicenterLng}
              onChange={(e) => setEpicenterLng(e.target.value)}
            />
          </div>
          <Input
            label="Situation Summary"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Brief operational notes"
          />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setCreateDisasterOpen(false)}>
              Cancel
            </Button>
            <Button
              loading={createDisasterMutation.isPending}
              disabled={title.trim().length < 3 || stateRegion.trim().length < 2}
              onClick={() => createDisasterMutation.mutate()}
            >
              Publish Event
            </Button>
          </div>
        </div>
      </Modal>
    </DashboardLayout>
  );
}
