import type {
  CreateDisasterInput,
  IAiAndAnalyticsRepository,
} from '../repositories/aiAndAnalyticsRepository.js';
import type { IAuthRepository } from '../repositories/authRepository.js';
import type { IOperationsRepository } from '../repositories/operationsRepository.js';
import type { IPhase6Repository } from '../repositories/phase6Repository.js';
import type {
  AdminAnalyticsOverview,
  DisasterEvent,
  DisasterRegionBoundary,
  NotificationPreference,
  ReliefCentre,
} from '../types/aiAndAnalytics.js';
import type { AuthenticatedContext } from '../types/auth.js';
import type {
  AssistanceCategory,
  DisasterType,
  PriorityLevel,
  RequestStatus,
} from '../types/operations.js';
import { ForbiddenError } from '../utils/errors.js';

export interface MapFilters {
  disasterType?: DisasterType;
  category?: AssistanceCategory;
  priority?: PriorityLevel;
  status?: RequestStatus;
  search?: string;
}

export interface PublicMapPin {
  id: string;
  disasterType: DisasterType;
  categories: AssistanceCategory[];
  priority: PriorityLevel;
  status: RequestStatus;
  approximateLat: number;
  approximateLng: number;
  areaLabel: string;
}

export interface OperationalMapPin extends PublicMapPin {
  referenceCode: string;
  exactLat: number;
  exactLng: number;
  affectedPeopleCount: number;
  description: string;
  manualLocation: string;
  createdAt: string;
}

function coarsenCoord(val: number): number {
  return Number(val.toFixed(2));
}

export class MapAndAnalyticsService {
  constructor(
    private readonly aiRepo: IAiAndAnalyticsRepository,
    private readonly opsRepo: IOperationsRepository,
    private readonly authRepo: IAuthRepository,
    private readonly phase6Repo?: IPhase6Repository
  ) {}

  async getPublicMapData(filters: MapFilters): Promise<{
    scope: 'public';
    disasters: DisasterEvent[];
    boundaries: DisasterRegionBoundary[];
    reliefCentres: ReliefCentre[];
    verifiedNgos: Array<{ id: string; organisationName: string; operationalRegions: string[] }>;
    requestClusters: PublicMapPin[];
  }> {
    const [disasters, boundaries, aiCentres, p6Centres, ngos, requests] = await Promise.all([
      this.aiRepo.listDisasters(true),
      this.aiRepo.listDisasterBoundaries(),
      this.aiRepo.listReliefCentres(true),
      this.phase6Repo ? this.phase6Repo.listReliefCentres(false) : Promise.resolve([]),
      this.opsRepo.listNgos('VERIFIED'),
      this.opsRepo.listRequests({
        category: filters.category,
        priority: filters.priority,
        status: filters.status,
        search: filters.search,
      }),
    ]);
    const reliefCentres = [...aiCentres, ...p6Centres];

    const filteredReqs = requests.filter((r) => {
      if (r.latitude === null || r.longitude === null) return false;
      if (filters.disasterType && r.disasterType !== filters.disasterType) return false;
      if (['CANCELLED', 'REJECTED'].includes(r.status)) return false;
      return true;
    });

    // Privacy safeguard: public map NEVER exposes exact coordinates, descriptions, phone, or landmarks
    const requestClusters: PublicMapPin[] = filteredReqs.map((r) => ({
      id: r.id,
      disasterType: r.disasterType,
      categories: r.categories,
      priority: r.priority,
      status: r.status,
      approximateLat: coarsenCoord(r.latitude!),
      approximateLng: coarsenCoord(r.longitude!),
      areaLabel: r.manualLocation.split(',').slice(-1)[0]?.trim() || 'Affected Area',
    }));

    return {
      scope: 'public',
      disasters,
      boundaries,
      reliefCentres,
      verifiedNgos: ngos.map((n) => ({
        id: n.id,
        organisationName: n.organisationName,
        operationalRegions: n.operationalRegions,
      })),
      requestClusters,
    };
  }

  async getOperationalMapData(auth: AuthenticatedContext, filters: MapFilters) {
    if (!['NGO_ADMIN', 'ADMIN', 'MASTER_ADMIN'].includes(auth.role)) {
      throw new ForbiddenError('Operational map requires responder or admin authorization');
    }

    const [disasters, boundaries, aiCentres, p6Centres, ngos, requests] = await Promise.all([
      this.aiRepo.listDisasters(true),
      this.aiRepo.listDisasterBoundaries(),
      this.aiRepo.listReliefCentres(false),
      this.phase6Repo ? this.phase6Repo.listReliefCentres(true) : Promise.resolve([]),
      this.opsRepo.listNgos('VERIFIED'),
      this.opsRepo.listRequests({
        category: filters.category,
        priority: filters.priority,
        status: filters.status,
        search: filters.search,
      }),
    ]);
    const reliefCentres = [...aiCentres, ...p6Centres];

    const filteredReqs = requests.filter((r) => {
      if (r.latitude === null || r.longitude === null) return false;
      if (filters.disasterType && r.disasterType !== filters.disasterType) return false;
      return true;
    });

    const operationalRequests: OperationalMapPin[] = filteredReqs.map((r) => ({
      id: r.id,
      referenceCode: r.referenceCode,
      disasterType: r.disasterType,
      categories: r.categories,
      priority: r.priority,
      status: r.status,
      approximateLat: coarsenCoord(r.latitude!),
      approximateLng: coarsenCoord(r.longitude!),
      exactLat: r.latitude!,
      exactLng: r.longitude!,
      areaLabel: r.manualLocation,
      manualLocation: r.manualLocation,
      affectedPeopleCount: r.affectedPeopleCount,
      description: r.description,
      createdAt: r.createdAt,
    }));

    return {
      scope: 'operational',
      disasters,
      boundaries,
      reliefCentres,
      verifiedNgos: ngos.map((n) => ({
        id: n.id,
        organisationName: n.organisationName,
        operationalRegions: n.operationalRegions,
        assistanceCategories: n.assistanceCategories,
      })),
      operationalRequests,
    };
  }

  async createDisaster(
    auth: AuthenticatedContext,
    input: Omit<CreateDisasterInput, 'createdBy'>
  ): Promise<DisasterEvent> {
    if (auth.role === 'ADMIN' && auth.permissions && !auth.permissions.canManageDisasters) {
      throw new ForbiddenError(
        'You do not have permission to create disaster events',
        'DISASTER_MANAGE_FORBIDDEN'
      );
    }

    const created = await this.aiRepo.createDisaster({
      ...input,
      createdBy: auth.userId,
    });

    await this.authRepo.createAuditLog({
      actorId: auth.userId,
      actorRole: auth.role,
      targetType: 'DISASTER',
      targetId: created.id,
      action: 'DISASTER_EVENT_CREATED',
      newState: { title: created.title, stateRegion: created.stateRegion, severity: created.severity },
    });

    return created;
  }

  async listDisasters(activeOnly = true): Promise<DisasterEvent[]> {
    return this.aiRepo.listDisasters(activeOnly);
  }

  async getAdminAnalytics(): Promise<AdminAnalyticsOverview> {
    return this.aiRepo.getAdminAnalyticsOverview();
  }

  async getNotificationPreferences(userId: string): Promise<NotificationPreference> {
    return this.aiRepo.getNotificationPreferences(userId);
  }

  async updateNotificationPreferences(
    userId: string,
    patch: Partial<Omit<NotificationPreference, 'userId' | 'updatedAt'>>
  ): Promise<NotificationPreference> {
    return this.aiRepo.upsertNotificationPreferences(userId, patch);
  }
}
