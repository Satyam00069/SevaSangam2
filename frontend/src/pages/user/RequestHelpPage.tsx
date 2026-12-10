import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  ImagePlus,
  MapPin,
  Navigation,
  RefreshCw,
  ShieldAlert,
  WifiOff,
} from 'lucide-react';
import { SevaSangamLogo } from '../../components/SevaSangamLogo';
import { Alert } from '../../components/ui/Alert';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardContent, CardHeader } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { useAuth } from '../../contexts/AuthContext';
import { useOfflineDraftSync } from '../../hooks/useOfflineSync';
import { ApiError } from '../../services/apiClient';
import { requestService, type SubmitRequestResponse } from '../../services/requestService';
import type { AssistanceCategory, DisasterType } from '../../types/operations';
import {
  ASSISTANCE_CATEGORY_OPTIONS,
  DISASTER_TYPE_OPTIONS,
} from '../../utils/operationsConstants';
import { saveOfflineDraft, type OfflineRequestDraft } from '../../utils/offlineDrafts';

interface AttachmentDraft {
  fileName: string;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  sizeBytes: number;
  contentBase64?: string;
}

export function RequestHelpPage() {
  const { isAuthenticated, user } = useAuth();
  const navigate = useNavigate();

  const [isAnonymous, setIsAnonymous] = useState(!isAuthenticated);
  const [disasterType, setDisasterType] = useState<DisasterType>('FLOOD');
  const [categories, setCategories] = useState<AssistanceCategory[]>(['FOOD', 'DRINKING_WATER']);
  const [description, setDescription] = useState('');
  const [affectedPeopleCount, setAffectedPeopleCount] = useState(1);
  const [latitude, setLatitude] = useState<number | null>(null);
  const [longitude, setLongitude] = useState<number | null>(null);
  const [manualLocation, setManualLocation] = useState(user?.locationText ?? '');
  const [landmark, setLandmark] = useState('');
  const [contactMethod, setContactMethod] = useState<'IN_APP' | 'PHONE_CALL' | 'SMS' | 'WHATSAPP'>('IN_APP');
  const [contactPhone, setContactPhone] = useState('');
  const [specialRequirements, setSpecialRequirements] = useState('');
  const [attachments, setAttachments] = useState<AttachmentDraft[]>([]);

  const [gpsStatus, setGpsStatus] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [submittedResult, setSubmittedResult] = useState<SubmitRequestResponse | null>(null);
  const [offlineSavedDraft, setOfflineSavedDraft] = useState<OfflineRequestDraft | null>(null);
  const [copiedToken, setCopiedToken] = useState(false);

  const { isOnline, drafts, syncing, syncNow, refreshDrafts } = useOfflineDraftSync();

  const toggleCategory = (cat: AssistanceCategory) => {
    setCategories((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]
    );
  };

  const handleDetectGps = () => {
    if (!navigator.geolocation) {
      setGpsStatus('Geolocation is not supported by your browser. Please enter your location manually.');
      return;
    }
    setGpsStatus('Detecting GPS coordinates...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLatitude(Number(pos.coords.latitude.toFixed(6)));
        setLongitude(Number(pos.coords.longitude.toFixed(6)));
        setGpsStatus(
          `GPS locked: ${pos.coords.latitude.toFixed(5)}, ${pos.coords.longitude.toFixed(5)}`
        );
      },
      () => {
        setGpsStatus('Unable to read GPS signal. Manual location will be used.');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []).slice(0, 4 - attachments.length);
    const allowed = new Set(['image/jpeg', 'image/png', 'image/webp']);
    const next: AttachmentDraft[] = [];

    for (const file of files) {
      if (!allowed.has(file.type)) {
        setErrorMessage('Only JPEG, PNG, and WebP images are supported.');
        continue;
      }
      if (file.size > 5 * 1024 * 1024) {
        setErrorMessage(`${file.name} exceeds the 5 MB limit.`);
        continue;
      }
      const base64 = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onload = () => {
          const result = String(reader.result ?? '');
          const commaIdx = result.indexOf(',');
          resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
        };
        reader.readAsDataURL(file);
      });
      next.push({
        fileName: file.name,
        mimeType: file.type as AttachmentDraft['mimeType'],
        sizeBytes: file.size,
        contentBase64: base64,
      });
    }

    if (next.length > 0) {
      setAttachments((prev) => [...prev, ...next].slice(0, 4));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (categories.length === 0) {
      setErrorMessage('Please select at least one assistance category.');
      return;
    }

    setSubmitting(true);
    setOfflineSavedDraft(null);
    const effectiveAnonymous = !isAuthenticated || isAnonymous;
    const payload = {
      isAnonymous: effectiveAnonymous,
      disasterType,
      categories,
      description,
      affectedPeopleCount,
      latitude,
      longitude,
      manualLocation,
      landmark,
      contactMethod,
      contactPhone,
      specialRequirements,
      attachments,
    };

    if (!navigator.onLine) {
      const saved = saveOfflineDraft(payload);
      refreshDrafts();
      setOfflineSavedDraft(saved);
      setSubmitting(false);
      return;
    }

    try {
      const res = await requestService.submit(payload);
      setSubmittedResult(res);
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMessage(err.message);
      } else {
        // Network failure: preserve as unsynchronised local draft (never pretend received!)
        const saved = saveOfflineDraft(payload);
        refreshDrafts();
        setOfflineSavedDraft(saved);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const copyTrackingToken = async () => {
    if (!submittedResult?.trackingToken) return;
    await navigator.clipboard?.writeText(submittedResult.trackingToken);
    setCopiedToken(true);
    window.setTimeout(() => setCopiedToken(false), 2000);
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC]">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4 sm:px-6">
          <Link to="/">
            <SevaSangamLogo size="sm" />
          </Link>
          <div className="flex items-center gap-3">
            <Link to="/track">
              <Button variant="outline" size="sm">
                Track Request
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

      <main className="mx-auto max-w-3xl space-y-4 px-4 py-8 sm:px-6">
        {(!isOnline || drafts.length > 0) && (
          <Alert variant="warning" title={isOnline ? 'Pending Offline Drafts Ready to Sync' : 'You are currently offline'}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs">
                <WifiOff className="h-3.5 w-3.5" />
                {drafts.length} unsynchronised draft(s) stored locally — NOT YET RECEIVED by relief coordinators.
              </span>
              {isOnline && drafts.length > 0 && (
                <Button size="sm" variant="outline" loading={syncing} onClick={syncNow}>
                  <RefreshCw className="h-3.5 w-3.5" />
                  Sync Now
                </Button>
              )}
            </div>
          </Alert>
        )}

        {offlineSavedDraft && (
          <Alert variant="warning" title="Saved Offline Draft (NOT YET RECEIVED)">
            Your device is offline or unreachable. This request was saved locally as{' '}
            <code>{offlineSavedDraft.clientDraftId}</code> with status{' '}
            <strong>OFFLINE_DRAFT_PENDING_SYNC</strong> and has NOT been received by the
            server yet. It will synchronize automatically when connectivity returns.
          </Alert>
        )}

        {submittedResult ? (
          <Card className="border-green-200">
            <CardHeader className="bg-green-50/70">
              <div className="flex items-center gap-2.5 text-[#16A34A]">
                <CheckCircle2 className="h-6 w-6" />
                <h1 className="font-heading text-xl font-bold text-slate-900">
                  Emergency Request Submitted
                </h1>
              </div>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Request Reference Code
                </p>
                <p className="mt-1 font-mono text-xl font-bold text-[#134E4A]">
                  {submittedResult.request.referenceCode}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Status: <Badge variant="warning">{submittedResult.request.status}</Badge>
                </p>
              </div>

              {submittedResult.trackingToken && (
                <Alert variant="warning" title="Save Your One-Time Secure Tracking Token">
                  <p className="mb-2">
                    For your privacy, this tracking token is shown only once and is never
                    included in public URLs. You will need both the Reference Code and
                    this Token to view updates or message responders.
                  </p>
                  <div className="flex flex-wrap items-center gap-2 rounded-md border border-amber-300 bg-white p-2.5">
                    <code className="flex-1 break-all font-mono text-xs text-slate-900">
                      {submittedResult.trackingToken}
                    </code>
                    <Button size="sm" variant="outline" onClick={copyTrackingToken}>
                      <Copy className="h-3.5 w-3.5" />
                      {copiedToken ? 'Copied' : 'Copy Token'}
                    </Button>
                  </div>
                </Alert>
              )}

              <div className="flex flex-wrap gap-3 pt-2">
                <Button
                  onClick={() =>
                    navigate(`/track/${submittedResult.request.referenceCode}`)
                  }
                >
                  Open Request Tracker
                </Button>
                {isAuthenticated && (
                  <Link to="/user/dashboard">
                    <Button variant="outline">Back to My Dashboard</Button>
                  </Link>
                )}
              </div>
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardHeader>
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="inline-flex items-center gap-1.5 rounded-full bg-red-50 px-2.5 py-1 text-xs font-semibold text-[#DC2626]">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    Emergency Assistance Request
                  </div>
                  <h1 className="mt-2 font-heading text-2xl font-bold text-slate-900">
                    Request Disaster Relief Help
                  </h1>
                  <p className="mt-1 text-sm text-slate-600">
                    Provide accurate location and urgent needs so verified NGOs and
                    responders can reach you quickly.
                  </p>
                </div>
              </div>
            </CardHeader>

            <CardContent>
              {errorMessage && (
                <Alert variant="error" className="mb-5">
                  {errorMessage}
                </Alert>
              )}

              <form onSubmit={handleSubmit} className="space-y-6">
                {/* Anonymous mode toggle */}
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                  <label className="flex items-start gap-3">
                    <input
                      type="checkbox"
                      checked={!isAuthenticated ? true : isAnonymous}
                      disabled={!isAuthenticated}
                      onChange={(e) => setIsAnonymous(e.target.checked)}
                      className="mt-1 h-4 w-4 rounded border-slate-300 text-[#0F766E]"
                    />
                    <div className="text-sm">
                      <span className="font-semibold text-slate-900">
                        Submit as Anonymous Request
                      </span>
                      <p className="text-xs text-slate-600">
                        {isAuthenticated
                          ? 'Keep your profile unlinked and receive a private one-time tracking token instead.'
                          : 'You are not signed in, so your request will be submitted anonymously with a private tracking token.'}
                      </p>
                    </div>
                  </label>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <Select
                    label="Disaster Type"
                    value={disasterType}
                    onChange={(e) => setDisasterType(e.target.value as DisasterType)}
                    options={DISASTER_TYPE_OPTIONS.map((d) => ({
                      value: d.value,
                      label: `${d.label} (${d.group})`,
                    }))}
                  />

                  <Input
                    label="Number of Affected People"
                    type="number"
                    min={1}
                    max={50000}
                    value={affectedPeopleCount}
                    onChange={(e) => setAffectedPeopleCount(Math.max(1, Number(e.target.value) || 1))}
                    required
                  />
                </div>

                {/* Assistance categories */}
                <div className="space-y-2">
                  <label className="block text-sm font-medium text-slate-700">
                    Assistance Categories Needed (Select all that apply)
                  </label>
                  <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {ASSISTANCE_CATEGORY_OPTIONS.map((cat) => {
                      const active = categories.includes(cat.value);
                      return (
                        <label
                          key={cat.value}
                          className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                            active
                              ? 'border-[#0F766E] bg-teal-50 text-[#134E4A]'
                              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={active}
                            onChange={() => toggleCategory(cat.value)}
                            className="h-4 w-4 rounded border-slate-300 text-[#0F766E]"
                          />
                          <span>{cat.label}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="req-description"
                    className="block text-sm font-medium text-slate-700"
                  >
                    Situation Description
                  </label>
                  <textarea
                    id="req-description"
                    rows={4}
                    required
                    minLength={10}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Describe the situation, water level or injuries, accessibility constraints, and urgent priorities..."
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0F766E] focus:outline-none focus:ring-2 focus:ring-[#0F766E]"
                  />
                </div>

                {/* Location & GPS */}
                <div className="space-y-3 rounded-xl border border-slate-200 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
                      <MapPin className="h-4 w-4 text-[#0F766E]" />
                      <span>Location Details</span>
                    </div>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={handleDetectGps}
                    >
                      <Navigation className="h-3.5 w-3.5" />
                      Detect GPS Location
                    </Button>
                  </div>
                  {gpsStatus && (
                    <p className="text-xs font-medium text-[#0F766E]">{gpsStatus}</p>
                  )}

                  <div className="grid gap-4 sm:grid-cols-2">
                    <Input
                      label="Manual Location (Village / Ward / City / District)"
                      required
                      value={manualLocation}
                      onChange={(e) => setManualLocation(e.target.value)}
                      placeholder="e.g., Ward 4, Silchar, Cachar, Assam"
                    />
                    <Input
                      label="Nearby Landmark (Optional)"
                      value={landmark}
                      onChange={(e) => setLandmark(e.target.value)}
                      placeholder="e.g., Near Government High School"
                    />
                  </div>
                </div>

                {/* Contact & Special Assistance */}
                <div className="grid gap-4 sm:grid-cols-2">
                  <Select
                    label="Preferred Contact Method"
                    value={contactMethod}
                    onChange={(e) =>
                      setContactMethod(
                        e.target.value as 'IN_APP' | 'PHONE_CALL' | 'SMS' | 'WHATSAPP'
                      )
                    }
                    options={[
                      { value: 'IN_APP', label: 'In-App Messaging' },
                      { value: 'PHONE_CALL', label: 'Phone Call' },
                      { value: 'SMS', label: 'SMS' },
                      { value: 'WHATSAPP', label: 'WhatsApp' },
                    ]}
                  />
                  <Input
                    label="Contact Phone (Optional)"
                    type="tel"
                    value={contactPhone}
                    onChange={(e) => setContactPhone(e.target.value)}
                    placeholder="+919876543210"
                    hint="Masked publicly; shared only with authorized responders."
                  />
                </div>

                <Input
                  label="Special Assistance Requirements (Optional)"
                  value={specialRequirements}
                  onChange={(e) => setSpecialRequirements(e.target.value)}
                  placeholder="e.g., Infants, wheelchair access, insulin/oxygen dependency"
                />

                {/* Image attachments */}
                <div className="space-y-2">
                  <label className="block text-sm font-medium text-slate-700">
                    Optional Disaster Photos (Max 4 images, JPEG/PNG/WebP up to 5 MB each)
                  </label>
                  <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-4 text-sm font-medium text-slate-600 hover:border-[#0F766E] hover:text-[#0F766E]">
                    <ImagePlus className="h-4 w-4" />
                    <span>Choose photos to attach ({attachments.length}/4)</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      multiple
                      onChange={handleFileChange}
                      className="hidden"
                    />
                  </label>
                  {attachments.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {attachments.map((att, idx) => (
                        <Badge key={`${att.fileName}-${idx}`} variant="primary">
                          {att.fileName} ({Math.round(att.sizeBytes / 1024)} KB)
                        </Badge>
                      ))}
                    </div>
                  )}
                </div>

                <Button
                  type="submit"
                  variant="danger"
                  size="lg"
                  className="w-full"
                  loading={submitting}
                >
                  <ShieldAlert className="h-4 w-4" />
                  Submit Emergency Assistance Request
                </Button>
              </form>
            </CardContent>
          </Card>
        )}
      </main>
    </div>
  );
}
