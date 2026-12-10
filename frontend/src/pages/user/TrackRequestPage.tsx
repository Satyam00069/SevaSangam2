import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  Building2,
  Clock,
  KeyRound,
  MessageSquare,
  Send,
  ShieldCheck,
} from 'lucide-react';
import { SevaSangamLogo } from '../../components/SevaSangamLogo';
import { Alert } from '../../components/ui/Alert';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardContent, CardHeader } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';
import { useAuth } from '../../contexts/AuthContext';
import { ApiError } from '../../services/apiClient';
import { requestService } from '../../services/requestService';
import type { RequestDetailView } from '../../types/operations';
import {
  formatCategoryLabel,
  formatDisasterLabel,
  getStatusBadgeVariant,
} from '../../utils/operationsConstants';

export function TrackRequestPage() {
  const { id } = useParams<{ id?: string }>();
  const { isAuthenticated } = useAuth();

  const [referenceInput, setReferenceInput] = useState(id ?? '');
  const [trackingToken, setTrackingToken] = useState('');
  const [detail, setDetail] = useState<RequestDetailView | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [messageText, setMessageText] = useState('');
  const [sendingMsg, setSendingMsg] = useState(false);

  const fetchDetail = async (refOrId: string, token?: string) => {
    if (!refOrId.trim()) return;
    setLoading(true);
    setErrorMessage(null);
    try {
      const data = await requestService.track(refOrId.trim(), token?.trim() || undefined);
      setDetail(data);
    } catch (err) {
      setDetail(null);
      setErrorMessage(
        err instanceof ApiError
          ? err.message
          : 'Unable to load request. Verify your reference code and tracking token.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (id && isAuthenticated) {
      fetchDetail(id);
    }
  }, [id, isAuthenticated]);

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    await fetchDetail(referenceInput, trackingToken);
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail || !messageText.trim()) return;
    setSendingMsg(true);
    try {
      await requestService.postMessage(
        detail.request.id,
        messageText.trim(),
        trackingToken.trim() || undefined
      );
      setMessageText('');
      await fetchDetail(detail.request.id, trackingToken.trim() || undefined);
    } catch (err) {
      setErrorMessage(err instanceof ApiError ? err.message : 'Unable to send message');
    } finally {
      setSendingMsg(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC]">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4 sm:px-6">
          <Link to="/">
            <SevaSangamLogo size="sm" />
          </Link>
          <div className="flex items-center gap-3">
            <Link to="/request-help">
              <Button variant="secondary" size="sm">
                New Request
              </Button>
            </Link>
            {isAuthenticated ? (
              <Link to="/user/dashboard">
                <Button size="sm">My Dashboard</Button>
              </Link>
            ) : (
              <Link to="/login">
                <Button size="sm">Sign In</Button>
              </Link>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6">
        <Card>
          <CardHeader>
            <h1 className="font-heading text-xl font-bold text-slate-900">
              Track Emergency Request
            </h1>
            <p className="text-sm text-slate-600">
              {isAuthenticated
                ? 'Enter your Request Reference Code (or Tracking Token for anonymous requests).'
                : 'Enter your Request Reference Code and Secure Tracking Token. Tokens are verified via encrypted POST request and never placed in URLs.'}
            </p>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleLookup} className="grid gap-4 sm:grid-cols-3">
              <Input
                label="Request Reference or ID"
                value={referenceInput}
                onChange={(e) => setReferenceInput(e.target.value)}
                placeholder="SS-20261210-A1B2C3"
                required
              />
              <Input
                label="Tracking Token (Anonymous requests)"
                type="password"
                value={trackingToken}
                onChange={(e) => setTrackingToken(e.target.value)}
                placeholder="Paste your secure tracking token"
              />
              <div className="flex items-end">
                <Button type="submit" className="w-full" loading={loading}>
                  <KeyRound className="h-4 w-4" />
                  Track Request
                </Button>
              </div>
            </form>
            {errorMessage && (
              <Alert variant="error" className="mt-4">
                {errorMessage}
              </Alert>
            )}
          </CardContent>
        </Card>

        {detail && (
          <div className="space-y-6">
            <Card>
              <CardHeader className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-mono text-xs font-semibold text-slate-500">
                    {detail.request.referenceCode}
                  </p>
                  <h2 className="font-heading text-xl font-bold text-slate-900">
                    {formatDisasterLabel(detail.request.disasterType)} —{' '}
                    {detail.request.manualLocation}
                  </h2>
                </div>
                <Badge variant={getStatusBadgeVariant(detail.request.status)}>
                  {detail.request.status}
                </Badge>
              </CardHeader>
              <CardContent className="space-y-4">
                <p className="text-sm text-slate-700">{detail.request.description}</p>
                <div className="flex flex-wrap gap-2">
                  {detail.request.categories.map((cat) => (
                    <Badge key={cat} variant="primary">
                      {formatCategoryLabel(cat)}
                    </Badge>
                  ))}
                </div>
                <div className="grid gap-3 border-t border-slate-100 pt-4 text-xs text-slate-600 sm:grid-cols-3">
                  <div>
                    <span className="font-semibold text-slate-800">Submitted:</span>{' '}
                    {new Date(detail.request.createdAt).toLocaleString()}
                  </div>
                  <div>
                    <span className="font-semibold text-slate-800">Affected People:</span>{' '}
                    {detail.request.affectedPeopleCount}
                  </div>
                  <div>
                    <span className="font-semibold text-slate-800">Assigned NGO:</span>{' '}
                    {detail.assignment?.ngoName ?? 'Awaiting NGO acceptance'}
                  </div>
                </div>

                {detail.assignment && (
                  <div className="flex items-center gap-3 rounded-lg border border-teal-200 bg-teal-50 p-3.5 text-sm text-[#134E4A]">
                    <Building2 className="h-5 w-5 shrink-0 text-[#0F766E]" />
                    <div>
                      <p className="font-semibold">
                        Assigned Relief Partner: {detail.assignment.ngoName}
                      </p>
                      <p className="text-xs">
                        Accepted on{' '}
                        {new Date(detail.assignment.acceptedAt).toLocaleString()}
                      </p>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>

            <div className="grid gap-6 lg:grid-cols-2">
              {/* Chronological Timeline */}
              <Card>
                <CardHeader className="flex items-center gap-2">
                  <Clock className="h-4 w-4 text-[#0F766E]" />
                  <h3 className="font-heading text-base font-bold text-slate-900">
                    Status Timeline
                  </h3>
                </CardHeader>
                <CardContent className="space-y-4">
                  {detail.timeline.map((step) => (
                    <div
                      key={step.id}
                      className="flex items-start gap-3 border-l-2 border-[#0F766E] pl-3"
                    >
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <Badge variant={getStatusBadgeVariant(step.newStatus)}>
                            {step.newStatus}
                          </Badge>
                          <span className="text-xs text-slate-400">
                            {new Date(step.createdAt).toLocaleString()}
                          </span>
                        </div>
                        {step.note && (
                          <p className="text-sm text-slate-700">{step.note}</p>
                        )}
                      </div>
                    </div>
                  ))}
                </CardContent>
              </Card>

              {/* Communication Thread */}
              <Card>
                <CardHeader className="flex items-center gap-2">
                  <MessageSquare className="h-4 w-4 text-[#0F766E]" />
                  <h3 className="font-heading text-base font-bold text-slate-900">
                    Responder Communication
                  </h3>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="max-h-64 space-y-2.5 overflow-y-auto rounded-lg bg-slate-50 p-3">
                    {detail.messages.length === 0 ? (
                      <p className="text-center text-xs text-slate-500">
                        No messages yet. Use the box below to communicate with your
                        assigned NGO coordinator.
                      </p>
                    ) : (
                      detail.messages.map((msg) => (
                        <div
                          key={msg.id}
                          className="rounded-lg border border-slate-200 bg-white p-2.5 text-sm"
                        >
                          <div className="flex items-center justify-between text-xs text-slate-500">
                            <span className="font-semibold text-[#134E4A]">
                              {msg.senderRole === 'NGO_ADMIN'
                                ? 'NGO Responder'
                                : 'Requester'}
                            </span>
                            <span>{new Date(msg.createdAt).toLocaleTimeString()}</span>
                          </div>
                          <p className="mt-1 text-slate-800">{msg.messageText}</p>
                        </div>
                      ))
                    )}
                  </div>

                  <form onSubmit={handleSendMessage} className="flex gap-2">
                    <input
                      type="text"
                      value={messageText}
                      onChange={(e) => setMessageText(e.target.value)}
                      placeholder="Write a message or update..."
                      className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#0F766E] focus:outline-none"
                    />
                    <Button type="submit" size="sm" loading={sendingMsg}>
                      <Send className="h-4 w-4" />
                      Send
                    </Button>
                  </form>

                  <div className="flex items-center gap-1.5 text-xs text-slate-500">
                    <ShieldCheck className="h-3.5 w-3.5 text-[#0F766E]" />
                    <span>Messages are visible only to you and authorized responders.</span>
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
