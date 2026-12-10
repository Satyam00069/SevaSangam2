import type { IAuthRepository } from '../repositories/authRepository.js';
import type {
  IOperationsRepository,
  RequestListFilter,
} from '../repositories/operationsRepository.js';
import type {
  IPhase6Repository,
  InMemoryPhase6Repository,
} from '../repositories/phase6Repository.js';
import type { AuthenticatedContext } from '../types/auth.js';
import type {
  AssistanceCategory,
  AssistanceRequest,
  Ngo,
  NgoDashboardStats,
  NgoVerificationStatus,
  PriorityLevel,
  RequestAssignment,
  RequestStatus,
} from '../types/operations.js';
import {
  BadRequestError,
  ForbiddenError,
  NotFoundError,
} from '../utils/errors.js';

export interface NgoRegisterPayload {
  organisationName: string;
  registrationNumber: string;
  contactPerson: string;
  countryCode: string;
  phoneNumber: string;
  email: string;
  address: string;
  operationalRegions: string[];
  assistanceCategories: AssistanceCategory[];
  description: string;
  documentNames: string[];
}

export interface NgoRequestListItem {
  request: Omit<AssistanceRequest, 'trackingTokenHash'>;
  assignment: RequestAssignment | null;
  claimedByOtherNgo: boolean;
  claimedByMyNgo: boolean;
}

export class NgoService {
  constructor(
    private readonly opsRepo: IOperationsRepository,
    private readonly authRepo: IAuthRepository,
    private readonly phase6Repo?: IPhase6Repository
  ) {}

  async registerNgo(auth: AuthenticatedContext, payload: NgoRegisterPayload): Promise<Ngo> {
    if (['MASTER_ADMIN', 'ADMIN'].includes(auth.role)) {
      throw new ForbiddenError(
        'Platform administrators cannot register an NGO organisation under their admin account',
        'ADMIN_CANNOT_REGISTER_NGO'
      );
    }

    const docPaths = payload.documentNames.map(
      (name) => `${auth.userId}/${name.replace(/[^a-zA-Z0-9._-]/g, '_')}`
    );

    // Creates NGO with PENDING status; does NOT grant NGO_ADMIN role yet!
    const ngo = await this.opsRepo.createNgo({
      adminUserId: auth.userId,
      organisationName: payload.organisationName,
      registrationNumber: payload.registrationNumber,
      contactPerson: payload.contactPerson,
      countryCode: payload.countryCode,
      phoneNumber: payload.phoneNumber,
      email: payload.email,
      address: payload.address,
      operationalRegions: payload.operationalRegions,
      assistanceCategories: payload.assistanceCategories,
      description: payload.description,
      documentPaths: docPaths,
    });

    await this.authRepo.createAuditLog({
      actorId: auth.userId,
      actorRole: auth.role,
      targetType: 'NGO',
      targetId: ngo.id,
      action: 'NGO_REGISTERED',
      newState: {
        organisationName: ngo.organisationName,
        verificationStatus: 'PENDING',
      },
    });

    await this.opsRepo.createNotification({
      userId: auth.userId,
      title: 'NGO Application Submitted',
      body: `${ngo.organisationName} is pending verification. NGO_ADMIN access will be granted once approved.`,
      notificationType: 'NGO_REGISTRATION',
      referenceType: 'ngo',
      referenceId: ngo.id,
    });

    return ngo;
  }

  async getMyNgo(userId: string): Promise<Ngo | null> {
    return this.opsRepo.findNgoByAdminUserId(userId);
  }

  async listNgos(status?: NgoVerificationStatus): Promise<Ngo[]> {
    return this.opsRepo.listNgos(status);
  }

  async verifyNgo(
    actor: AuthenticatedContext,
    ngoId: string,
    newStatus: Exclude<NgoVerificationStatus, 'PENDING'>,
    reviewNotes: string
  ): Promise<Ngo> {
    if (actor.role === 'ADMIN' && actor.permissions && !actor.permissions.canVerifyNgos) {
      throw new ForbiddenError('You do not have permission to verify NGOs', 'NGO_VERIFY_FORBIDDEN');
    }

    const existing = await this.opsRepo.findNgoById(ngoId);
    if (!existing) throw new NotFoundError('NGO not found', 'NGO_NOT_FOUND');

    const updatedNgo = await this.opsRepo.updateNgoVerification(
      ngoId,
      actor.userId,
      newStatus,
      reviewNotes
    );

    const ownerProfile = await this.authRepo.findProfileById(existing.adminUserId);
    if (ownerProfile && !['MASTER_ADMIN', 'ADMIN'].includes(ownerProfile.role)) {
      if (newStatus === 'VERIFIED' && ownerProfile.role !== 'NGO_ADMIN') {
        await this.authRepo.setProfileRole(ownerProfile.id, 'NGO_ADMIN');
      } else if (
        ['REJECTED', 'SUSPENDED'].includes(newStatus) &&
        ownerProfile.role === 'NGO_ADMIN'
      ) {
        await this.authRepo.setProfileRole(ownerProfile.id, 'COMMON_USER');
      }
    }

    await this.authRepo.createAuditLog({
      actorId: actor.userId,
      actorRole: actor.role,
      targetType: 'NGO',
      targetId: ngoId,
      action: `NGO_${newStatus}`,
      previousState: { verificationStatus: existing.verificationStatus },
      newState: { verificationStatus: newStatus },
      reason: reviewNotes,
    });

    await this.opsRepo.createNotification({
      userId: existing.adminUserId,
      title: `NGO Verification Update: ${newStatus}`,
      body: `${existing.organisationName} status changed to ${newStatus}. ${reviewNotes}`,
      notificationType: 'NGO_VERIFICATION',
      referenceType: 'ngo',
      referenceId: ngoId,
    });

    return updatedNgo;
  }

