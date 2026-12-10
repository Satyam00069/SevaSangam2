import type { IAuthRepository } from '../repositories/authRepository.js';
import type { IOperationsRepository } from '../repositories/operationsRepository.js';
import type { IPhase6Repository } from '../repositories/phase6Repository.js';
import type { AuthenticatedContext } from '../types/auth.js';
import type {
  ResourceCategory,
  VolunteerSkill,
  VolunteerTaskAssignment,
} from '../types/resourcesAndVolunteers.js';
import { ForbiddenError, NotFoundError } from '../utils/errors.js';

export class VolunteerAndResourceService {
  constructor(
    private readonly phase6Repo: IPhase6Repository,
    private readonly opsRepo: IOperationsRepository,
    private readonly authRepo: IAuthRepository
  ) {}

  async registerVolunteer(
    auth: AuthenticatedContext,
    input: {
      ngoId?: string | null;
      experienceYears: number;
      serviceArea: string;
      languages: string[];
      skills: VolunteerSkill[];
      emergencyContactName: string;
      emergencyContactPhone: string;
    }
  ) {
    const vol = await this.phase6Repo.upsertVolunteerProfile({
      userId: auth.userId,
      ngoId: input.ngoId ?? null,
      experienceYears: input.experienceYears,
      serviceArea: input.serviceArea,
      languages: input.languages,
      skills: input.skills,
      emergencyContactName: input.emergencyContactName,
      emergencyContactPhone: input.emergencyContactPhone,
    });

    await this.authRepo.createAuditLog({
      actorId: auth.userId,
      actorRole: auth.role,
      targetType: 'VOLUNTEER',
      targetId: vol.id,
      action: 'VOLUNTEER_REGISTERED',
      newState: { serviceArea: vol.serviceArea, skills: vol.skills },
    });

    return vol;
  }

  async verifyVolunteer(
    actor: AuthenticatedContext,
    volunteerId: string,
    isVerified: boolean,
    ngoId?: string | null
  ) {
    if (!['ADMIN', 'MASTER_ADMIN', 'NGO_ADMIN'].includes(actor.role)) {
      throw new ForbiddenError('Not authorized to verify volunteers');
    }

    const updated = await this.phase6Repo.verifyVolunteer(
      volunteerId,
      actor.userId,
      isVerified,
      ngoId
    );

    const profile = await this.authRepo.findProfileById(updated.userId);
    if (
      profile &&
      isVerified &&
      profile.role === 'COMMON_USER'
    ) {
      await this.authRepo.setProfileRole(profile.id, 'VOLUNTEER');
    }

    await this.authRepo.createAuditLog({
      actorId: actor.userId,
      actorRole: actor.role,
      targetType: 'VOLUNTEER',
      targetId: volunteerId,
      action: isVerified ? 'VOLUNTEER_VERIFIED' : 'VOLUNTEER_UNVERIFIED',
      newState: { isVerified, ngoId: updated.ngoId },
    });

    return updated;
  }

  async getMyVolunteerDashboard(userId: string) {
    const profile = await this.phase6Repo.findVolunteerByUserId(userId);
    if (!profile) {
      throw new NotFoundError('Volunteer profile not registered', 'VOLUNTEER_NOT_FOUND');
    }
    const [tasks, openRequests] = await Promise.all([
      this.phase6Repo.listVolunteerTasks(profile.id),
      this.opsRepo.listRequests({ status: 'PENDING' }),
    ]);

    return {
      profile,
      tasks,
      opportunities: openRequests.slice(0, 10).map((r) => ({
        requestId: r.id,
        referenceCode: r.referenceCode,
        disasterType: r.disasterType,
        categories: r.categories,
        location: r.manualLocation,
        priority: r.priority,
      })),
    };
  }

  async setAvailability(userId: string, isAvailable: boolean, notes?: string) {
    return this.phase6Repo.setVolunteerAvailability(userId, isAvailable, notes);
  }

  async updateTaskProgress(
    userId: string,
    assignmentId: string,
    patch: {
      status: VolunteerTaskAssignment['status'];
      progressNotes?: string;
      completionReport?: string;
    }
  ) {
    const vol = await this.phase6Repo.findVolunteerByUserId(userId);
    if (!vol) throw new NotFoundError('Volunteer profile not found');
    return this.phase6Repo.updateVolunteerTask(assignmentId, vol.id, patch);
  }

  async listVolunteers(actor: AuthenticatedContext) {
    if (actor.role === 'NGO_ADMIN') {
      const ngo = await this.opsRepo.findNgoByAdminUserId(actor.userId);
      if (!ngo) throw new NotFoundError('NGO not found');
      return this.phase6Repo.listVolunteers(ngo.id);
    }
    return this.phase6Repo.listVolunteers();
  }

