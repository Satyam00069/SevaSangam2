import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Bell,
  Building2,
  CheckCheck,
  Clock,
  HeartHandshake,
  LayoutDashboard,
  MapPin,
  MessageSquare,
  Save,
  Send,
  UserCheck,
} from 'lucide-react';
import { MultilingualAssistantWidget } from '../../components/MultilingualAssistantWidget';
import { Alert } from '../../components/ui/Alert';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardContent, CardHeader } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { Select } from '../../components/ui/Select';
import { useAuth } from '../../contexts/AuthContext';
import { DashboardLayout, type NavItem } from '../../layouts/DashboardLayout';
import { ApiError } from '../../services/apiClient';
import { authService } from '../../services/authService';
import { ngoService } from '../../services/ngoService';
import { notificationService } from '../../services/notificationService';
import { requestService } from '../../services/requestService';
import type { RequestDetailView } from '../../types/operations';
import { LANGUAGES } from '../../utils/constants';
import {
  formatCategoryLabel,
  formatDisasterLabel,
  getNgoStatusBadgeVariant,
  getStatusBadgeVariant,
} from '../../utils/operationsConstants';

const USER_NAV: NavItem[] = [
  { to: '/user/dashboard', label: 'My Relief Portal', icon: LayoutDashboard },
  { to: '/request-help', label: 'Emergency Request', icon: AlertTriangle },
  { to: '/track', label: 'Track Request', icon: Clock },
  { to: '/map', label: 'Live Disaster Map', icon: MapPin },
  { to: '/ngo/register', label: 'Register an NGO', icon: Building2 },
  { to: '/volunteer/register', label: 'Become a Volunteer', icon: HeartHandshake },
];

