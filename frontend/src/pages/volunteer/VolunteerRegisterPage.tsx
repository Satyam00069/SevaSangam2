import React, { useState } from 'react';
import { HeartHandshake } from 'lucide-react';
import { Alert } from '../../components/ui/Alert';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardContent, CardHeader } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';
import { useAuth } from '../../contexts/AuthContext';
import { DashboardLayout, type NavItem } from '../../layouts/DashboardLayout';
import { ApiError } from '../../services/apiClient';
import { phase6And7Service, type VolunteerSkill } from '../../services/phase6And7Service';
import { getDashboardRouteForRole } from '../../utils/constants';

const SKILL_OPTIONS: Array<{ value: VolunteerSkill; label: string }> = [
  { value: 'FIRST_AID', label: 'First Aid' },
  { value: 'MEDICAL_ASSISTANCE', label: 'Medical Assistance' },
  { value: 'RESCUE_SUPPORT', label: 'Rescue Support' },
  { value: 'DRIVING', label: 'Driving' },
  { value: 'LOGISTICS', label: 'Logistics' },
  { value: 'FOOD_DISTRIBUTION', label: 'Food Distribution' },
  { value: 'COMMUNICATION', label: 'Communication' },
  { value: 'TRANSLATION', label: 'Translation' },
];

export function VolunteerRegisterPage() {
  const { user } = useAuth();
  const [experienceYears, setExperienceYears] = useState(1);
  const [serviceArea, setServiceArea] = useState(user?.locationText ?? '');
  const [languagesInput, setLanguagesInput] = useState('en, hi');
  const [skills, setSkills] = useState<VolunteerSkill[]>(['FIRST_AID', 'FOOD_DISTRIBUTION']);
  const [emergencyContactName, setEmergencyContactName] = useState('');
  const [emergencyContactPhone, setEmergencyContactPhone] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const navItems: NavItem[] = [
    {
      to: user ? getDashboardRouteForRole(user.role) : '/user/dashboard',
      label: 'Back to Dashboard',
      icon: HeartHandshake,
    },
  ];

  const toggleSkill = (s: VolunteerSkill) => {
    setSkills((prev) => (prev.includes(s) ? prev.filter((x) => x !== s) : [...prev, s]));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (skills.length === 0) {
      setErrorMsg('Select at least one skill.');
      return;
    }
    setSaving(true);
    try {
      await phase6And7Service.registerVolunteer({
        experienceYears,
        serviceArea,
        languages: languagesInput
          .split(',')
          .map((l) => l.trim())
          .filter(Boolean),
        skills,
        emergencyContactName,
        emergencyContactPhone,
      });
      setSubmitted(true);
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Unable to register volunteer profile');
    } finally {
      setSaving(false);
    }
  };

  return (
    <DashboardLayout navItems={navItems} sectionTitle="Volunteer Registration">
      <div className="mx-auto max-w-2xl space-y-6">
        <div>
          <h1 className="font-heading text-2xl font-bold text-slate-900">
            Register as a Relief Volunteer
          </h1>
          <p className="text-sm text-slate-600">
            Share your verified skills, service area, and availability. Volunteer role
            access is enabled after coordinator or administrator verification.
          </p>
        </div>

        {submitted ? (
          <Alert variant="success" title="Volunteer Application Submitted">
            Your volunteer skills and emergency contact have been saved. Once verified by
            an NGO coordinator or administrator, your Volunteer Dashboard will unlock.
          </Alert>
        ) : (
          <Card>
            <CardHeader>
              <h2 className="font-heading text-base font-bold text-slate-900">
                Volunteer Profile Details
              </h2>
            </CardHeader>
            <CardContent>
              {errorMsg && (
                <Alert variant="error" className="mb-4">
                  {errorMsg}
                </Alert>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <Input
                    label="Service Area (City / District)"
                    required
                    value={serviceArea}
                    onChange={(e) => setServiceArea(e.target.value)}
                  />
                  <Input
                    label="Years of Experience"
                    type="number"
                    min={0}
                    max={60}
                    value={experienceYears}
                    onChange={(e) => setExperienceYears(Number(e.target.value) || 0)}
                  />
                </div>

                <Input
                  label="Languages Spoken (comma-separated codes)"
                  value={languagesInput}
                  onChange={(e) => setLanguagesInput(e.target.value)}
                />

                <div className="space-y-2">
                  <label className="block text-sm font-medium text-slate-700">
                    Skills & Capabilities
                  </label>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {SKILL_OPTIONS.map((opt) => (
                      <label
                        key={opt.value}
                        className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700"
                      >
                        <input
                          type="checkbox"
                          checked={skills.includes(opt.value)}
                          onChange={() => toggleSkill(opt.value)}
                          className="h-4 w-4 rounded border-slate-300 text-[#0F766E]"
                        />
                        <span>{opt.label}</span>
                        {skills.includes(opt.value) && <Badge variant="primary">Selected</Badge>}
                      </label>
                    ))}
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <Input
                    label="Emergency Contact Name"
                    required
                    value={emergencyContactName}
                    onChange={(e) => setEmergencyContactName(e.target.value)}
                  />
                  <Input
                    label="Emergency Contact Phone"
                    type="tel"
                    required
                    value={emergencyContactPhone}
                    onChange={(e) => setEmergencyContactPhone(e.target.value)}
                    placeholder="+919876543210"
                  />
                </div>

                <Button type="submit" size="lg" className="w-full" loading={saving}>
                  <HeartHandshake className="h-4 w-4" />
                  Submit Volunteer Profile
                </Button>
              </form>
            </CardContent>
          </Card>
        )}
      </div>
    </DashboardLayout>
  );
}