  private async requireVerifiedNgoForUser(userId: string): Promise<Ngo> {
    const ngo = await this.opsRepo.findNgoByAdminUserId(userId);
    if (!ngo) {
      throw new ForbiddenError('No NGO organisation is associated with this account', 'NGO_NOT_FOUND');
    }
    if (ngo.verificationStatus !== 'VERIFIED') {
      throw new ForbiddenError(
        `Organisation status is ${ngo.verificationStatus}. Only VERIFIED NGOs can accept or manage operational requests.`,
        'NGO_NOT_VERIFIED'
      );
    }
    return ngo;
  }

  async getDashboard(userId: string): Promise<{ ngo: Ngo; stats: NgoDashboardStats; volunteersCount: number }> {
    const ngo = await this.opsRepo.findNgoByAdminUserId(userId);
    if (!ngo) {
      throw new NotFoundError('No NGO registered for this user', 'NGO_NOT_FOUND');
    }
    const stats = await this.opsRepo.getNgoDashboardStats(ngo.id);
    const vols = await this.opsRepo.listVolunteersForNgo(ngo.id);
    return { ngo, stats, volunteersCount: vols.length };
  }

  async listOperationalRequests(
    userId: string,
    filter: {
      status?: RequestStatus;
      category?: AssistanceCategory;
      priority?: PriorityLevel;
      region?: string;
      search?: string;
    }
  ): Promise<{ ngo: Ngo; requests: NgoRequestListItem[] }> {
    const ngo = await this.requireVerifiedNgoForUser(userId);

    const listFilter: RequestListFilter = {
      status: filter.status,
      category: filter.category,
      priority: filter.priority,
      regionQuery: filter.region,
      search: filter.search,
    };

    const rawRequests = await this.opsRepo.listRequests(listFilter);
    const items = await Promise.all(
      rawRequests.map(async (r) => {
        const assignment = await this.opsRepo.getActiveAssignment(r.id);
        const claimedByMyNgo = assignment?.ngoId === ngo.id;
        const claimedByOtherNgo = Boolean(assignment && assignment.ngoId !== ngo.id);
        const { trackingTokenHash: _h, ...safe } = r;

        // Protect victim personal contact phone until this NGO actually claims the request
        if (!claimedByMyNgo) {
          safe.contactPhoneMasked = null;
        }

        return {
          request: safe,
          assignment,
          claimedByMyNgo,
          claimedByOtherNgo,
        };
      })
    );

    return { ngo, requests: items };
  }

  async acceptRequest(
    userId: string,
    requestId: string,
    notes?: string
  ): Promise<RequestAssignment> {
    const ngo = await this.requireVerifiedNgoForUser(userId);
    const assignment = await this.opsRepo.claimRequestAtomic(
      requestId,
      ngo.id,
      userId,
      notes
    );

    const req = await this.opsRepo.findRequestById(requestId);
    if (req?.requesterId) {
      await this.opsRepo.createNotification({
        userId: req.requesterId,
        title: `Help is on the way (${req.referenceCode})`,
        body: `${ngo.organisationName} has accepted your assistance request.`,
        notificationType: 'REQUEST_ACCEPTED',
        referenceType: 'assistance_request',
        referenceId: req.id,
      });
    }

    return assignment;
  }

  async rejectRequest(
    userId: string,
    requestId: string,
    reason: string
  ): Promise<Omit<AssistanceRequest, 'trackingTokenHash'>> {
    const ngo = await this.requireVerifiedNgoForUser(userId);
    const req = await this.opsRepo.findRequestById(requestId);
    if (!req) throw new NotFoundError('Assistance request not found', 'REQUEST_NOT_FOUND');

    const activeAssignment = await this.opsRepo.getActiveAssignment(requestId);
    if (activeAssignment && activeAssignment.ngoId !== ngo.id) {
      throw new ForbiddenError(
        'Cannot reject a request currently assigned to another NGO',
        'ASSIGNED_TO_OTHER_NGO'
      );
    }

    if (['COMPLETED', 'RESOLVED', 'CANCELLED'].includes(req.status)) {
      throw new BadRequestError(`Request is already ${req.status}`);
    }

    const updated = await this.opsRepo.updateRequestStatus(
      req.id,
      req.status,
      'REJECTED',
      userId,
      `Rejected by ${ngo.organisationName}: ${reason}`
    );

    if (req.requesterId) {
      await this.opsRepo.createNotification({
        userId: req.requesterId,
        title: `Request Update (${req.referenceCode})`,
        body: `Status changed to REJECTED. Reason: ${reason}`,
        notificationType: 'REQUEST_STATUS',
        referenceType: 'assistance_request',
        referenceId: req.id,
      });
    }

    const { trackingTokenHash: _h, ...safe } = updated;
    return safe;
  }