export function UserDashboardPage() {
  const { user, refreshUser } = useAuth();
  const queryClient = useQueryClient();

  const [tab, setTab] = useState<'active' | 'history'>('active');
  const [selectedRequestId, setSelectedRequestId] = useState<string | null>(null);
  const [messageInput, setMessageInput] = useState('');

  const [fullName, setFullName] = useState(user?.fullName ?? '');
  const [locationText, setLocationText] = useState(user?.locationText ?? '');
  const [preferredLanguage, setPreferredLanguage] = useState(
    user?.preferredLanguage ?? 'en'
  );
  const [saving, setSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const requestsQuery = useQuery({
    queryKey: ['user', 'my-requests'],
    queryFn: () => requestService.listMine(),
  });

  const notificationsQuery = useQuery({
    queryKey: ['user', 'notifications'],
    queryFn: () => notificationService.list(),
  });

  const myNgoQuery = useQuery({
    queryKey: ['user', 'my-ngo'],
    queryFn: () => ngoService.getMyNgo(),
  });

  const detailQuery = useQuery<RequestDetailView>({
    queryKey: ['user', 'request-detail', selectedRequestId],
    queryFn: () => requestService.getDetail(selectedRequestId!),
    enabled: Boolean(selectedRequestId),
  });

  const markReadMutation = useMutation({
    mutationFn: (id: string) => notificationService.markRead(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['user', 'notifications'] });
    },
  });

  const cancelMutation = useMutation({
    mutationFn: (requestId: string) => requestService.cancel(requestId, 'Cancelled by user'),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['user', 'my-requests'] });
      queryClient.invalidateQueries({ queryKey: ['user', 'request-detail'] });
    },
  });

  const sendMessageMutation = useMutation({
    mutationFn: () => requestService.postMessage(selectedRequestId!, messageInput.trim()),
    onSuccess: () => {
      setMessageInput('');
      queryClient.invalidateQueries({ queryKey: ['user', 'request-detail', selectedRequestId] });
    },
  });

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setStatusMessage(null);
    try {
      await authService.updateProfile({
        fullName,
        locationText,
        preferredLanguage,
      });
      await refreshUser();
      setStatusMessage({
        type: 'success',
        text: 'Your personal profile and language preferences have been saved.',
      });
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Unable to save profile updates.',
      });
    } finally {
      setSaving(false);
    }
  };

  const allItems = requestsQuery.data?.requests ?? [];
  const activeItems = allItems.filter(
    (item) => !['COMPLETED', 'RESOLVED', 'CANCELLED', 'REJECTED'].includes(item.request.status)
  );
  const historyItems = allItems.filter((item) =>
    ['COMPLETED', 'RESOLVED', 'CANCELLED', 'REJECTED'].includes(item.request.status)
  );
  const visibleItems = tab === 'active' ? activeItems : historyItems;

  const notifications = notificationsQuery.data?.notifications ?? [];
  const unreadCount = notifications.filter((n) => !n.isRead).length;

  return (
    <DashboardLayout navItems={USER_NAV} sectionTitle="Citizen Portal">
      <div className="space-y-6">
        {/* Top Welcome + Emergency Assistance CTA */}
        <div className="flex flex-col gap-4 rounded-2xl border border-teal-200 bg-white p-6 shadow-sm sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-heading text-2xl font-bold text-slate-900">
                Welcome, {user?.fullName}
              </h1>
              <Badge variant="success">
                <UserCheck className="mr-1 h-3.5 w-3.5" />
                {user?.email}
              </Badge>
            </div>
            <p className="mt-1 text-sm text-slate-600">
              Submit emergency requests, follow live status timelines, and communicate
              directly with assigned NGO relief teams.
            </p>
          </div>
          <Link to="/request-help">
            <Button variant="danger" size="lg" className="shrink-0">
              <AlertTriangle className="h-4 w-4" />
              Request Emergency Help
            </Button>
          </Link>
        </div>

        {/* Pending NGO application status banner if user applied */}
        {myNgoQuery.data?.ngo && (
          <Alert
            variant={myNgoQuery.data.ngo.verificationStatus === 'REJECTED' ? 'error' : 'info'}
            title={`NGO Onboarding Status: ${myNgoQuery.data.ngo.organisationName}`}
          >
            <div className="flex flex-wrap items-center gap-2">
              <span>Current verification status:</span>
              <Badge variant={getNgoStatusBadgeVariant(myNgoQuery.data.ngo.verificationStatus)}>
                {myNgoQuery.data.ngo.verificationStatus}
              </Badge>
            </div>
          </Alert>
        )}

        <div className="grid gap-6 lg:grid-cols-3">
          {/* My Requests & History */}
          <Card className="lg:col-span-2">
            <CardHeader className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-heading text-base font-bold text-slate-900">
                  My Assistance Requests
                </h2>
                <p className="text-xs text-slate-500">
                  Real-time status and assigned relief organizations
                </p>
              </div>
              <div className="flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setTab('active')}
                  className={`rounded-md px-3 py-1.5 ${
                    tab === 'active' ? 'bg-white text-[#0F766E] shadow-xs' : 'text-slate-600'
                  }`}
                >
                  Active ({activeItems.length})
                </button>
                <button
                  type="button"
                  onClick={() => setTab('history')}
                  className={`rounded-md px-3 py-1.5 ${
                    tab === 'history' ? 'bg-white text-[#0F766E] shadow-xs' : 'text-slate-600'
                  }`}
                >
                  History ({historyItems.length})
                </button>
              </div>
            </CardHeader>
            <CardContent className="divide-y divide-slate-100 p-0">
              {requestsQuery.isLoading && (
                <p className="p-6 text-sm text-slate-500">Loading your requests...</p>
              )}
              {!requestsQuery.isLoading && visibleItems.length === 0 && (
                <div className="p-8 text-center">
                  <p className="text-sm text-slate-500">
                    {tab === 'active'
                      ? 'You have no active emergency requests.'
                      : 'No completed or closed requests yet.'}
                  </p>
                  {tab === 'active' && (
                    <Link to="/request-help" className="mt-3 inline-block">
                      <Button size="sm">Submit a Request</Button>
                    </Link>
                  )}
                </div>
              )}
              {visibleItems.map(({ request, assignment }) => (
                <div
                  key={request.id}
                  className="flex flex-col justify-between gap-3 p-5 sm:flex-row sm:items-center"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-slate-500">
                        {request.referenceCode}
                      </span>
                      <Badge variant={getStatusBadgeVariant(request.status)}>
                        {request.status}
                      </Badge>
                    </div>
                    <p className="font-semibold text-slate-900">
                      {formatDisasterLabel(request.disasterType)} • {request.manualLocation}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {request.categories.map((c) => (
                        <span
                          key={c}
                          className="rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-600"
                        >
                          {formatCategoryLabel(c)}
                        </span>
                      ))}
                    </div>
                    {assignment?.ngoName && (
                      <p className="text-xs font-medium text-[#0F766E]">
                        Assigned NGO: {assignment.ngoName}
                      </p>
                    )}
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setSelectedRequestId(request.id)}
                    >
                      <MessageSquare className="h-3.5 w-3.5" />
                      Details & Chat
                    </Button>
                    {['PENDING', 'UNDER_REVIEW', 'VERIFIED'].includes(request.status) && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => cancelMutation.mutate(request.id)}
                      >
                        Cancel
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>

          {/* Notifications Panel */}
          <Card>
            <CardHeader className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Bell className="h-4 w-4 text-[#0F766E]" />
                <h2 className="font-heading text-base font-bold text-slate-900">
                  Notifications
                </h2>
              </div>
              {unreadCount > 0 && <Badge variant="primary">{unreadCount} new</Badge>}
            </CardHeader>
            <CardContent className="max-h-96 divide-y divide-slate-100 overflow-y-auto p-0">
              {notifications.length === 0 ? (
                <p className="p-6 text-sm text-slate-500">No notifications yet.</p>
              ) : (
                notifications.map((notif) => (
                  <div
                    key={notif.id}
                    className={`p-4 text-sm ${notif.isRead ? 'bg-white' : 'bg-teal-50/40'}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-semibold text-slate-900">{notif.title}</p>
                      {!notif.isRead && (
                        <button
                          type="button"
                          onClick={() => markReadMutation.mutate(notif.id)}
                          className="text-xs font-semibold text-[#0F766E] hover:underline"
                          title="Mark as read"
                        >
                          <CheckCheck className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-slate-600">{notif.body}</p>
                    <p className="mt-1 text-[11px] text-slate-400">
                      {new Date(notif.createdAt).toLocaleString()}
                    </p>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>

        {/* Multilingual AI Assistant */}
        <MultilingualAssistantWidget />

        {/* Profile & Language Preferences */}
        <Card>
          <CardHeader>
            <h2 className="font-heading text-base font-bold text-slate-900">
              Personal Profile & Language Preferences
            </h2>
          </CardHeader>
          <CardContent>
            {statusMessage && (
              <Alert variant={statusMessage.type} className="mb-4">
                {statusMessage.text}
              </Alert>
            )}
            <form onSubmit={handleSaveProfile} className="grid gap-4 sm:grid-cols-2">
              <Input
                label="Full Name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
              />
              <Input
                label="Primary Location"
                value={locationText}
                onChange={(e) => setLocationText(e.target.value)}
                required
              />
              <Select
                label="Preferred Language"
                value={preferredLanguage}
                onChange={(e) => setPreferredLanguage(e.target.value)}
                options={LANGUAGES}
              />
              <div className="flex items-end">
                <Button type="submit" loading={saving}>
                  <Save className="h-4 w-4" />
                  Save Profile
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </div>

      {/* Request Detail, Timeline & Messaging Modal */}
      <Modal
        open={Boolean(selectedRequestId)}
        onClose={() => setSelectedRequestId(null)}
        title={
          detailQuery.data
            ? `Request ${detailQuery.data.request.referenceCode}`
            : 'Request Details'
        }
        description={
          detailQuery.data
            ? `${formatDisasterLabel(detailQuery.data.request.disasterType)} • ${detailQuery.data.request.manualLocation}`
            : undefined
        }
      >
        {detailQuery.isLoading && (
          <p className="text-sm text-slate-500">Loading timeline & messages...</p>
        )}
        {detailQuery.data && (
          <div className="space-y-5">
            <div className="flex items-center justify-between">
              <Badge variant={getStatusBadgeVariant(detailQuery.data.request.status)}>
                {detailQuery.data.request.status}
              </Badge>
              {detailQuery.data.assignment?.ngoName && (
                <span className="text-xs font-semibold text-[#0F766E]">
                  Assigned: {detailQuery.data.assignment.ngoName}
                </span>
              )}
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Status Timeline
              </p>
              <div className="space-y-2">
                {detailQuery.data.timeline.map((step) => (
                  <div
                    key={step.id}
                    className="border-l-2 border-[#0F766E] pl-3 text-xs"
                  >
                    <p className="font-semibold text-slate-800">
                      {step.newStatus}{' '}
                      <span className="font-normal text-slate-400">
                        ({new Date(step.createdAt).toLocaleString()})
                      </span>
                    </p>
                    {step.note && <p className="text-slate-600">{step.note}</p>}
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Communication with Assigned NGO
              </p>
              <div className="max-h-44 space-y-2 overflow-y-auto rounded-lg bg-slate-50 p-3">
                {detailQuery.data.messages.length === 0 ? (
                  <p className="text-xs text-slate-500">No messages exchanged yet.</p>
                ) : (
                  detailQuery.data.messages.map((msg) => (
                    <div
                      key={msg.id}
                      className="rounded border border-slate-200 bg-white p-2 text-xs"
                    >
                      <span className="font-semibold text-[#134E4A]">
                        {msg.senderRole === 'NGO_ADMIN' ? 'NGO Team' : 'You'}:
                      </span>{' '}
                      <span className="text-slate-700">{msg.messageText}</span>
                    </div>
                  ))
                )}
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (messageInput.trim()) sendMessageMutation.mutate();
                }}
                className="flex gap-2"
              >
                <input
                  type="text"
                  value={messageInput}
                  onChange={(e) => setMessageInput(e.target.value)}
                  placeholder="Write a message..."
                  className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm focus:border-[#0F766E] focus:outline-none"
                />
                <Button
                  type="submit"
                  size="sm"
                  loading={sendMessageMutation.isPending}
                >
                  <Send className="h-3.5 w-3.5" />
                  Send
                </Button>
              </form>
            </div>
          </div>
        )}
      </Modal>
    </DashboardLayout>
  );
}
