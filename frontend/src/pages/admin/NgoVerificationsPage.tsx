import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, CheckCircle2, LayoutDashboard, ShieldCheck, XCircle } from 'lucide-react';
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
import { ngoService } from '../../services/ngoService';
import type { Ngo, NgoVerificationStatus } from '../../types/operations';
import { getNgoStatusBadgeVariant } from '../../utils/operationsConstants';
import { MASTER_ADMIN_NAV } from '../master-admin/masterAdminNav';

const ADMIN_NAV: NavItem[] = [
  { to: '/admin/dashboard', label: 'Operations Overview', icon: LayoutDashboard },
  { to: '/admin/ngos', label: 'NGO Verifications', icon: Building2 },
];

export function NgoVerificationsPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState<NgoVerificationStatus | ''>('');
  const [reviewTarget, setReviewTarget] = useState<Ngo | null>(null);
  const [decision, setDecision] = useState<'VERIFIED' | 'UNDER_REVIEW' | 'REJECTED' | 'SUSPENDED'>('VERIFIED');
  const [reviewNotes, setReviewNotes] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const ngosQuery = useQuery({
    queryKey: ['admin', 'ngo-verifications', statusFilter],
    queryFn: () => ngoService.listForVerification(statusFilter),
  });

  const verifyMutation = useMutation({
    mutationFn: () =>
      ngoService.verifyNgo(reviewTarget!.id, {
        status: decision,
        reviewNotes,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'ngo-verifications'] });
      queryClient.invalidateQueries({ queryKey: ['master-admin'] });
      setReviewTarget(null);
      setReviewNotes('');
      setErrorMsg(null);
    },
    onError: (err) => {
      setErrorMsg(err instanceof ApiError ? err.message : 'Unable to update NGO verification');
    },
  });

  const navItems = user?.role === 'MASTER_ADMIN' ? MASTER_ADMIN_NAV : ADMIN_NAV;

  return (
    <DashboardLayout navItems={navItems} sectionTitle="NGO Verification">
      <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="font-heading text-2xl font-bold text-slate-900">
              NGO Verification & Onboarding Review
            </h1>
            <p className="text-sm text-slate-600">
              Review registration credentials and approve verified NGOs to unlock
              operational request handling.
            </p>
          </div>
          <div className="w-full sm:w-56">
            <Select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as NgoVerificationStatus | '')}
              options={[
                { value: '', label: 'All Statuses' },
                { value: 'PENDING', label: 'Pending' },
                { value: 'UNDER_REVIEW', label: 'Under Review' },
                { value: 'VERIFIED', label: 'Verified' },
                { value: 'REJECTED', label: 'Rejected' },
                { value: 'SUSPENDED', label: 'Suspended' },
              ]}
            />
          </div>
        </div>

        <Card>
          <CardHeader>
            <h2 className="font-heading text-sm font-bold text-slate-900">
              Organisations ({ngosQuery.data?.ngos.length ?? 0})
            </h2>
          </CardHeader>
          <CardContent className="divide-y divide-slate-100 p-0">
            {(ngosQuery.data?.ngos.length ?? 0) === 0 && (
              <p className="p-6 text-sm text-slate-500">No NGO applications found.</p>
            )}
            {ngosQuery.data?.ngos.map((ngo) => (
              <div
                key={ngo.id}
                className="flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-slate-900">
                      {ngo.organisationName}
                    </span>
                    <Badge variant={getNgoStatusBadgeVariant(ngo.verificationStatus)}>
                      {ngo.verificationStatus}
                    </Badge>
                  </div>
                  <p className="text-xs text-slate-600">
                    Reg #: {ngo.registrationNumber} • Contact: {ngo.contactPerson} (
                    {ngo.countryCode}
                    {ngo.phoneNumber})
                  </p>
                  <p className="text-xs text-slate-500">
                    Regions: {ngo.operationalRegions.join(', ')}
                  </p>
                </div>

                <div className="flex gap-2">
                  <Button
                    size="sm"
                    onClick={() => {
                      setErrorMsg(null);
                      setDecision('VERIFIED');
                      setReviewNotes('');
                      setReviewTarget(ngo);
                    }}
                  >
                    <ShieldCheck className="h-4 w-4" />
                    Review
                  </Button>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      <Modal
        open={Boolean(reviewTarget)}
        onClose={() => setReviewTarget(null)}
        title={`Review NGO: ${reviewTarget?.organisationName ?? ''}`}
      >
        <div className="space-y-4">
          {errorMsg && <Alert variant="error">{errorMsg}</Alert>}
          <Select
            label="Verification Decision"
            value={decision}
            onChange={(e) =>
              setDecision(
                e.target.value as 'VERIFIED' | 'UNDER_REVIEW' | 'REJECTED' | 'SUSPENDED'
              )
            }
            options={[
              { value: 'VERIFIED', label: 'VERIFIED — Grant NGO_ADMIN permissions' },
              { value: 'UNDER_REVIEW', label: 'UNDER_REVIEW — Hold for inspection' },
              { value: 'REJECTED', label: 'REJECTED — Decline application' },
              { value: 'SUSPENDED', label: 'SUSPENDED — Revoke operational access' },
            ]}
          />
          <Input
            label="Review Notes (Required)"
            value={reviewNotes}
            onChange={(e) => setReviewNotes(e.target.value)}
            placeholder="Document verification checks completed"
          />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setReviewTarget(null)}>
              Cancel
            </Button>
            <Button
              variant={decision === 'VERIFIED' ? 'primary' : 'danger'}
              loading={verifyMutation.isPending}
              disabled={reviewNotes.trim().length < 5}
              onClick={() => verifyMutation.mutate()}
            >
              {decision === 'VERIFIED' ? (
                <CheckCircle2 className="h-4 w-4" />
              ) : (
                <XCircle className="h-4 w-4" />
              )}
              Save Decision
            </Button>
          </div>
        </div>
      </Modal>
    </DashboardLayout>
  );
}
