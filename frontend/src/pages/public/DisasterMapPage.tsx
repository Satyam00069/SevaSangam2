import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { MarkerClusterGroup } from 'leaflet.markercluster';
import 'leaflet.markercluster/dist/MarkerCluster.Default.css';
import { AlertTriangle, Filter, Layers, MapPin, Megaphone, Navigation, ShieldCheck } from 'lucide-react';
import { SevaSangamLogo } from '../../components/SevaSangamLogo';
import { Alert } from '../../components/ui/Alert';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardContent } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { Select } from '../../components/ui/Select';
import { useAuth } from '../../contexts/AuthContext';
import { useRealtimeSync } from '../../hooks/useRealtimeSync';
import {
  mapAndAdminService,
  type OperationalMapData,
  type PublicMapData,
} from '../../services/mapAndAdminService';
import { phase6And7Service, type RouteEstimate } from '../../services/phase6And7Service';
import { getDashboardRouteForRole } from '../../utils/constants';
import {
  ASSISTANCE_CATEGORY_OPTIONS,
  DISASTER_TYPE_OPTIONS,
} from '../../utils/operationsConstants';

function priorityColor(priority: string): string {
  switch (priority) {
    case 'CRITICAL':
      return '#DC2626';
    case 'HIGH':
      return '#F59E0B';
    case 'MEDIUM':
      return '#0F766E';
    case 'LOW':
      return '#16A34A';
    default:
      return '#64748B';
  }
}

