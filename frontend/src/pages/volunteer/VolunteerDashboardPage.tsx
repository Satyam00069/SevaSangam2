import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  ClipboardCheck,
  Clock,
  HeartHandshake,
  MapPin,
  Power,
} from 'lucide-react';
import { Alert } from '../../components/ui/Alert';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardContent, CardHeader } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { useRealtimeSync } from '../../hooks/useRealtimeSync';
import { DashboardLayout, type NavItem } from '../../layouts/DashboardLayout';
import {
  phase6And7Service,
  type VolunteerTaskAssignment,
} from '../../services/phase6And7Service';
import { getPriorityBadgeVariant } from '../../utils/operationsConstants';

const VOLUNTEER_NAV: NavItem[] = [
  { to: '/volunteer/dashboard', label: 'Field Assignments', icon: HeartHandshake },
  { to: '/map', label: 'Live Disaster Map', icon: MapPin },
];

export function VolunteerDashboardPage() {
  const queryClient = useQueryClient();
  useRealtimeSync([['volunteer', 'dashboard']]);

  const [reportTarget, setReportTarget] = useState<VolunteerTaskAssignment | null>(null);
  const [completionReport, setCompletionReport] = useState('');
  const [progressNotes, setProgressNotes] = useState('');

  const dashQuery = useQuery({
    queryKey: ['volunteer', 'dashboard'],
    queryFn: () => phase6And7Service.getVolunteerDashboard(),
  });

  const availabilityMutation = useMutation({
    mutationFn: (nextAvailable: boolean) =>
      phase6And7Service.setVolunteerAvailability(nextAvailable),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['volunteer', 'dashboard'] });
    },
  });

  const taskMutation = useMutation({
    mutationFn: (vars: {
      id: string;
      status: 'ACCEPTED' | 'DECLINED' | 'IN_PROGRESS' | 'COMPLETED';
      progressNotes?: string;
      completionReport?: string;
    }) =>
      phase6And7Service.updateVolunteerTask(vars.id, {
        status: vars.status,
        progressNotes: vars.progressNotes,
        completionReport: vars.completionReport,
      }),
    onSuccess: () => {
      setReportTarget(null);
      setCompletionReport('');
      setProgressNotes('');
      queryClient.invalidateQueries({ queryKey: ['volunteer', 'dashboard'] });
    },
  });

  const profile = dashQuery.data?.profile;
  const tasks = dashQuery.data?.tasks ?? [];
  const activeTasks = tasks.filter((t) => !['COMPLETED', 'DECLINED'].includes(t.status));
  const historyTasks = tasks.filter((t) => ['COMPLETED', 'DECLINED'].includes(t.status));

  return (
    <DashboardLayout navItems={VOLUNTEER_NAV} sectionTitle="Volunteer Portal">
      <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="font-heading text-2xl font-bold text-slate-900">
              Volunteer Field Workspace
            </h1>
            <p className="text-sm text-slate-600">
              {profile
                ? `Service Area: ${profile.serviceArea} • Coordinator NGO: ${
                    profile.ngoName ?? 'Independent / Unassigned'
                  }`
                : 'Loading volunteer profile...'}
            </p>
          </div>
          {profile && (
            <Button
              variant={profile.isAvailable ? 'primary' : 'outline'}
              loading={availabilityMutation.isPending}
              onClick={() => availabilityMutation.mutate(!profile.isAvailable)}
            >
              <Power className="h-4 w-4" />
              {profile.isAvailable ? 'Available for Dispatch' : 'Marked Unavailable'}
            </Button>
          )}
        </div>

        {dashQuery.isError && (
          <Alert variant="error">{(dashQuery.error as Error).message}</Alert>
        )}

        {profile && (
          <div className="flex flex-wrap gap-2">
            {profile.skills.map((s) => (
              <Badge key={s} variant="primary">
                {s}
              </Badge>
            ))}
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-3">
          {/* Assigned Tasks */}
          <Card className="lg:col-span-2">
            <CardHeader className="flex items-center gap-2">
              <ClipboardCheck className="h-4 w-4 text-[#0F766E]" />
              <h2 className="font-heading text-base font-bold text-slate-900">
                Assigned Tasks ({activeTasks.length})
              </h2>
            </CardHeader>
            <CardContent className="divide-y divide-slate-100 p-0">
              {activeTasks.length === 0 ? (
                <p className="p-6 text-sm text-slate-500">
                  No active tasks assigned yet.
                </p>
              ) : (
                activeTasks.map((task) => (
                  <div key={task.id} className="space-y-3 p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-mono text-xs font-semibold text-slate-500">
                          {task.requestReferenceCode ?? task.requestId.slice(0, 8)}
                        </span>
                        <h3 className="font-semibold text-slate-900">
                          {task.requestLocation ?? 'Field Location'}
                        </h3>
                      </div>
                      <Badge variant={task.status === 'IN_PROGRESS' ? 'primary' : 'warning'}>
                        {task.status}
                      </Badge>
                    </div>
                    {task.requestDescription && (
                      <p className="text-sm text-slate-600">{task.requestDescription}</p>
                    )}
                    <p className="text-xs text-slate-500">
                      Coordinator NGO: {task.ngoName ?? 'Relief Partner'}
                    </p>

                    <div className="flex flex-wrap gap-2">
                      {task.status === 'ASSIGNED' && (
                        <>
                          <Button
                            size="sm"
                            onClick={() =>
                              taskMutation.mutate({ id: task.id, status: 'ACCEPTED' })
                            }
                          >
                            Accept Assignment
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              taskMutation.mutate({ id: task.id, status: 'DECLINED' })
                            }
                          >
                            Decline
                          </Button>
                        </>
                      )}
                      {task.status === 'ACCEPTED' && (
                        <Button
                          size="sm"
                          onClick={() =>
                            taskMutation.mutate({
                              id: task.id,
                              status: 'IN_PROGRESS',
                              progressNotes: 'En route to location',
                            })
                          }
                        >
                          Start Field Work
                        </Button>
                      )}
                      {['ACCEPTED', 'IN_PROGRESS'].includes(task.status) && (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => setReportTarget(task)}
                        >
                          <CheckCircle2 className="h-4 w-4" />
                          Submit Completion Report
                        </Button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          {/* Opportunities & History */}
          <div className="space-y-6">
            <Card>
              <CardHeader>
                <h2 className="font-heading text-base font-bold text-slate-900">
                  Available Opportunities
                </h2>
              </CardHeader>
              <CardContent className="space-y-2.5">
                {(dashQuery.data?.opportunities.length ?? 0) === 0 ? (
                  <p className="text-xs text-slate-500">No unassigned requests right now.</p>
                ) : (
                  dashQuery.data?.opportunities.slice(0, 5).map((opp) => (
                    <div
                      key={opp.requestId}
                      className="flex items-center justify-between rounded-lg bg-slate-50 p-2.5 text-xs"
                    >
                      <div>
                        <p className="font-semibold text-slate-800">{opp.location}</p>
                        <p className="text-slate-500">{opp.disasterType}</p>
                      </div>
                      <Badge variant={getPriorityBadgeVariant(opp.priority)}>
                        {opp.priority}
                      </Badge>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-[#0F766E]" />
                <h2 className="font-heading text-base font-bold text-slate-900">
                  Activity History ({historyTasks.length})
                </h2>
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                {historyTasks.length === 0 ? (
                  <p className="text-slate-500">No completed tasks yet.</p>
                ) : (
                  historyTasks.map((t) => (
                    <div key={t.id} className="rounded border border-slate-100 p-2.5">
                      <p className="font-semibold text-slate-800">
                        {t.requestReferenceCode ?? t.requestId.slice(0, 8)} — {t.status}
                      </p>
                      {t.completionReport && (
                        <p className="mt-1 text-slate-600">{t.completionReport}</p>
                      )}
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      </div>

      <Modal
        open={Boolean(reportTarget)}
        onClose={() => setReportTarget(null)}
        title="Submit Completion Report"
      >
        <div className="space-y-4">
          <Input
            label="Progress Summary"
            value={progressNotes}
            onChange={(e) => setProgressNotes(e.target.value)}
            placeholder="Items delivered or assistance rendered"
          />
          <Input
            label="Completion Report"
            value={completionReport}
            onChange={(e) => setCompletionReport(e.target.value)}
            placeholder="Outcome, remaining needs, handover details"
          />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setReportTarget(null)}>
              Cancel
            </Button>
            <Button
              loading={taskMutation.isPending}
              disabled={completionReport.trim().length < 3}
              onClick={() =>
                taskMutation.mutate({
                  id: reportTarget!.id,
                  status: 'COMPLETED',
                  progressNotes,
                  completionReport,
                })
              }
            >
              Mark Completed
            </Button>
          </div>
        </div>
      </Modal>
    </DashboardLayout>
  );
}
