import type { IAiAndAnalyticsRepository } from '../repositories/aiAndAnalyticsRepository.js';
import type { IAuthRepository } from '../repositories/authRepository.js';
import type { IOperationsRepository } from '../repositories/operationsRepository.js';
import type { IPhase6Repository } from '../repositories/phase6Repository.js';
import type { AuthenticatedContext } from '../types/auth.js';
import type { AssistanceCategory, PriorityLevel } from '../types/operations.js';
import type { VolunteerSkill } from '../types/resourcesAndVolunteers.js';
import { ForbiddenError, NotFoundError } from '../utils/errors.js';
import type { NotificationAdapterRegistry } from './notificationAdapters.js';

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

const CATEGORY_TO_SKILLS: Record<AssistanceCategory, VolunteerSkill[]> = {
  RESCUE_EVACUATION: ['RESCUE_SUPPORT', 'DRIVING', 'FIRST_AID'],
  MEDICAL_ASSISTANCE: ['MEDICAL_ASSISTANCE', 'FIRST_AID'],
  FOOD: ['FOOD_DISTRIBUTION', 'LOGISTICS', 'DRIVING'],
  DRINKING_WATER: ['LOGISTICS', 'FOOD_DISTRIBUTION', 'DRIVING'],
  SHELTER: ['LOGISTICS', 'COMMUNICATION'],
  CLOTHING: ['LOGISTICS', 'FOOD_DISTRIBUTION'],
  BLANKETS: ['LOGISTICS', 'FOOD_DISTRIBUTION'],
  SANITATION: ['LOGISTICS', 'FIRST_AID'],
  MISSING_PERSONS: ['COMMUNICATION', 'RESCUE_SUPPORT', 'TRANSLATION'],
  CHILDREN_ELDERLY: ['FIRST_AID', 'MEDICAL_ASSISTANCE', 'COMMUNICATION'],
  OTHER: ['LOGISTICS', 'COMMUNICATION'],
};

export class Phase7Service {
  constructor(
    private readonly phase6Repo: IPhase6Repository,
    private readonly opsRepo: IOperationsRepository,
    private readonly aiRepo: IAiAndAnalyticsRepository,
    private readonly authRepo: IAuthRepository,
    private readonly adapters: NotificationAdapterRegistry
  ) {}

  async matchVolunteersForRequest(requestId: string) {
    const req = await this.opsRepo.findRequestById(requestId);
    if (!req) throw new NotFoundError('Assistance request not found', 'REQUEST_NOT_FOUND');

    const volunteers = await this.phase6Repo.listVolunteers();
    const eligible = volunteers.filter((v) => v.isVerified && v.isAvailable);

    const desiredSkills = new Set<VolunteerSkill>();
    for (const cat of req.categories) {
      for (const s of CATEGORY_TO_SKILLS[cat] ?? []) desiredSkills.add(s);
    }

    const ranked = eligible
      .map((v) => {
        const matchedSkills = v.skills.filter((s) => desiredSkills.has(s));
        const areaMatch = req.manualLocation
          .toLowerCase()
          .includes(v.serviceArea.toLowerCase());
        const score =
          matchedSkills.length * 25 +
          (areaMatch ? 30 : 0) +
          Math.min(v.experienceYears * 3, 20);

        return {
          volunteerId: v.id,
          userId: v.userId,
          fullName: v.fullName,
          serviceArea: v.serviceArea,
          matchedSkills,
          languages: v.languages,
          score,
          requiresHumanApproval: true as const,
        };
      })
      .sort((a, b) => b.score - a.score);

    return {
      requestId,
      matches: ranked,
    };
  }

  async forecastResourceDemand() {
    const requests = await this.opsRepo.listRequests({});
    const active = requests.filter((r) =>
      ['PENDING', 'UNDER_REVIEW', 'VERIFIED', 'ACCEPTED', 'IN_PROGRESS'].includes(r.status)
    );

    const forecastMap = new Map<string, { category: string; currentDemandPeople: number; projected72hUnits: number }>();

    for (const r of active) {
      const severityMultiplier =
        r.priority === 'CRITICAL' ? 3 : r.priority === 'HIGH' ? 2 : 1.5;
      for (const cat of r.categories) {
        const prev = forecastMap.get(cat) ?? {
          category: cat,
          currentDemandPeople: 0,
          projected72hUnits: 0,
        };
        prev.currentDemandPeople += r.affectedPeopleCount;
        prev.projected72hUnits += Math.ceil(r.affectedPeopleCount * 3 * severityMultiplier);
        forecastMap.set(cat, prev);
      }
    }

    return {
      horizonHours: 72,
      activeRequestCount: active.length,
      forecasts: Array.from(forecastMap.values()).sort(
        (a, b) => b.projected72hUnits - a.projected72hUnits
      ),
      generatedAt: new Date().toISOString(),
    };
  }