export function DisasterMapPage() {
  const { isAuthenticated, user } = useAuth();
  const isOperationalUser = Boolean(
    user && ['NGO_ADMIN', 'ADMIN', 'MASTER_ADMIN'].includes(user.role)
  );

  const [disasterType, setDisasterType] = useState('');
  const [category, setCategory] = useState('');
  const [priority, setPriority] = useState('');
  const [search, setSearch] = useState('');

  const [showRequests, setShowRequests] = useState(true);
  const [showDisasters, setShowDisasters] = useState(true);
  const [showCentres, setShowCentres] = useState(true);
  const [showHeatmap, setShowHeatmap] = useState(false);

  const [hazardOpen, setHazardOpen] = useState(false);
  const [hazardTitle, setHazardTitle] = useState('');
  const [hazardDesc, setHazardDesc] = useState('');
  const [hazardLat, setHazardLat] = useState('26.15');
  const [hazardLng, setHazardLng] = useState('91.75');

  const [routeOpen, setRouteOpen] = useState(false);
  const [originLat, setOriginLat] = useState('26.185');
  const [originLng, setOriginLng] = useState('91.745');
  const [destLat, setDestLat] = useState('26.144');
  const [destLng, setDestLng] = useState('91.736');
  const [routeEstimate, setRouteEstimate] = useState<RouteEstimate | null>(null);

  const queryClient = useQueryClient();

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);

  useRealtimeSync([['map', isOperationalUser ? 'operational' : 'public']]);

  const hazardsQuery = useQuery({
    queryKey: ['map', 'hazards'],
    queryFn: () => phase6And7Service.listRouteHazards(),
  });

  const announcementsQuery = useQuery({
    queryKey: ['map', 'announcements'],
    queryFn: () => phase6And7Service.listAnnouncements(),
  });

  const hazardMutation = useMutation({
    mutationFn: () =>
      phase6And7Service.reportRouteHazard({
        title: hazardTitle,
        description: hazardDesc,
        latitude: Number(hazardLat),
        longitude: Number(hazardLng),
        severity: 'HIGH',
      }),
    onSuccess: () => {
      setHazardOpen(false);
      setHazardTitle('');
      setHazardDesc('');
      queryClient.invalidateQueries({ queryKey: ['map', 'hazards'] });
    },
  });

  const routeMutation = useMutation({
    mutationFn: () =>
      phase6And7Service.estimateRoute({
        originLat: Number(originLat),
        originLng: Number(originLng),
        destLat: Number(destLat),
        destLng: Number(destLng),
      }),
    onSuccess: (res) => setRouteEstimate(res),
  });

  const mapQuery = useQuery<PublicMapData | OperationalMapData>({
    queryKey: [
      'map',
      isOperationalUser ? 'operational' : 'public',
      disasterType,
      category,
      priority,
      search,
    ],
    queryFn: () => {
      const filters = {
        disasterType: disasterType || undefined,
        category: category || undefined,
        priority: priority || undefined,
        q: search || undefined,
      };
      return isOperationalUser
        ? mapAndAdminService.getOperationalMap(filters)
        : mapAndAdminService.getPublicMap(filters);
    },
  });

  // Initialize Leaflet map centered on India
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [22.5937, 78.9629],
      zoom: 5,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 18,
    }).addTo(map);

    const group = L.layerGroup().addTo(map);
    mapInstanceRef.current = map;
    layerGroupRef.current = group;

    return () => {
      map.remove();
      mapInstanceRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  // Render markers, clusters, boundaries, and relief centres on data/filter change
  useEffect(() => {
    const group = layerGroupRef.current;
    const data = mapQuery.data;
    if (!group || !data) return;

    group.clearLayers();

    if (showDisasters) {
      data.disasters.forEach((d) => {
        if (d.epicenterLat !== null && d.epicenterLng !== null) {
          L.circle([d.epicenterLat, d.epicenterLng], {
            radius: (d.radiusKm ?? 25) * 1000,
            color: priorityColor(d.severity),
            fillOpacity: 0.14,
            weight: 2,
          })
            .bindPopup(
              `<strong>${d.title}</strong><br/>Type: ${d.disasterType}<br/>Region: ${d.stateRegion}<br/>Severity: ${d.severity}`
            )
            .addTo(group);
        }
      });

      data.boundaries.forEach((b) => {
        L.polygon(b.coordinates, {
          color: priorityColor(b.alertLevel),
          fillOpacity: 0.15,
          weight: 2,
        })
          .bindPopup(`<strong>Disaster Zone: ${b.regionName}</strong><br/>Alert: ${b.alertLevel}`)
          .addTo(group);
      });
    }

    if (showCentres) {
      data.reliefCentres.forEach((c) => {
        L.circleMarker([c.latitude, c.longitude], {
          radius: 8,
          color: '#134E4A',
          fillColor: '#0F766E',
          fillOpacity: 0.9,
          weight: 2,
        })
          .bindPopup(
            `<strong>Relief Centre: ${c.name}</strong><br/>Type: ${c.centreType}<br/>Status: ${c.operationalStatus}<br/>Occupancy: ${c.currentOccupancy}/${c.capacity}`
          )
          .addTo(group);
      });
    }

    if (showRequests) {
      let clusterContainer: L.LayerGroup = L.layerGroup();
      try {
        if (typeof MarkerClusterGroup === 'function') {
          clusterContainer = new MarkerClusterGroup() as unknown as L.LayerGroup;
        }
      } catch {
        clusterContainer = L.layerGroup();
      }

      if (data.scope === 'operational') {
        data.operationalRequests.forEach((req) => {
          const marker = L.circleMarker([req.exactLat, req.exactLng], {
            radius: 9,
            color: '#FFFFFF',
            fillColor: priorityColor(req.priority),
            fillOpacity: 0.95,
            weight: 2,
          }).bindPopup(
            `<strong>${req.referenceCode}</strong> (${req.priority})<br/>${req.disasterType} • ${req.manualLocation}<br/>People: ${req.affectedPeopleCount}<br/>Status: ${req.status}`
          );
          clusterContainer.addLayer(marker);
        });
      } else {
        data.requestClusters.forEach((cluster) => {
          const marker = L.circleMarker(
            [cluster.approximateLat, cluster.approximateLng],
            {
              radius: 9,
              color: '#FFFFFF',
              fillColor: priorityColor(cluster.priority),
              fillOpacity: 0.85,
              weight: 2,
            }
          ).bindPopup(
            `<strong>Approximate Relief Need</strong><br/>Region: ${cluster.areaLabel}<br/>Disaster: ${cluster.disasterType}<br/>Priority: ${cluster.priority}`
          );
          clusterContainer.addLayer(marker);
        });
      }

      group.addLayer(clusterContainer);

      if (showHeatmap) {
        const points =
          data.scope === 'operational'
            ? data.operationalRequests.map((r) => ({ lat: r.exactLat, lng: r.exactLng, weight: r.affectedPeopleCount }))
            : data.requestClusters.map((c) => ({ lat: c.approximateLat, lng: c.approximateLng, weight: 2 }));
        points.forEach((pt) => {
          L.circle([pt.lat, pt.lng], {
            radius: Math.min(8000, 1500 + pt.weight * 400),
            color: 'transparent',
            fillColor: '#DC2626',
            fillOpacity: 0.25,
          }).addTo(group);
        });
      }
    }

    hazardsQuery.data?.hazards.forEach((hz) => {
      L.circleMarker([hz.latitude, hz.longitude], {
        radius: 8,
        color: '#991B1B',
        fillColor: '#F59E0B',
        fillOpacity: 0.95,
        weight: 2,
      })
        .bindPopup(`<strong>Route Hazard: ${hz.title}</strong><br/>${hz.description}`)
        .addTo(group);
    });

    if (routeEstimate) {
      L.polyline(routeEstimate.polylineCoordinates, {
        color: '#0F766E',
        dashArray: '8 6',
        weight: 4,
      })
        .bindPopup(
          `<strong>Estimated Route (~${routeEstimate.estimatedRoadDistanceKm} km, ~${routeEstimate.estimatedTravelMinutes} min)</strong><br/>${routeEstimate.disclaimer}`
        )
        .addTo(group);
    }
  }, [mapQuery.data, showRequests, showDisasters, showCentres, showHeatmap, hazardsQuery.data, routeEstimate]);

  const pinCount = mapQuery.data
    ? mapQuery.data.scope === 'operational'
      ? mapQuery.data.operationalRequests.length
      : mapQuery.data.requestClusters.length
    : 0;

  return (
    <div className="min-h-screen bg-[#F8FAFC]">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3.5 sm:px-6">
          <Link to="/">
            <SevaSangamLogo size="sm" />
          </Link>
          <div className="flex items-center gap-3">
            <Badge variant={isOperationalUser ? 'dark' : 'primary'}>
              <ShieldCheck className="mr-1 h-3.5 w-3.5" />
              {isOperationalUser ? 'Operational View' : 'Privacy-Protected Public View'}
            </Badge>
            {isAuthenticated && user ? (
              <Link to={getDashboardRouteForRole(user.role)}>
                <Button size="sm">Dashboard</Button>
              </Link>
            ) : (
              <Link to="/login">
                <Button size="sm">Sign In</Button>
              </Link>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-4 px-4 py-5 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-heading text-2xl font-bold text-slate-900">
              Live Disaster & Relief Coordination Map
            </h1>
            <p className="text-sm text-slate-600">
              {isOperationalUser
                ? 'Authorized operational map showing active disasters, requests, relief centres, and verified NGO coverage.'
                : 'Public situational map with anonymized request regions, active disaster zones, and published relief centres.'}
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs text-slate-600">
            <MapPin className="h-4 w-4 text-[#0F766E]" />
            <span>{pinCount} mapped request location(s)</span>
          </div>
        </div>

        {/* Map Filters & Layer Toggles */}
        <Card>
          <CardContent className="space-y-3 p-4">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Input
                placeholder="Search location or reference..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              <Select
                value={disasterType}
                onChange={(e) => setDisasterType(e.target.value)}
                options={[
                  { value: '', label: 'All Disaster Types' },
                  ...DISASTER_TYPE_OPTIONS.map((d) => ({ value: d.value, label: d.label })),
                ]}
              />
              <Select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                options={[
                  { value: '', label: 'All Assistance Categories' },
                  ...ASSISTANCE_CATEGORY_OPTIONS,
                ]}
              />
              <Select
                value={priority}
                onChange={(e) => setPriority(e.target.value)}
                options={[
                  { value: '', label: 'All Priorities' },
                  { value: 'CRITICAL', label: 'Critical' },
                  { value: 'HIGH', label: 'High' },
                  { value: 'MEDIUM', label: 'Medium' },
                  { value: 'LOW', label: 'Low' },
                ]}
              />
            </div>

            <div className="flex flex-wrap items-center gap-4 border-t border-slate-100 pt-3 text-xs font-medium text-slate-700">
              <span className="inline-flex items-center gap-1 text-slate-500">
                <Layers className="h-3.5 w-3.5" />
                Layers:
              </span>
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={showRequests}
                  onChange={(e) => setShowRequests(e.target.checked)}
                />
                Assistance Requests
              </label>
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={showDisasters}
                  onChange={(e) => setShowDisasters(e.target.checked)}
                />
                Disaster Zones & Boundaries
              </label>
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={showCentres}
                  onChange={(e) => setShowCentres(e.target.checked)}
                />
                Relief Centres
              </label>
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={showHeatmap}
                  onChange={(e) => setShowHeatmap(e.target.checked)}
                />
                Demand Heatmap
              </label>
              <div className="ml-auto flex flex-wrap items-center gap-2">
                <Button size="sm" variant="outline" onClick={() => setRouteOpen(true)}>
                  <Navigation className="h-3.5 w-3.5" />
                  Estimate Route
                </Button>
                <Button size="sm" variant="outline" onClick={() => setHazardOpen(true)}>
                  <AlertTriangle className="h-3.5 w-3.5 text-[#F59E0B]" />
                  Report Unsafe Route
                </Button>
                <span className="inline-flex items-center gap-1 text-slate-500">
                  <Filter className="h-3.5 w-3.5" />
                  OpenStreetMap + Leaflet
                </span>
              </div>
            </div>
          </CardContent>
        </Card>

        {(announcementsQuery.data?.announcements.length ?? 0) > 0 && (
          <Alert variant="warning" title="Emergency Broadcasts">
            <div className="space-y-1 text-xs">
              {announcementsQuery.data!.announcements.slice(0, 2).map((ann) => (
                <p key={ann.id} className="flex items-center gap-1.5">
                  <Megaphone className="h-3.5 w-3.5 shrink-0" />
                  <span>
                    <strong>{ann.title}:</strong> {ann.message} ({ann.targetRegions.join(', ')})
                  </span>
                </p>
              ))}
            </div>
          </Alert>
        )}

        {mapQuery.isError && (
          <Alert variant="error">{(mapQuery.error as Error).message}</Alert>
        )}

        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div
            ref={mapContainerRef}
            className="h-[520px] w-full"
            aria-label="Interactive Disaster Map"
          />
        </div>
      </main>

      {/* Route Estimate Modal */}
      <Modal
        open={routeOpen}
        onClose={() => setRouteOpen(false)}
        title="Estimated Route Planner"
        description="All routes and travel times are estimates only. Verify ground safety before dispatch."
      >
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Input label="Origin Lat" value={originLat} onChange={(e) => setOriginLat(e.target.value)} />
            <Input label="Origin Lng" value={originLng} onChange={(e) => setOriginLng(e.target.value)} />
            <Input label="Destination Lat" value={destLat} onChange={(e) => setDestLat(e.target.value)} />
            <Input label="Destination Lng" value={destLng} onChange={(e) => setDestLng(e.target.value)} />
          </div>
          <Button loading={routeMutation.isPending} onClick={() => routeMutation.mutate()}>
            Calculate Estimated Route
          </Button>
          {routeEstimate && (
            <Alert variant="info" title="Estimated Route Summary (Estimate Only)">
              <p className="text-xs">
                Estimated road distance: <strong>{routeEstimate.estimatedRoadDistanceKm} km</strong> •
                Estimated time: <strong>~{routeEstimate.estimatedTravelMinutes} mins</strong> •
                Nearby hazards: <strong>{routeEstimate.nearbyHazards.length}</strong>
              </p>
              <p className="mt-1 text-xs">{routeEstimate.disclaimer}</p>
            </Alert>
          )}
        </div>
      </Modal>

      {/* Report Unsafe Route Hazard Modal */}
      <Modal
        open={hazardOpen}
        onClose={() => setHazardOpen(false)}
        title="Report Blocked or Unsafe Route"
      >
        <div className="space-y-4">
          <Input
            label="Hazard Title"
            value={hazardTitle}
            onChange={(e) => setHazardTitle(e.target.value)}
            placeholder="e.g., Bridge washed out on NH-27"
          />
          <Input
            label="Details"
            value={hazardDesc}
            onChange={(e) => setHazardDesc(e.target.value)}
            placeholder="Describe blockage, water depth, or landslide debris"
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <Input label="Latitude" value={hazardLat} onChange={(e) => setHazardLat(e.target.value)} />
            <Input label="Longitude" value={hazardLng} onChange={(e) => setHazardLng(e.target.value)} />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setHazardOpen(false)}>Cancel</Button>
            <Button
              variant="danger"
              loading={hazardMutation.isPending}
              disabled={hazardTitle.trim().length < 3 || hazardDesc.trim().length < 5}
              onClick={() => hazardMutation.mutate()}
            >
              Report Hazard
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
