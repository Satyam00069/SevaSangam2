import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ShieldAlert, ShieldPlus, SlidersHorizontal, UserMinus } from 'lucide-react';
import { Alert } from '../../components/ui/Alert';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardContent, CardHeader } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { Select } from '../../components/ui/Select';
import { DashboardLayout } from '../../layouts/DashboardLayout';
import { ApiError } from '../../services/apiClient';
import {
  masterAdminService,
  type AdministratorItem,
  type PermissionPayload,
} from '../../services/masterAdminService';
import { ROLE_LABELS } from '../../utils/constants';
import { MASTER_ADMIN_NAV } from './masterAdminNav';

const DEFAULT_PERMISSIONS: PermissionPayload = {
  canManageDisasters: true,
  canVerifyNgos: true,
  canManageVolunteers: true,
  canMonitorRequests: true,
  canManageResources: true,
  canViewAnalytics: true,
  canPublishAnnouncements: false,
  authorisedRegions: ['ALL'],
};

const PERMISSION_LABELS: Array<{ key: keyof Omit<PermissionPayload, 'authorisedRegions'>; label: string }> = [
  { key: 'canManageDisasters', label: 'Manage disaster events' },
  { key: 'canVerifyNgos', label: 'Verify NGO registrations' },
  { key: 'canManageVolunteers', label: 'Manage volunteers' },
  { key: 'canMonitorRequests', label: 'Monitor assistance requests' },
  { key: 'canManageResources', label: 'Manage platform resources' },
  { key: 'canViewAnalytics', label: 'View authorised analytics' },
  { key: 'canPublishAnnouncements', label: 'Publish emergency announcements' },
];