  async estimateRoute(input: {
    originLat: number;
    originLng: number;
    destLat: number;
    destLng: number;
  }) {
    const straightKm = haversineKm(
      input.originLat,
      input.originLng,
      input.destLat,
      input.destLng
    );
    // Typical road winding factor ~1.32x
    const estimatedRoadKm = Number((straightKm * 1.32).toFixed(2));
    const hazards = await this.phase6Repo.listRouteHazards();

    const nearbyHazards = hazards.filter((h) => {
      const dOrigin = haversineKm(h.latitude, h.longitude, input.originLat, input.originLng);
      const dDest = haversineKm(h.latitude, h.longitude, input.destLat, input.destLng);
      return dOrigin + dDest <= straightKm * 1.35 + 10;
    });

    const speedKmh = nearbyHazards.length > 0 ? 22 : 38;
    const estimatedMinutes = Math.max(5, Math.round((estimatedRoadKm / speedKmh) * 60));

    return {
      isEstimate: true as const,
      disclaimer:
        'Estimated route and travel time only. Road closures, flooding, or hazards may require local detours.',
      straightDistanceKm: Number(straightKm.toFixed(2)),
      estimatedRoadDistanceKm: estimatedRoadKm,
      estimatedTravelMinutes: estimatedMinutes,
      nearbyHazards,
      polylineCoordinates: [
        [input.originLat, input.originLng],
        [
          Number(((input.originLat + input.destLat) / 2).toFixed(5)),
          Number(((input.originLng + input.destLng) / 2).toFixed(5)),
        ],
        [input.destLat, input.destLng],
      ],
    };
  }

  async reportHazard(
    actor: AuthenticatedContext | undefined,
    input: {
      title: string;
      description: string;
      latitude: number;
      longitude: number;
      severity: PriorityLevel;
    }
  ) {
    return this.phase6Repo.createRouteHazard({
      reportedBy: actor?.userId ?? null,
      ...input,
    });
  }

  async listHazards() {
    return this.phase6Repo.listRouteHazards();
  }

  async publishAnnouncement(
    actor: AuthenticatedContext,
    input: {
      disasterId?: string;
      title: string;
      message: string;
      targetRegions: string[];
      severity: PriorityLevel;
    }
  ) {
    if (
      actor.role === 'ADMIN' &&
      actor.permissions &&
      !actor.permissions.canPublishAnnouncements
    ) {
      throw new ForbiddenError(
        'You do not have permission to publish emergency announcements',
        'ANNOUNCEMENT_FORBIDDEN'
      );
    }

    const announcement = await this.phase6Repo.createAnnouncement({
      ...input,
      publishedBy: actor.userId,
    });

    await this.authRepo.createAuditLog({
      actorId: actor.userId,
      actorRole: actor.role,
      targetType: 'EMERGENCY_ANNOUNCEMENT',
      targetId: announcement.id,
      action: 'EMERGENCY_ANNOUNCEMENT_PUBLISHED',
      newState: { title: announcement.title, targetRegions: announcement.targetRegions },
    });

    return {
      announcement,
      externalAdapters: this.adapters.getConfigurationStatus(),
    };
  }

  async listAnnouncements() {
    return this.phase6Repo.listAnnouncements(true);
  }

  async getAdvancedAnalytics() {
    const [requests, ngos, disasters, volunteers] = await Promise.all([
      this.opsRepo.listRequests({}),
      this.opsRepo.listNgos(),
      this.aiRepo.listDisasters(false),
      this.phase6Repo.listVolunteers(),
    ]);

    const byDisasterType = new Map<string, number>();
    const byDay = new Map<string, number>();
    const byCategory = new Map<string, number>();

    for (const r of requests) {
      byDisasterType.set(r.disasterType, (byDisasterType.get(r.disasterType) ?? 0) + 1);
      const day = r.createdAt.slice(0, 10);
      byDay.set(day, (byDay.get(day) ?? 0) + 1);
      for (const c of r.categories) {
        byCategory.set(c, (byCategory.get(c) ?? 0) + 1);
      }
    }

    const ngoPerformance = await Promise.all(
      ngos
        .filter((n) => n.verificationStatus === 'VERIFIED')
        .map(async (ngo) => {
          const assignments = await this.opsRepo.listAssignmentsForNgo(ngo.id);
          const completed = assignments.filter((a) => Boolean(a.completedAt)).length;
          return {
            ngoId: ngo.id,
            organisationName: ngo.organisationName,
            claimedCount: assignments.length,
            completedCount: completed,
          };
        })
    );

    const volunteerStats = {
      totalRegistered: volunteers.length,
      verifiedCount: volunteers.filter((v) => v.isVerified).length,
      availableNow: volunteers.filter((v) => v.isVerified && v.isAvailable).length,
    };

    return {
      disasterSummary: {
        totalEvents: disasters.length,
        activeEvents: disasters.filter((d) => d.isActive).length,
        requestsByDisasterType: Array.from(byDisasterType.entries()).map(([type, count]) => ({
          type,
          count,
        })),
      },
      requestTrends: Array.from(byDay.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([date, count]) => ({ date, count })),
      resourceDemandByCategory: Array.from(byCategory.entries()).map(([category, count]) => ({
        category,
        count,
      })),
      ngoPerformance,
      volunteerContribution: volunteerStats,
      externalCommunicationStatus: this.adapters.getConfigurationStatus(),
    };
  }
}
