import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  Activity,
  Building2,
  FileText,
  ShieldCheck,
  UserCheck,
  Users,
} from 'lucide-react';
import { Alert } from '../../components/ui/Alert';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardContent, CardHeader } from '../../components/ui/Card';
import { DashboardLayout } from '../../layouts/DashboardLayout';
import { masterAdminService } from '../../services/masterAdminService';
import { MASTER_ADMIN_NAV } from './masterAdminNav';

export function MasterAdminDashboardPage() {
  const overviewQuery = useQuery({
    queryKey: ['master-admin', 'overview'],
    queryFn: () => masterAdminService.getOverview(),
  });

  const logsQuery = useQuery({
    queryKey: ['master-admin', 'audit-logs', 'recent'],
    queryFn: () => masterAdminService.listAuditLogs({ limit: 5 }),
  });

  const stats = overviewQuery.data?.stats;
  const health = overviewQuery.data?.systemHealth;

  return (
    <DashboardLayout
      navItems={MASTER_ADMIN_NAV}
      sectionTitle="Master Governance"
    >
      <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="font-heading text-2xl font-bold text-slate-900">
              Master Admin Command Center
            </h1>
            <p className="text-sm text-slate-600">
              Authoritative platform governance, administrator privileges, and security audit
              oversight.
            </p>
          </div>
          <div className="flex gap-2">
            <Link to="/master-admin/administrators">
              <Button>
                <ShieldCheck className="h-4 w-4" />
                Manage Administrators
              </Button>
            </Link>
          </div>
        </div>

        {overviewQuery.isError && (
          <Alert variant="error" title="Unable to load platform overview">
            {(overviewQuery.error as Error).message}
          </Alert>
        )}

        {/* Real DB Metrics */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardContent className="flex items-center justify-between p-5">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Total Registered Users
                </p>
                <p className="mt-1 font-heading text-2xl font-bold text-slate-900">
                  {overviewQuery.isLoading ? '—' : stats?.totalUsers ?? 0}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {stats?.verifiedUsers ?? 0} phone-verified
                </p>
              </div>
              <Users className="h-8 w-8 text-[#0F766E]" />
            </CardContent>
          </Card>

          <Card>
            <CardContent className="flex items-center justify-between p-5">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Active Administrators
                </p>
                <p className="mt-1 font-heading text-2xl font-bold text-slate-900">
                  {overviewQuery.isLoading ? '—' : stats?.activeAdmins ?? 0}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  1 locked Master Admin
                </p>
              </div>
              <UserCheck className="h-8 w-8 text-[#0F766E]" />
            </CardContent>
          </Card>

          <Card>
            <CardContent className="flex items-center justify-between p-5">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  NGOs & Volunteers
                </p>
                <p className="mt-1 font-heading text-2xl font-bold text-slate-900">
                  {overviewQuery.isLoading
                    ? '—'
                    : (stats?.verifiedNgos ?? 0) + (stats?.volunteers ?? 0)}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {stats?.pendingNgos ?? 0} pending NGO verification
                </p>
              </div>
              <Building2 className="h-8 w-8 text-[#0F766E]" />
            </CardContent>
          </Card>

          <Card>
            <CardContent className="flex items-center justify-between p-5">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Immutable Audit Events
                </p>
                <p className="mt-1 font-heading text-2xl font-bold text-slate-900">
                  {overviewQuery.isLoading ? '—' : stats?.totalAuditEvents ?? 0}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {stats?.activeDisasters ?? 0} active disasters
                </p>
              </div>
              <FileText className="h-8 w-8 text-[#0F766E]" />
            </CardContent>
          </Card>
        </div>

        <div className="grid gap-6 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardHeader className="flex items-center justify-between">
              <div>
                <h2 className="font-heading text-base font-bold text-slate-900">
                  Recent Security & Governance Events
                </h2>
                <p className="text-xs text-slate-500">
                  Live immutable trail from audit_logs
                </p>
              </div>
              <Link
                to="/master-admin/audit-logs"
                className="text-xs font-semibold text-[#0F766E] hover:underline"
              >
                View all logs
              </Link>
            </CardHeader>
            <CardContent className="divide-y divide-slate-100 p-0">
              {logsQuery.isLoading && (
                <p className="p-6 text-sm text-slate-500">Loading audit events...</p>
              )}
              {!logsQuery.isLoading && (logsQuery.data?.logs.length ?? 0) === 0 && (
                <p className="p-6 text-sm text-slate-500">No audit events recorded yet.</p>
              )}
              {logsQuery.data?.logs.map((log) => (
                <div
                  key={log.id}
                  className="flex items-center justify-between gap-4 px-6 py-3.5 text-sm"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <Badge variant="primary">{log.action}</Badge>
                      <span className="truncate font-medium text-slate-800">
                        {log.actorName || log.actorRole || 'System'}
                      </span>
                    </div>
                    {log.reason && (
                      <p className="mt-1 truncate text-xs text-slate-500">{log.reason}</p>
                    )}
                  </div>
                  <span className="shrink-0 text-xs text-slate-400">
                    {new Date(log.createdAt).toLocaleString()}
                  </span>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <h2 className="font-heading text-base font-bold text-slate-900">
                System Health & Security
              </h2>
            </CardHeader>
            <CardContent className="space-y-4 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-slate-600">API Gateway</span>
                <Badge variant="success">
                  <Activity className="mr-1 h-3 w-3" />
                  {health?.apiStatus ?? 'CHECKING'}
                </Badge>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-600">Master Admin Lock</span>
                <Badge variant="dark">SINGLETON ACTIVE</Badge>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-600">Role Escalation Guard</span>
                <Badge variant="success">ENFORCED</Badge>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-600">API Uptime</span>
                <span className="font-mono text-xs text-slate-700">
                  {health ? `${health.uptimeSeconds}s` : '—'}
                </span>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </DashboardLayout>
  );
}