  private async requireVerifiedNgo(userId: string) {
    const ngo = await this.opsRepo.findNgoByAdminUserId(userId);
    if (!ngo) throw new ForbiddenError('NGO not found', 'NGO_NOT_FOUND');
    if (ngo.verificationStatus !== 'VERIFIED') {
      throw new ForbiddenError('Only verified NGOs can manage inventory', 'NGO_NOT_VERIFIED');
    }
    return ngo;
  }

  async createWarehouse(
    userId: string,
    input: { name: string; address: string; latitude?: number | null; longitude?: number | null }
  ) {
    const ngo = await this.requireVerifiedNgo(userId);
    return this.phase6Repo.createWarehouse({
      ngoId: ngo.id,
      ...input,
    });
  }

  async getInventoryOverview(userId: string) {
    const ngo = await this.requireVerifiedNgo(userId);
    const [warehouses, resources, transactions] = await Promise.all([
      this.phase6Repo.listWarehouses(ngo.id),
      this.phase6Repo.listResources(ngo.id),
      this.phase6Repo.listResourceTransactions(ngo.id),
    ]);
    return {
      ngo,
      warehouses,
      resources,
      shortages: resources.filter((r) => r.isShortage),
      transactions,
    };
  }

  async addResource(
    userId: string,
    input: {
      warehouseId: string;
      category: ResourceCategory;
      itemName: string;
      unit: string;
      initialQuantity: number;
      reorderThreshold: number;
    }
  ) {
    const ngo = await this.requireVerifiedNgo(userId);
    return this.phase6Repo.createResource({
      ngoId: ngo.id,
      actorId: userId,
      ...input,
    });
  }

  async mutateStock(
    userId: string,
    resourceId: string,
    input: {
      transactionType: 'ADD' | 'RESERVE' | 'RELEASE' | 'DISPATCH' | 'DELIVER';
      quantity: number;
      requestId?: string;
      notes?: string;
    }
  ) {
    const ngo = await this.requireVerifiedNgo(userId);
    return this.phase6Repo.mutateStockAtomic({
      resourceId,
      ngoId: ngo.id,
      actorId: userId,
      transactionType: input.transactionType,
      quantity: input.quantity,
      requestId: input.requestId ?? null,
      notes: input.notes ?? null,
    });
  }

  async createReliefCentre(
    actor: AuthenticatedContext,
    input: {
      name: string;
      centreType: 'SHELTER' | 'MEDICAL_CENTRE' | 'FOOD_DISTRIBUTION' | 'WATER_DISTRIBUTION' | 'TEMPORARY_CAMP';
      managedByNgoId?: string | null;
      address: string;
      latitude: number;
      longitude: number;
      capacity: number;
      currentOccupancy: number;
      facilities: string[];
      operationalStatus: 'OPEN' | 'LIMITED' | 'FULL' | 'CLOSED';
      publishImmediately: boolean;
    }
  ) {
    const isAdmin = ['ADMIN', 'MASTER_ADMIN'].includes(actor.role);
    // Only authorised administrators can publish official relief centre information
    if (input.publishImmediately && !isAdmin) {
      throw new ForbiddenError(
        'Only authorised administrators can publish official relief centre information',
        'ADMIN_REQUIRED_TO_PUBLISH_CENTRE'
      );
    }

    let managedNgoId = input.managedByNgoId ?? null;
    if (actor.role === 'NGO_ADMIN') {
      const ngo = await this.requireVerifiedNgo(actor.userId);
      managedNgoId = ngo.id;
    }

    return this.phase6Repo.createReliefCentre({
      ...input,
      managedByNgoId: managedNgoId,
      isPublished: isAdmin ? input.publishImmediately : false,
      publishedBy: isAdmin && input.publishImmediately ? actor.userId : null,
    });
  }

  async listReliefCentres(actor?: AuthenticatedContext) {
    const includeUnpublished = Boolean(
      actor && ['ADMIN', 'MASTER_ADMIN', 'NGO_ADMIN'].includes(actor.role)
    );
    return this.phase6Repo.listReliefCentres(includeUnpublished);
  }

  async publishReliefCentre(
    actor: AuthenticatedContext,
    centreId: string,
    patch: {
      isPublished: boolean;
      operationalStatus?: 'OPEN' | 'LIMITED' | 'FULL' | 'CLOSED';
      currentOccupancy?: number;
    }
  ) {
    if (!['ADMIN', 'MASTER_ADMIN'].includes(actor.role)) {
      throw new ForbiddenError(
        'Only authorised administrators can publish official relief centre information',
        'ADMIN_REQUIRED_TO_PUBLISH_CENTRE'
      );
    }
    return this.phase6Repo.updateReliefCentrePublish(centreId, actor.userId, patch);
  }
}
