import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Search, ShieldPlus } from 'lucide-react';
import { Alert } from '../../components/ui/Alert';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardContent, CardHeader } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { DashboardLayout } from '../../layouts/DashboardLayout';
import { masterAdminService } from '../../services/masterAdminService';
import type { UserRole } from '../../types/auth';
import { ROLE_LABELS } from '../../utils/constants';
import { MASTER_ADMIN_NAV } from './masterAdminNav';

export function UsersDirectoryPage() {
  const [searchTerm, setSearchTerm] = useState('');
  const [roleFilter, setRoleFilter] = useState<UserRole | ''>('');

  const usersQuery = useQuery({
    queryKey: ['master-admin', 'users', searchTerm, roleFilter],
    queryFn: () =>
      masterAdminService.listUsers({
        q: searchTerm,
        role: roleFilter,
      }),
  });

  return (
    <DashboardLayout navItems={MASTER_ADMIN_NAV} sectionTitle="Master Governance">
      <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="font-heading text-2xl font-bold text-slate-900">
              Platform User Directory
            </h1>
            <p className="text-sm text-slate-600">
              Search verified citizens, volunteers, NGO administrators, and platform
              admins.
            </p>
          </div>
          <Link to="/master-admin/administrators">
            <Button variant="secondary">
              <ShieldPlus className="h-4 w-4" />
              Promote Administrator
            </Button>
          </Link>
        </div>

        <Card>
          <CardContent className="grid gap-4 p-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <Input
                placeholder="Search by name, phone number, or email..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
            <Select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value as UserRole | '')}
              options={[
                { value: '', label: 'All Roles' },
                { value: 'MASTER_ADMIN', label: 'Master Admin' },
                { value: 'ADMIN', label: 'Admin' },
                { value: 'NGO_ADMIN', label: 'NGO Admin' },
                { value: 'VOLUNTEER', label: 'Volunteer' },
                { value: 'COMMON_USER', label: 'Common User' },
              ]}
            />
          </CardContent>
        </Card>

        {usersQuery.isError && (
          <Alert variant="error">{(usersQuery.error as Error).message}</Alert>
        )}

        <Card>
          <CardHeader className="flex items-center justify-between">
            <span className="font-heading text-sm font-bold text-slate-900">
              Registered Accounts ({usersQuery.data?.users.length ?? 0})
            </span>
            <Search className="h-4 w-4 text-slate-400" />
          </CardHeader>
          <CardContent className="overflow-x-auto p-0">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-6 py-3">User</th>
                  <th className="px-6 py-3">Phone</th>
                  <th className="px-6 py-3">Role</th>
                  <th className="px-6 py-3">Verification</th>
                  <th className="px-6 py-3">Location</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {usersQuery.isLoading && (
                  <tr>
                    <td colSpan={5} className="px-6 py-6 text-center text-slate-500">
                      Loading users...
                    </td>
                  </tr>
                )}
                {!usersQuery.isLoading && (usersQuery.data?.users.length ?? 0) === 0 && (
                  <tr>
                    <td colSpan={5} className="px-6 py-6 text-center text-slate-500">
                      No matching user accounts found.
                    </td>
                  </tr>
                )}
                {usersQuery.data?.users.map((u) => (
                  <tr key={u.id}>
                    <td className="px-6 py-3.5">
                      <p className="font-semibold text-slate-900">{u.fullName}</p>
                      <p className="text-xs text-slate-500">{u.email}</p>
                    </td>
                    <td className="px-6 py-3.5 font-mono text-xs text-slate-700">
                      {u.phoneE164 || '—'}
                    </td>
                    <td className="px-6 py-3.5">
                      <Badge
                        variant={
                          u.role === 'MASTER_ADMIN'
                            ? 'dark'
                            : u.role === 'ADMIN'
                              ? 'primary'
                              : 'default'
                        }
                      >
                        {ROLE_LABELS[u.role]}
                      </Badge>
                    </td>
                    <td className="px-6 py-3.5">
                      <Badge variant={u.isEmailVerified ? 'success' : 'warning'}>
                        {u.isEmailVerified ? 'Verified' : 'Unverified'}
                      </Badge>
                    </td>
                    <td className="px-6 py-3.5 text-slate-600">
                      {u.locationText || '—'}
                    </td>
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
