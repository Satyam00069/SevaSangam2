import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Building2, CheckCircle2, FileUp } from 'lucide-react';
import { Alert } from '../../components/ui/Alert';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardContent, CardHeader } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { useAuth } from '../../contexts/AuthContext';
import { DashboardLayout, type NavItem } from '../../layouts/DashboardLayout';
import { ApiError } from '../../services/apiClient';
import { ngoService } from '../../services/ngoService';
import type { AssistanceCategory } from '../../types/operations';
import { COUNTRY_CODES, getDashboardRouteForRole } from '../../utils/constants';
import {
  ASSISTANCE_CATEGORY_OPTIONS,
  getNgoStatusBadgeVariant,
} from '../../utils/operationsConstants';

export function NgoRegisterPage() {
  const { user } = useAuth();
  const [organisationName, setOrganisationName] = useState('');
  const [registrationNumber, setRegistrationNumber] = useState('');
  const [contactPerson, setContactPerson] = useState(user?.fullName ?? '');
  const [countryCode, setCountryCode] = useState(user?.countryCode ?? '+91');
  const [phoneNumber, setPhoneNumber] = useState(user?.phoneNumber ?? '');
  const [email, setEmail] = useState(user?.email ?? '');
  const [address, setAddress] = useState('');
  const [regionsInput, setRegionsInput] = useState('Assam, Bihar');
  const [categories, setCategories] = useState<AssistanceCategory[]>([
    'FOOD',
    'DRINKING_WATER',
    'MEDICAL_ASSISTANCE',
  ]);
  const [description, setDescription] = useState('');
  const [documentNames, setDocumentNames] = useState<string[]>([]);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const myNgoQuery = useQuery({
    queryKey: ['ngo', 'mine'],
    queryFn: () => ngoService.getMyNgo(),
  });

  const navItems: NavItem[] = [
    {
      to: user ? getDashboardRouteForRole(user.role) : '/user/dashboard',
      label: 'Back to Dashboard',
      icon: Building2,
    },
  ];

  const toggleCategory = (cat: AssistanceCategory) => {
    setCategories((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]
    );
  };

  const handleFiles = (e: React.ChangeEvent<HTMLInputElement>) => {
    const names = Array.from(e.target.files ?? []).map((f) => f.name);
    if (names.length > 0) {
      setDocumentNames((prev) => [...new Set([...prev, ...names])]);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    const regions = regionsInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    if (regions.length === 0) {
      setErrorMessage('Enter at least one operational region.');
      return;
    }
    if (categories.length === 0) {
      setErrorMessage('Select at least one assistance category.');
      return;
    }
    const docs =
      documentNames.length > 0 ? documentNames : ['registration-certificate.pdf'];

    setSubmitting(true);
    try {
      await ngoService.register({
        organisationName,
        registrationNumber,
        contactPerson,
        countryCode,
        phoneNumber,
        email,
        address,
        operationalRegions: regions,
        assistanceCategories: categories,
        description,
        documentNames: docs,
      });
      await myNgoQuery.refetch();
    } catch (err) {
      setErrorMessage(
        err instanceof ApiError ? err.message : 'Unable to submit NGO registration.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const existingNgo = myNgoQuery.data?.ngo;

  return (
    <DashboardLayout navItems={navItems} sectionTitle="Organisation Onboarding">
      <div className="mx-auto max-w-3xl space-y-6">
        <div>
          <h1 className="font-heading text-2xl font-bold text-slate-900">
            NGO & Relief Organisation Onboarding
          </h1>
          <p className="text-sm text-slate-600">
            Register your relief organisation for platform verification. Administrative
            NGO permissions are granted only after verification approval.
          </p>
        </div>

        {existingNgo ? (
          <Card>
            <CardHeader className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-5 w-5 text-[#0F766E]" />
                <h2 className="font-heading text-lg font-bold text-slate-900">
                  {existingNgo.organisationName}
                </h2>
              </div>
              <Badge variant={getNgoStatusBadgeVariant(existingNgo.verificationStatus)}>
                {existingNgo.verificationStatus}
              </Badge>
            </CardHeader>
            <CardContent className="space-y-3 text-sm text-slate-700">
              <p>
                <span className="font-semibold">Registration Number:</span>{' '}
                {existingNgo.registrationNumber}
              </p>
              <p>
                <span className="font-semibold">Operational Regions:</span>{' '}
                {existingNgo.operationalRegions.join(', ')}
              </p>
              <Alert variant="info">
                {existingNgo.verificationStatus === 'VERIFIED'
                  ? 'Your organisation is verified. Sign in or refresh your session to access the NGO Operational Dashboard.'
                  : 'Your application is awaiting administrator verification. Unverified NGOs cannot accept operational requests.'}
              </Alert>
              {existingNgo.verificationStatus === 'VERIFIED' && (
                <Link to="/ngo/dashboard">
                  <Button>Open NGO Dashboard</Button>
                </Link>
              )}
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardHeader>
              <h2 className="font-heading text-base font-bold text-slate-900">
                Organisation Verification Application
              </h2>
            </CardHeader>
            <CardContent>
              {errorMessage && (
                <Alert variant="error" className="mb-4">
                  {errorMessage}
                </Alert>
              )}

              <form onSubmit={handleSubmit} className="space-y-5">
                <div className="grid gap-4 sm:grid-cols-2">
                  <Input
                    label="Organisation Name"
                    required
                    value={organisationName}
                    onChange={(e) => setOrganisationName(e.target.value)}
                    placeholder="e.g., Seva Relief Foundation"
                  />
                  <Input
                    label="Government / Trust Registration Number"
                    required
                    value={registrationNumber}
                    onChange={(e) => setRegistrationNumber(e.target.value)}
                    placeholder="e.g., NGO-AS-2021-9042"
                  />
                  <Input
                    label="Primary Contact Person"
                    required
                    value={contactPerson}
                    onChange={(e) => setContactPerson(e.target.value)}
                  />
                  <Input
                    label="Official Email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="operations@ngorelief.org"
                  />
                  <Select
                    label="Country Code"
                    value={countryCode}
                    onChange={(e) => setCountryCode(e.target.value)}
                    options={COUNTRY_CODES.map((c) => ({ value: c.code, label: c.label }))}
                  />
                  <Input
                    label="Contact Phone"
                    type="tel"
                    required
                    value={phoneNumber}
                    onChange={(e) => setPhoneNumber(e.target.value)}
                  />
                </div>

                <Input
                  label="Registered Office Address"
                  required
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Street, City, State, PIN"
                />

                <Input
                  label="Operational Regions (comma-separated states or districts)"
                  required
                  value={regionsInput}
                  onChange={(e) => setRegionsInput(e.target.value)}
                />

                <div className="space-y-2">
                  <label className="block text-sm font-medium text-slate-700">
                    Assistance Categories Provided
                  </label>
                  <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {ASSISTANCE_CATEGORY_OPTIONS.map((cat) => (
                      <label
                        key={cat.value}
                        className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-700"
                      >
                        <input
                          type="checkbox"
                          checked={categories.includes(cat.value)}
                          onChange={() => toggleCategory(cat.value)}
                          className="h-4 w-4 rounded border-slate-300 text-[#0F766E]"
                        />
                        <span>{cat.label}</span>
                      </label>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-sm font-medium text-slate-700">
                    Organisation Capabilities & Field Experience
                  </label>
                  <textarea
                    rows={3}
                    required
                    minLength={10}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Describe response teams, vehicles, medical/shelter capabilities..."
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#0F766E] focus:outline-none"
                  />
                </div>

                <div className="space-y-2">
                  <label className="block text-sm font-medium text-slate-700">
                    Verification Documents (PDF / JPEG / PNG)
                  </label>
                  <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-3 text-sm text-slate-600 hover:border-[#0F766E]">
                    <FileUp className="h-4 w-4" />
                    <span>
                      {documentNames.length > 0
                        ? documentNames.join(', ')
                        : 'Select registration certificate & ID documents'}
                    </span>
                    <input
                      type="file"
                      accept=".pdf,image/jpeg,image/png"
                      multiple
                      onChange={handleFiles}
                      className="hidden"
                    />
                  </label>
                </div>

                <Button type="submit" size="lg" className="w-full" loading={submitting}>
                  <Building2 className="h-4 w-4" />
                  Submit NGO for Verification
                </Button>
              </form>
            </CardContent>
          </Card>
        )}
      </div>
    </DashboardLayout>
  );
}