  async updateRequestProgress(
    userId: string,
    requestId: string,
    newStatus: 'IN_PROGRESS' | 'RESOLVED' | 'COMPLETED',
    note: string
  ): Promise<Omit<AssistanceRequest, 'trackingTokenHash'>> {
    const ngo = await this.requireVerifiedNgoForUser(userId);
    const req = await this.opsRepo.findRequestById(requestId);
    if (!req) throw new NotFoundError('Assistance request not found', 'REQUEST_NOT_FOUND');

    const assignment = await this.opsRepo.getActiveAssignment(requestId);
    if (!assignment || assignment.ngoId !== ngo.id) {
      throw new ForbiddenError(
        'Only the NGO currently assigned to this request can update its progress',
        'NOT_ASSIGNED_NGO'
      );
    }

    const updated = await this.opsRepo.updateRequestStatus(
      req.id,
      req.status,
      newStatus,
      userId,
      note
    );

    if (newStatus === 'COMPLETED') {
      await this.opsRepo.completeActiveAssignment(req.id, ngo.id);
    }

    if (req.requesterId) {
      await this.opsRepo.createNotification({
        userId: req.requesterId,
        title: `Relief Update: ${newStatus} (${req.referenceCode})`,
        body: `${ngo.organisationName}: ${note}`,
        notificationType: 'REQUEST_STATUS',
        referenceType: 'assistance_request',
        referenceId: req.id,
      });
    }

    const { trackingTokenHash: _h, ...safe } = updated;
    return safe;
  }

  async listMyVolunteers(userId: string) {
    const ngo = await this.requireVerifiedNgoForUser(userId);
    const baseVols = await this.opsRepo.listVolunteersForNgo(ngo.id);
    if (!this.phase6Repo) return baseVols;
    const p6Vols = await this.phase6Repo.listVolunteers(ngo.id);
    const seen = new Set(baseVols.map((v) => v.userId));
    const merged = [...baseVols];
    for (const v of p6Vols) {
      if (!seen.has(v.userId)) {
        merged.push({
          volunteerId: v.id,
          userId: v.userId,
          fullName: v.fullName,
          phoneE164: v.phoneE164,
          serviceArea: v.serviceArea,
          isAvailable: v.isAvailable,
        });
      }
    }
    return merged;
  }

  async assignVolunteer(
    userId: string,
    requestId: string,
    volunteerUserId: string,
    notes?: string
  ) {
    const ngo = await this.requireVerifiedNgoForUser(userId);
    const assignment = await this.opsRepo.getActiveAssignment(requestId);
    if (!assignment || assignment.ngoId !== ngo.id) {
      throw new ForbiddenError('Claim this request before assigning volunteers');
    }

    const volunteers = await this.listMyVolunteers(userId);
    const targetVol = volunteers.find((v) => v.userId === volunteerUserId || v.volunteerId === volunteerUserId);
    if (!targetVol) {
      throw new NotFoundError('Volunteer not found under your NGO', 'VOLUNTEER_NOT_FOUND');
    }

    const volAssignment = await this.opsRepo.assignVolunteerToRequest({
      requestId,
      volunteerId: targetVol.volunteerId,
      ngoId: ngo.id,
      assignedBy: userId,
      notes,
    });

    if (this.phase6Repo && 'addVolunteerTaskAssignment' in this.phase6Repo) {
      const req = await this.opsRepo.findRequestById(requestId);
      (this.phase6Repo as InMemoryPhase6Repository).addVolunteerTaskAssignment({
        id: volAssignment.id,
        requestId,
        requestReferenceCode: req?.referenceCode,
        requestLocation: req?.manualLocation,
        requestDescription: req?.description,
        volunteerId: targetVol.volunteerId,
        ngoId: ngo.id,
        ngoName: ngo.organisationName,
        status: 'ASSIGNED',
        progressNotes: notes ?? null,
        completionReport: null,
        assignedAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
    }

    await this.opsRepo.createNotification({
      userId: targetVol.userId,
      title: 'New Relief Assignment',
      body: `You have been assigned to a relief operation by ${ngo.organisationName}.`,
      notificationType: 'VOLUNTEER_ASSIGNMENT',
      referenceType: 'assistance_request',
      referenceId: requestId,
    });

    return volAssignment;
  }
}
