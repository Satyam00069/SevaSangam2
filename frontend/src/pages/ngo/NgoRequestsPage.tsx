import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  MessageSquare,
  Send,
  Sparkles,
  UserPlus,
  XCircle,
} from 'lucide-react';
import { Alert } from '../../components/ui/Alert';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardContent, CardHeader } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { Select } from '../../components/ui/Select';
import { useRealtimeSync } from '../../hooks/useRealtimeSync';
import { DashboardLayout } from '../../layouts/DashboardLayout';
import { ApiError } from '../../services/apiClient';
import {
  aiService,
  type DuplicateCandidate,
  type RequestAiAnalysis,
} from '../../services/aiService';
import { ngoService } from '../../services/ngoService';
import { requestService } from '../../services/requestService';
import type {
  AssistanceCategory,
  NgoRequestListItem,
  PriorityLevel,
  RequestDetailView,
} from '../../types/operations';
import {
  ASSISTANCE_CATEGORY_OPTIONS,
  formatCategoryLabel,
  formatDisasterLabel,
  getPriorityBadgeVariant,
  getStatusBadgeVariant,
} from '../../utils/operationsConstants';
import { NGO_NAV } from './NgoDashboardPage';

export function NgoRequestsPage() {
  const queryClient = useQueryClient();

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<AssistanceCategory | ''>('');
  const [priorityFilter, setPriorityFilter] = useState<PriorityLevel | ''>('');
  const [regionFilter, setRegionFilter] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);

  const [rejectTarget, setRejectTarget] = useState<NgoRequestListItem | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  const [progressTarget, setProgressTarget] = useState<NgoRequestListItem | null>(null);
  const [progressStatus, setProgressStatus] = useState<'IN_PROGRESS' | 'RESOLVED' | 'COMPLETED'>('IN_PROGRESS');
  const [progressNote, setProgressNote] = useState('');

  const [volunteerTarget, setVolunteerTarget] = useState<NgoRequestListItem | null>(null);
  const [selectedVolunteerUserId, setSelectedVolunteerUserId] = useState('');

  const [chatRequestId, setChatRequestId] = useState<string | null>(null);
  const [messageInput, setMessageInput] = useState('');

  const [aiTarget, setAiTarget] = useState<NgoRequestListItem | null>(null);
  const [aiData, setAiData] = useState<{
    analysis: RequestAiAnalysis;
    duplicates: DuplicateCandidate[];
  } | null>(null);
  const [humanPriority, setHumanPriority] = useState<PriorityLevel>('HIGH');

  useRealtimeSync([['ngo', 'requests']]);

  const requestsQuery = useQuery({
    queryKey: ['ngo', 'requests', search, categoryFilter, priorityFilter, regionFilter],
    queryFn: () =>
      ngoService.listOperationalRequests({
        q: search || undefined,
        category: categoryFilter,
        priority: priorityFilter,
        region: regionFilter || undefined,
      }),
  });

  const volunteersQuery = useQuery({
    queryKey: ['ngo', 'volunteers'],
    queryFn: () => ngoService.listVolunteers(),
    enabled: Boolean(volunteerTarget),
  });

  const chatDetailQuery = useQuery<RequestDetailView>({
    queryKey: ['ngo', 'request-detail', chatRequestId],
    queryFn: () => requestService.getDetail(chatRequestId!),
    enabled: Boolean(chatRequestId),
  });

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['ngo'] });
  };

  const acceptMutation = useMutation({
    mutationFn: (requestId: string) =>
      ngoService.acceptRequest(requestId, 'Accepted by NGO operations team'),
    onSuccess: () => {
      setActionError(null);
      invalidate();
    },
    onError: (err) => {
      setActionError(err instanceof ApiError ? err.message : 'Unable to accept request');
      invalidate();
    },
  });

  const rejectMutation = useMutation({
    mutationFn: () => ngoService.rejectRequest(rejectTarget!.request.id, rejectReason),
    onSuccess: () => {
      setRejectTarget(null);
      setRejectReason('');
      setActionError(null);
      invalidate();
    },
    onError: (err) => {
      setActionError(err instanceof ApiError ? err.message : 'Unable to reject request');
    },
  });

  const progressMutation = useMutation({
    mutationFn: () =>
      ngoService.updateProgress(progressTarget!.request.id, {
        status: progressStatus,
        note: progressNote,
      }),
    onSuccess: () => {
      setProgressTarget(null);
      setProgressNote('');
      setActionError(null);
      invalidate();
    },
    onError: (err) => {
      setActionError(err instanceof ApiError ? err.message : 'Unable to update progress');
    },
  });

  const assignVolMutation = useMutation({
    mutationFn: () =>
      ngoService.assignVolunteer(volunteerTarget!.request.id, selectedVolunteerUserId),
    onSuccess: () => {
      setVolunteerTarget(null);
      setSelectedVolunteerUserId('');
      setActionError(null);
      invalidate();
    },
    onError: (err) => {
      setActionError(err instanceof ApiError ? err.message : 'Unable to assign volunteer');
    },
  });

  const sendMessageMutation = useMutation({
    mutationFn: () => requestService.postMessage(chatRequestId!, messageInput.trim()),
    onSuccess: () => {
      setMessageInput('');
      queryClient.invalidateQueries({ queryKey: ['ngo', 'request-detail', chatRequestId] });
    },
  });

  const aiClassifyMutation = useMutation({
    mutationFn: (item: NgoRequestListItem) =>
      aiService.classifyRequest({
        requestId: item.request.id,
        text: item.request.description,
      }),
    onSuccess: (data) => {
      setAiData(data);
      setHumanPriority(data.analysis.recommendedPriority);
    },
  });

  const humanReviewMutation = useMutation({
    mutationFn: () => aiService.submitHumanReview(aiTarget!.request.id, humanPriority),
    onSuccess: () => {
      setAiTarget(null);
      setAiData(null);
      invalidate();
    },
  });

  return (
    <DashboardLayout navItems={NGO_NAV} sectionTitle="NGO Operations">
      <div className="space-y-6">
        <div>
          <h1 className="font-heading text-2xl font-bold text-slate-900">
            Request Coordination Queue
          </h1>
          <p className="text-sm text-slate-600">
            Accept incoming disaster requests atomically, dispatch volunteers, update
            field progress, and communicate with affected citizens.
          </p>
        </div>

        {actionError && <Alert variant="error">{actionError}</Alert>}

        {/* Filters */}
        <Card>
          <CardContent className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
            <Input
              placeholder="Search reference or description..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <Input
              placeholder="Filter by city / district..."
              value={regionFilter}
              onChange={(e) => setRegionFilter(e.target.value)}
            />
            <Select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as AssistanceCategory | '')}
              options={[
                { value: '', label: 'All Categories' },
                ...ASSISTANCE_CATEGORY_OPTIONS,
              ]}
            />
            <Select
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value as PriorityLevel | '')}
              options={[
                { value: '', label: 'All Priorities' },
                { value: 'CRITICAL', label: 'Critical' },
                { value: 'HIGH', label: 'High' },
                { value: 'MEDIUM', label: 'Medium' },
                { value: 'LOW', label: 'Low' },
                { value: 'UNKNOWN', label: 'Unclassified' },
              ]}
            />
          </CardContent>
        </Card>

        {requestsQuery.isError && (
          <Alert variant="error">{(requestsQuery.error as Error).message}</Alert>
        )}

        <div className="space-y-4">
          {(requestsQuery.data?.requests.length ?? 0) === 0 && !requestsQuery.isLoading && (
            <Card>
              <CardContent className="p-8 text-center text-sm text-slate-500">
                No requests match your current filters.
              </CardContent>
            </Card>
          )}

          {requestsQuery.data?.requests.map((item) => {
            const { request, assignment, claimedByMyNgo, claimedByOtherNgo } = item;
            const canAccept =
              !assignment &&
              ['PENDING', 'UNDER_REVIEW', 'VERIFIED'].includes(request.status);

            return (
              <Card key={request.id}>
                <CardHeader className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-slate-500">
                        {request.referenceCode}
                      </span>
                      <Badge variant={getStatusBadgeVariant(request.status)}>
                        {request.status}
                      </Badge>
                      <Badge variant={getPriorityBadgeVariant(request.priority)}>
                        {request.priority}
                      </Badge>
                    </div>
                    <h2 className="mt-1 font-heading text-lg font-bold text-slate-900">
                      {formatDisasterLabel(request.disasterType)} • {request.manualLocation}
                    </h2>
                  </div>

                  {claimedByOtherNgo && (
                    <Badge variant="warning">
                      Already claimed by {assignment?.ngoName ?? 'another NGO'}
                    </Badge>
                  )}
                  {claimedByMyNgo && (
                    <Badge variant="success">Assigned to Your Organisation</Badge>
                  )}
                </CardHeader>

                <CardContent className="space-y-4">
                  <p className="text-sm text-slate-700">{request.description}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {request.categories.map((c) => (
                      <Badge key={c} variant="primary">
                        {formatCategoryLabel(c)}
                      </Badge>
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-4 text-xs text-slate-500">
                    <span>Affected: {request.affectedPeopleCount}</span>
                    {request.landmark && <span>Landmark: {request.landmark}</span>}
                    <span>
                      Submitted: {new Date(request.createdAt).toLocaleString()}
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setAiTarget(item);
                        setAiData(null);
                        aiClassifyMutation.mutate(item);
                      }}
                    >
                      <Sparkles className="h-4 w-4 text-[#0F766E]" />
                      AI Triage & Duplicates
                    </Button>
                    {canAccept && (
                      <>
                        <Button
                          size="sm"
                          loading={acceptMutation.isPending}
                          onClick={() => acceptMutation.mutate(request.id)}
                        >
                          <CheckCircle2 className="h-4 w-4" />
                          Accept Request
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setRejectTarget(item)}
                        >
                          <XCircle className="h-4 w-4" />
                          Reject
                        </Button>
                      </>
                    )}

                    {claimedByMyNgo && (
                      <>
                        <Button
                          size="sm"
                          onClick={() => {
                            setProgressTarget(item);
                            setProgressStatus('IN_PROGRESS');
                          }}
                        >
                          Update Progress / Complete
                        </Button>
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => setVolunteerTarget(item)}
                        >
                          <UserPlus className="h-4 w-4" />
                          Assign Volunteer
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setChatRequestId(request.id)}
                        >
                          <MessageSquare className="h-4 w-4" />
                          Message Requester
                        </Button>
                      </>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </div>

      {/* Reject Modal */}
      <Modal
        open={Boolean(rejectTarget)}
        onClose={() => setRejectTarget(null)}
        title={`Reject Request ${rejectTarget?.request.referenceCode ?? ''}`}
      >
        <div className="space-y-4">
          <Input
            label="Reason for Rejection (Required)"
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            placeholder="Specify why this request cannot be fulfilled"
          />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setRejectTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              loading={rejectMutation.isPending}
              disabled={rejectReason.trim().length < 5}
              onClick={() => rejectMutation.mutate()}
            >
              Confirm Rejection
            </Button>
          </div>
        </div>
      </Modal>

      {/* Progress / Completion Modal */}
      <Modal
        open={Boolean(progressTarget)}
        onClose={() => setProgressTarget(null)}
        title={`Update Progress: ${progressTarget?.request.referenceCode ?? ''}`}
      >
        <div className="space-y-4">
          <Select
            label="New Operational Status"
            value={progressStatus}
            onChange={(e) =>
              setProgressStatus(
                e.target.value as 'IN_PROGRESS' | 'RESOLVED' | 'COMPLETED'
              )
            }
            options={[
              { value: 'IN_PROGRESS', label: 'IN_PROGRESS — Relief team dispatched' },
              { value: 'RESOLVED', label: 'RESOLVED — Immediate need met' },
              { value: 'COMPLETED', label: 'COMPLETED — Operation closed' },
            ]}
          />
          <Input
            label="Operational Update Note"
            value={progressNote}
            onChange={(e) => setProgressNote(e.target.value)}
            placeholder="e.g., Delivered 40 food packets and medical kit"
          />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setProgressTarget(null)}>
              Cancel
            </Button>
            <Button
              loading={progressMutation.isPending}
              disabled={progressNote.trim().length < 3}
              onClick={() => progressMutation.mutate()}
            >
              Save Update
            </Button>
          </div>
        </div>
      </Modal>

      {/* Assign Volunteer Modal */}
      <Modal
        open={Boolean(volunteerTarget)}
        onClose={() => setVolunteerTarget(null)}
        title={`Assign Volunteer to ${volunteerTarget?.request.referenceCode ?? ''}`}
      >
        <div className="space-y-4">
          <Select
            label="Select NGO Volunteer"
            value={selectedVolunteerUserId}
            onChange={(e) => setSelectedVolunteerUserId(e.target.value)}
            options={[
              { value: '', label: 'Select a volunteer...' },
              ...(volunteersQuery.data?.volunteers ?? []).map((v) => ({
                value: v.userId,
                label: `${v.fullName} (${v.serviceArea})`,
              })),
            ]}
          />
          {(volunteersQuery.data?.volunteers.length ?? 0) === 0 && (
            <p className="text-xs text-slate-500">
              No volunteers linked to your NGO yet. Full volunteer registration & matching
              launches in Phase 6.
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setVolunteerTarget(null)}>
              Cancel
            </Button>
            <Button
              loading={assignVolMutation.isPending}
              disabled={!selectedVolunteerUserId}
              onClick={() => assignVolMutation.mutate()}
            >
              Assign Volunteer
            </Button>
          </div>
        </div>
      </Modal>

      {/* In-App Communication Modal */}
      <Modal
        open={Boolean(chatRequestId)}
        onClose={() => setChatRequestId(null)}
        title={`Communication: ${chatDetailQuery.data?.request.referenceCode ?? ''}`}
      >
        <div className="space-y-4">
          <div className="max-h-60 space-y-2 overflow-y-auto rounded-lg bg-slate-50 p-3">
            {(chatDetailQuery.data?.messages.length ?? 0) === 0 ? (
              <p className="text-xs text-slate-500">No messages yet.</p>
            ) : (
              chatDetailQuery.data?.messages.map((msg) => (
                <div
                  key={msg.id}
                  className="rounded border border-slate-200 bg-white p-2.5 text-xs"
                >
                  <span className="font-semibold text-[#134E4A]">
                    {msg.senderRole === 'NGO_ADMIN' ? 'Your NGO' : 'Citizen'}:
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
              placeholder="Send update to affected person..."
              className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#0F766E] focus:outline-none"
            />
            <Button type="submit" size="sm" loading={sendMessageMutation.isPending}>
              <Send className="h-4 w-4" />
              Send
            </Button>
          </form>
        </div>
      </Modal>

      {/* AI Triage, Duplicates & Human Review Modal */}
      <Modal
        open={Boolean(aiTarget)}
        onClose={() => setAiTarget(null)}
        title={`AI Triage & Duplicate Check: ${aiTarget?.request.referenceCode ?? ''}`}
        description="AI outputs are advisory only. Human review is required before setting official priority."
      >
        <div className="space-y-4">
          {aiClassifyMutation.isPending && (
            <p className="text-sm text-slate-500">Running Gemini AI triage and duplicate scan...</p>
          )}
          {aiData && (
            <>
              {aiData.analysis.fallbackUsed && (
                <Alert variant="warning">
                  Gemini API unavailable — manual triage fallback active.
                </Alert>
              )}
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-800">Recommended Priority:</span>
                  <Badge variant={getPriorityBadgeVariant(aiData.analysis.recommendedPriority)}>
                    {aiData.analysis.recommendedPriority}
                  </Badge>
                </div>
                {aiData.analysis.priorityReasoning && (
                  <p className="text-xs text-slate-600">{aiData.analysis.priorityReasoning}</p>
                )}
                <p className="text-[11px] text-slate-400">
                  Model: {aiData.analysis.modelVersion} • Confidence:{' '}
                  {aiData.analysis.confidenceScore !== null
                    ? `${Math.round(aiData.analysis.confidenceScore * 100)}%`
                    : 'N/A'}
                </p>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-semibold uppercase text-slate-500">
                  Potential Duplicate Requests ({aiData.duplicates.length})
                </p>
                {aiData.duplicates.length === 0 ? (
                  <p className="text-xs text-slate-500">No nearby or similar duplicate requests detected.</p>
                ) : (
                  aiData.duplicates.map((dup) => (
                    <div
                      key={dup.requestId}
                      className="rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs"
                    >
                      <p className="font-semibold text-amber-900">
                        {dup.referenceCode} ({Math.round(dup.similarityScore * 100)}% match)
                      </p>
                      <p className="text-amber-800">{dup.reasons.join(' • ')}</p>
                    </div>
                  ))
                )}
              </div>

              <div className="space-y-2 border-t border-slate-100 pt-3">
                <Select
                  label="Confirm Human-Reviewed Priority"
                  value={humanPriority}
                  onChange={(e) => setHumanPriority(e.target.value as PriorityLevel)}
                  options={[
                    { value: 'CRITICAL', label: 'CRITICAL' },
                    { value: 'HIGH', label: 'HIGH' },
                    { value: 'MEDIUM', label: 'MEDIUM' },
                    { value: 'LOW', label: 'LOW' },
                    { value: 'UNKNOWN', label: 'UNKNOWN' },
                  ]}
                />
                <div className="flex justify-end gap-2 pt-2">
                  <Button variant="outline" onClick={() => setAiTarget(null)}>
                    Close
                  </Button>
                  <Button
                    loading={humanReviewMutation.isPending}
                    onClick={() => humanReviewMutation.mutate()}
                  >
                    Approve Priority
                  </Button>
                </div>
              </div>
            </>
          )}
        </div>
      </Modal>
    </DashboardLayout>
  );
}
