import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Alert } from '../../components/ui/Alert';
import { Badge } from '../../components/ui/Badge';
import { Card, CardContent, CardHeader } from '../../components/ui/Card';
import { Select } from '../../components/ui/Select';
import { DashboardLayout } from '../../layouts/DashboardLayout';
import { masterAdminService } from '../../services/masterAdminService';
import { MASTER_ADMIN_NAV } from './masterAdminNav';

export function AuditLogsPage() {
  const [actionFilter, setActionFilter] = useState('');

  const logsQuery = useQuery({
    queryKey: ['master-admin', 'audit-logs', actionFilter],
    queryFn: () =>
      masterAdminService.listAuditLogs({
        action: actionFilter || undefined,
        limit: 100,
      }),
  });

  return (
    <DashboardLayout navItems={MASTER_ADMIN_NAV} sectionTitle="Master Governance">
      <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="font-heading text-2xl font-bold text-slate-900">
              Immutable Audit Logs
            </h1>
            <p className="text-sm text-slate-600">
              Tamper-resistant record of logins, registrations, administrator
              promotions, revocations, and permission changes.
            </p>
          </div>
          <div className="w-full sm:w-64">
            <Select
              value={actionFilter}
              onChange={(e) => setActionFilter(e.target.value)}
              options={[
                { value: '', label: 'All Audit Actions' },
                { value: 'MASTER_ADMIN_BOOTSTRAPPED', label: 'Master Admin Bootstrapped' },
                { value: 'ADMIN_PROMOTED', label: 'Admin Promoted' },
                { value: 'ADMIN_REVOKED', label: 'Admin Revoked' },
                { value: 'ADMIN_PERMISSIONS_UPDATED', label: 'Permissions Updated' },
                { value: 'USER_REGISTERED', label: 'User Registered' },
                { value: 'USER_LOGIN', label: 'User Login' },
              ]}
            />
          </div>
        </div>

        {logsQuery.isError && (
          <Alert variant="error">{(logsQuery.error as Error).message}</Alert>
        )}

        <Card>
          <CardHeader>
            <h2 className="font-heading text-sm font-bold text-slate-900">
              Recorded Events ({logsQuery.data?.logs.length ?? 0})
            </h2>
          </CardHeader>
          <CardContent className="overflow-x-auto p-0">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-6 py-3">Timestamp</th>
                  <th className="px-6 py-3">Action</th>
                  <th className="px-6 py-3">Actor</th>
                  <th className="px-6 py-3">Target</th>
                  <th className="px-6 py-3">Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {logsQuery.isLoading && (
                  <tr>
                    <td colSpan={5} className="px-6 py-6 text-center text-slate-500">
                      Loading audit logs...
                    </td>
                  </tr>
                )}
                {!logsQuery.isLoading && (logsQuery.data?.logs.length ?? 0) === 0 && (
                  <tr>
                    <td colSpan={5} className="px-6 py-6 text-center text-slate-500">
                      No audit events match this filter.
                    </td>
                  </tr>
                )}
                {logsQuery.data?.logs.map((log) => (
                  <tr key={log.id}>
                    <td className="px-6 py-3.5 text-xs text-slate-500">
                      {new Date(log.createdAt).toLocaleString()}
                    </td>
                    <td className="px-6 py-3.5">
                      <Badge
                        variant={
                          log.action.includes('REVOKED')
                            ? 'danger'
                            : log.action.includes('ADMIN')
                              ? 'dark'
                              : 'primary'
                        }
                      >
                        {log.action}
                      </Badge>
                    </td>
                    <td className="px-6 py-3.5">
                      <span className="font-medium text-slate-900">
                        {log.actorName || 'System'}
                      </span>
                      {log.actorRole && (
                        <span className="ml-1.5 text-xs text-slate-500">
                          ({log.actorRole})
                        </span>
                      )}
                    </td>
                    <td className="px-6 py-3.5 font-mono text-xs text-slate-600">
                      {log.targetType}:{log.targetId.slice(0, 8)}
                    </td>
                    <td className="px-6 py-3.5 text-slate-600">{log.reason || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      </div>
    </DashboardLayout>
  );
}