export function AdministratorsPage() {
  const queryClient = useQueryClient();

  const [promoteOpen, setPromoteOpen] = useState(false);
  const [revokeTarget, setRevokeTarget] = useState<AdministratorItem | null>(null);
  const [editPermTarget, setEditPermTarget] = useState<AdministratorItem | null>(null);

  const [selectedUserId, setSelectedUserId] = useState('');
  const [reason, setReason] = useState('');
  const [fallbackRole, setFallbackRole] = useState<'COMMON_USER' | 'NGO_ADMIN' | 'VOLUNTEER'>('COMMON_USER');
  const [permissions, setPermissions] = useState<PermissionPayload>(DEFAULT_PERMISSIONS);
  const [regionsInput, setRegionsInput] = useState('ALL');
  const [feedbackError, setFeedbackError] = useState<string | null>(null);

  const adminsQuery = useQuery({
    queryKey: ['master-admin', 'administrators'],
    queryFn: () => masterAdminService.listAdministrators(),
  });

  const eligibleUsersQuery = useQuery({
    queryKey: ['master-admin', 'users', 'verified'],
    queryFn: () => masterAdminService.listUsers({ verifiedOnly: true }),
    enabled: promoteOpen,
  });

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['master-admin'] });
  };

  const promoteMutation = useMutation({
    mutationFn: () =>
      masterAdminService.promoteAdministrator({
        targetUserId: selectedUserId,
        reason,
        permissions: {
          ...permissions,
          authorisedRegions: regionsInput
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
        },
      }),
    onSuccess: () => {
      invalidateAll();
      setPromoteOpen(false);
      setReason('');
      setSelectedUserId('');
      setFeedbackError(null);
    },
    onError: (err) => {
      setFeedbackError(err instanceof ApiError ? err.message : 'Failed to promote user');
    },
  });

  const revokeMutation = useMutation({
    mutationFn: () => {
      if (!revokeTarget) throw new Error('No target selected');
      return masterAdminService.revokeAdministrator({
        targetUserId: revokeTarget.profile.id,
        fallbackRole,
        reason,
      });
    },
    onSuccess: () => {
      invalidateAll();
      setRevokeTarget(null);
      setReason('');
      setFeedbackError(null);
    },
    onError: (err) => {
      setFeedbackError(err instanceof ApiError ? err.message : 'Failed to revoke administrator');
    },
  });

  const updatePermMutation = useMutation({
    mutationFn: () => {
      if (!editPermTarget) throw new Error('No target selected');
      return masterAdminService.updatePermissions(editPermTarget.profile.id, {
        reason,
        permissions: {
          ...permissions,
          authorisedRegions: regionsInput
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
        },
      });
    },
    onSuccess: () => {
      invalidateAll();
      setEditPermTarget(null);
      setReason('');
      setFeedbackError(null);
    },
    onError: (err) => {
      setFeedbackError(err instanceof ApiError ? err.message : 'Failed to update permissions');
    },
  });

  const eligibleCandidates = (eligibleUsersQuery.data?.users ?? []).filter(
    (u) => u.role !== 'MASTER_ADMIN' && u.role !== 'ADMIN' && u.isActive
  );

  const openEditPermissions = (item: AdministratorItem) => {
    setFeedbackError(null);
    setReason('');
    setPermissions(
      item.permissions
        ? {
            canManageDisasters: item.permissions.canManageDisasters,
            canVerifyNgos: item.permissions.canVerifyNgos,
            canManageVolunteers: item.permissions.canManageVolunteers,
            canMonitorRequests: item.permissions.canMonitorRequests,
            canManageResources: item.permissions.canManageResources,
            canViewAnalytics: item.permissions.canViewAnalytics,
            canPublishAnnouncements: item.permissions.canPublishAnnouncements,
            authorisedRegions: item.permissions.authorisedRegions,
          }
        : DEFAULT_PERMISSIONS
    );
    setRegionsInput((item.permissions?.authorisedRegions ?? ['ALL']).join(', '));
    setEditPermTarget(item);
  };

  return (
    <DashboardLayout navItems={MASTER_ADMIN_NAV} sectionTitle="Master Governance">
      <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="font-heading text-2xl font-bold text-slate-900">
              Administrator Management
            </h1>
            <p className="text-sm text-slate-600">
              Only the Master Admin can promote verified users to ADMIN, configure
              permissions, or revoke administrator access.
            </p>
          </div>
          <Button
            onClick={() => {
              setFeedbackError(null);
              setReason('');
              setPermissions(DEFAULT_PERMISSIONS);
              setRegionsInput('ALL');
              setPromoteOpen(true);
            }}
          >
            <ShieldPlus className="h-4 w-4" />
            Promote Verified User
          </Button>
        </div>

        {adminsQuery.isError && (
          <Alert variant="error">{(adminsQuery.error as Error).message}</Alert>
        )}

        <Card>
          <CardHeader>
            <h2 className="font-heading text-base font-bold text-slate-900">
              Active Governance Roster
            </h2>
          </CardHeader>
          <CardContent className="divide-y divide-slate-100 p-0">
            {adminsQuery.isLoading && (
              <p className="p-6 text-sm text-slate-500">Loading administrators...</p>
            )}
            {adminsQuery.data?.administrators.map((item) => {
              const isMaster = item.profile.role === 'MASTER_ADMIN';
              return (
                <div
                  key={item.profile.id}
                  className="flex flex-col justify-between gap-4 px-6 py-4 sm:flex-row sm:items-center"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-slate-900">
                        {item.profile.fullName}
                      </span>
                      <Badge variant={isMaster ? 'dark' : 'primary'}>
                        {ROLE_LABELS[item.profile.role]}
                      </Badge>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {item.profile.email}
                      {item.profile.phoneE164 ? ` • ${item.profile.phoneE164}` : ''}
                    </p>
                    {item.permissions && (
                      <p className="mt-1.5 text-xs text-slate-600">
                        Regions: {item.permissions.authorisedRegions.join(', ')}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    {isMaster ? (
                      <Badge variant="default">Protected Account</Badge>
                    ) : (
                      <>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => openEditPermissions(item)}
                        >
                          <SlidersHorizontal className="h-3.5 w-3.5" />
                          Permissions
                        </Button>
                        <Button
                          variant="danger"
                          size="sm"
                          onClick={() => {
                            setFeedbackError(null);
                            setReason('');
                            setRevokeTarget(item);
                          }}
                        >
                          <UserMinus className="h-3.5 w-3.5" />
                          Revoke
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>

        {/* Role Change History */}
        <Card>
          <CardHeader>
            <h2 className="font-heading text-base font-bold text-slate-900">
              Administrator Role History
            </h2>
          </CardHeader>
          <CardContent className="overflow-x-auto p-0">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-6 py-3">Action</th>
                  <th className="px-6 py-3">Target</th>
                  <th className="px-6 py-3">Transition</th>
                  <th className="px-6 py-3">Reason</th>
                  <th className="px-6 py-3">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(adminsQuery.data?.history.length ?? 0) === 0 && (
                  <tr>
                    <td colSpan={5} className="px-6 py-6 text-center text-slate-500">
                      No administrator role changes recorded yet.
                    </td>
                  </tr>
                )}
                {adminsQuery.data?.history.map((entry) => (
                  <tr key={entry.id}>
                    <td className="px-6 py-3">
                      <Badge variant={entry.actionType === 'REVOKE' ? 'danger' : 'primary'}>
                        {entry.actionType}
                      </Badge>
                    </td>
                    <td className="px-6 py-3 font-medium text-slate-800">
                      {entry.targetUserName || entry.targetUserId}
                    </td>
                    <td className="px-6 py-3 text-xs text-slate-600">
                      {entry.previousRole} → {entry.newRole}
                    </td>
                    <td className="px-6 py-3 text-slate-600">{entry.reason}</td>
                    <td className="px-6 py-3 text-xs text-slate-400">
                      {new Date(entry.createdAt).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      </div>

      {/* Promote Modal */}
      <Modal
        open={promoteOpen}
        onClose={() => setPromoteOpen(false)}
        title="Promote Verified User to ADMIN"
        description="Select an existing phone-verified user and specify an audit reason."
      >
        <div className="space-y-4">
          {feedbackError && <Alert variant="error">{feedbackError}</Alert>}

          <Select
            label="Eligible Verified User"
            value={selectedUserId}
            onChange={(e) => setSelectedUserId(e.target.value)}
            options={[
              { value: '', label: 'Select a verified user...' },
              ...eligibleCandidates.map((u) => ({
                value: u.id,
                label: `${u.fullName} (${u.email}) — ${u.role}`,
              })),
            ]}
          />

          <div className="space-y-2">
            <p className="text-sm font-medium text-slate-700">Authorised Permissions</p>
            <div className="grid gap-2 sm:grid-cols-2">
              {PERMISSION_LABELS.map((item) => (
                <label
                  key={item.key}
                  className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-700"
                >
                  <input
                    type="checkbox"
                    checked={permissions[item.key]}
                    onChange={(e) =>
                      setPermissions((prev) => ({
                        ...prev,
                        [item.key]: e.target.checked,
                      }))
                    }
                    className="h-4 w-4 rounded border-slate-300 text-[#0F766E]"
                  />
                  <span>{item.label}</span>
                </label>
              ))}
            </div>
          </div>

          <Input
            label="Authorised Regions (comma-separated)"
            value={regionsInput}
            onChange={(e) => setRegionsInput(e.target.value)}
            placeholder="ALL, Assam, Maharashtra"
          />

          <Input
            label="Audit Reason (Required)"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g., Appointed State Disaster Coordinator for Assam"
          />

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setPromoteOpen(false)}>
              Cancel
            </Button>
            <Button
              loading={promoteMutation.isPending}
              disabled={!selectedUserId || reason.trim().length < 5}
              onClick={() => promoteMutation.mutate()}
            >
              Confirm Promotion
            </Button>
          </div>
        </div>
      </Modal>

      {/* Edit Permissions Modal */}
      <Modal
        open={Boolean(editPermTarget)}
        onClose={() => setEditPermTarget(null)}
        title={`Edit Permissions: ${editPermTarget?.profile.fullName ?? ''}`}
      >
        <div className="space-y-4">
          {feedbackError && <Alert variant="error">{feedbackError}</Alert>}
          <div className="grid gap-2 sm:grid-cols-2">
            {PERMISSION_LABELS.map((item) => (
              <label
                key={item.key}
                className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-700"
              >
                <input
                  type="checkbox"
                  checked={permissions[item.key]}
                  onChange={(e) =>
                    setPermissions((prev) => ({
                      ...prev,
                      [item.key]: e.target.checked,
                    }))
                  }
                  className="h-4 w-4 rounded border-slate-300 text-[#0F766E]"
                />
                <span>{item.label}</span>
              </label>
            ))}
          </div>

          <Input
            label="Authorised Regions"
            value={regionsInput}
            onChange={(e) => setRegionsInput(e.target.value)}
          />

          <Input
            label="Audit Reason (Required)"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Reason for updating permissions"
          />

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setEditPermTarget(null)}>
              Cancel
            </Button>
            <Button
              loading={updatePermMutation.isPending}
              disabled={reason.trim().length < 5}
              onClick={() => updatePermMutation.mutate()}
            >
              Save Permissions
            </Button>
          </div>
        </div>
      </Modal>

      {/* Revoke Modal */}
      <Modal
        open={Boolean(revokeTarget)}
        onClose={() => setRevokeTarget(null)}
        title={`Revoke Administrator Access: ${revokeTarget?.profile.fullName ?? ''}`}
      >
        <div className="space-y-4">
          {feedbackError && <Alert variant="error">{feedbackError}</Alert>}
          <Alert variant="warning">
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 shrink-0" />
              <span>
                This will immediately revoke ADMIN privileges and record an immutable
                audit entry.
              </span>
            </div>
          </Alert>

          <Select
            label="Fallback Role"
            value={fallbackRole}
            onChange={(e) =>
              setFallbackRole(e.target.value as 'COMMON_USER' | 'NGO_ADMIN' | 'VOLUNTEER')
            }
            options={[
              { value: 'COMMON_USER', label: 'COMMON_USER (Citizen)' },
              { value: 'VOLUNTEER', label: 'VOLUNTEER' },
              { value: 'NGO_ADMIN', label: 'NGO_ADMIN' },
            ]}
          />

          <Input
            label="Audit Reason (Required)"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Reason for revoking ADMIN privileges"
          />

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setRevokeTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              loading={revokeMutation.isPending}
              disabled={reason.trim().length < 5}
              onClick={() => revokeMutation.mutate()}
            >
              Revoke ADMIN Role
            </Button>
          </div>
        </div>
      </Modal>
    </DashboardLayout>
  );
}
