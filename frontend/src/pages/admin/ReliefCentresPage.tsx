import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, LayoutDashboard, MapPin, Plus, Tent } from 'lucide-react';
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
import { phase6And7Service } from '../../services/phase6And7Service';
import { MASTER_ADMIN_NAV } from '../master-admin/masterAdminNav';

const ADMIN_NAV: NavItem[] = [
  { to: '/admin/dashboard', label: 'Operations Overview', icon: LayoutDashboard },
  { to: '/admin/ngos', label: 'NGO Verifications', icon: Building2 },
  { to: '/admin/relief-centres', label: 'Relief Centres', icon: Tent },
  { to: '/map', label: 'Live Disaster Map', icon: MapPin },
];

export function ReliefCentresPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState('');
  const [centreType, setCentreType] = useState<
    'SHELTER' | 'MEDICAL_CENTRE' | 'FOOD_DISTRIBUTION' | 'WATER_DISTRIBUTION' | 'TEMPORARY_CAMP'
  >('SHELTER');
  const [address, setAddress] = useState('');
  const [latitude, setLatitude] = useState('26.1445');
  const [longitude, setLongitude] = useState('91.7362');
  const [capacity, setCapacity] = useState(250);
  const [facilitiesInput, setFacilitiesInput] = useState('Drinking Water, First Aid, Beds');
  const [publishImmediately, setPublishImmediately] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const centresQuery = useQuery({
    queryKey: ['relief-centres'],
    queryFn: () => phase6And7Service.listReliefCentres(),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      phase6And7Service.createReliefCentre({
        name,
        centreType,
        address,
        latitude: Number(latitude),
        longitude: Number(longitude),
        capacity,
        currentOccupancy: 0,
        facilities: facilitiesInput
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        operationalStatus: 'OPEN',
        publishImmediately,
      }),
    onSuccess: () => {
      setCreateOpen(false);
      setName('');
      setAddress('');
      setErrorMsg(null);
      queryClient.invalidateQueries({ queryKey: ['relief-centres'] });
    },
    onError: (err) => setErrorMsg(err instanceof ApiError ? err.message : 'Unable to create relief centre'),
  });

  const publishMutation = useMutation({
    mutationFn: (vars: { id: string; isPublished: boolean }) =>
      phase6And7Service.publishReliefCentre(vars.id, { isPublished: vars.isPublished }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['relief-centres'] });
    },
  });

  const navItems = user?.role === 'MASTER_ADMIN' ? MASTER_ADMIN_NAV : ADMIN_NAV;

  return (
    <DashboardLayout navItems={navItems} sectionTitle="Relief Infrastructure">
      <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="font-heading text-2xl font-bold text-slate-900">
              Relief Centres & Shelter Directory
            </h1>
            <p className="text-sm text-slate-600">
              Only authorised platform administrators can publish official relief centres
              onto the public disaster map.
            </p>
          </div>
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" />
            Add Relief Centre
          </Button>
        </div>

        {errorMsg && <Alert variant="error">{errorMsg}</Alert>}

        <Card>
          <CardHeader className="flex items-center gap-2">
            <Tent className="h-4 w-4 text-[#0F766E]" />
            <h2 className="font-heading text-base font-bold text-slate-900">
              Registered Centres ({centresQuery.data?.centres.length ?? 0})
            </h2>
          </CardHeader>
          <CardContent className="divide-y divide-slate-100 p-0">
            {(centresQuery.data?.centres.length ?? 0) === 0 ? (
              <p className="p-6 text-sm text-slate-500">No relief centres registered yet.</p>
            ) : (
              centresQuery.data?.centres.map((c: any) => (
                <div
                  key={c.id}
                  className="flex flex-col justify-between gap-3 p-5 sm:flex-row sm:items-center"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-slate-900">{c.name}</span>
                      <Badge variant="primary">{c.centreType}</Badge>
                      <Badge variant={c.isPublished ? 'success' : 'warning'}>
                        {c.isPublished ? 'Published on Map' : 'Unpublished Draft'}
                      </Badge>
                    </div>
                    <p className="mt-1 text-xs text-slate-600">
                      {c.address} • Capacity: {c.currentOccupancy}/{c.capacity} ({c.operationalStatus})
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant={c.isPublished ? 'outline' : 'primary'}
                    onClick={() =>
                      publishMutation.mutate({ id: c.id, isPublished: !c.isPublished })
                    }
                  >
                    {c.isPublished ? 'Unpublish' : 'Publish Official Centre'}
                  </Button>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create Relief Centre">
        <div className="space-y-4">
          <Input label="Centre Name" value={name} onChange={(e) => setName(e.target.value)} />
          <Select
            label="Centre Type"
            value={centreType}
            onChange={(e) => setCentreType(e.target.value as typeof centreType)}
            options={[
              { value: 'SHELTER', label: 'Emergency Shelter' },
              { value: 'MEDICAL_CENTRE', label: 'Medical Centre' },
              { value: 'FOOD_DISTRIBUTION', label: 'Food Distribution Centre' },
              { value: 'WATER_DISTRIBUTION', label: 'Water Distribution Centre' },
              { value: 'TEMPORARY_CAMP', label: 'Temporary Relief Camp' },
            ]}
          />
          <Input label="Address" value={address} onChange={(e) => setAddress(e.target.value)} />
          <div className="grid gap-3 sm:grid-cols-3">
            <Input label="Latitude" value={latitude} onChange={(e) => setLatitude(e.target.value)} />
            <Input label="Longitude" value={longitude} onChange={(e) => setLongitude(e.target.value)} />
            <Input
              label="Capacity"
              type="number"
              min={1}
              value={capacity}
              onChange={(e) => setCapacity(Number(e.target.value) || 1)}
            />
          </div>
          <Input
            label="Facilities (comma-separated)"
            value={facilitiesInput}
            onChange={(e) => setFacilitiesInput(e.target.value)}
          />
          <label className="flex items-center gap-2 text-xs text-slate-700">
            <input
              type="checkbox"
              checked={publishImmediately}
              onChange={(e) => setPublishImmediately(e.target.checked)}
            />
            Publish officially onto the disaster map immediately
          </label>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button
              loading={createMutation.isPending}
              disabled={name.trim().length < 2 || address.trim().length < 5}
              onClick={() => createMutation.mutate()}
            >
              Save Relief Centre
            </Button>
          </div>
        </div>
      </Modal>
    </DashboardLayout>
  );
}
