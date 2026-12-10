import crypto from 'node:crypto';
import type { AppConfig } from '../config/env.js';
import type { SupabaseClients } from '../config/supabase.js';
import type { IAuthRepository } from '../repositories/authRepository.js';
import type { IOperationsRepository } from '../repositories/operationsRepository.js';
import type { AuthenticatedContext, UserRole } from '../types/auth.js';
import type {
  AssistanceCategory,
  AssistanceRequest,
  DisasterType,
  ImageAttachment,
  NotificationItem,
  RequestAssignment,
  RequestMessage,
  RequestStatusHistoryEntry,
} from '../types/operations.js';
import {
  BadRequestError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
} from '../utils/errors.js';

export interface CreateRequestPayload {
  isAnonymous: boolean;
  disasterType: DisasterType;
  categories: AssistanceCategory[];
  description: string;
  affectedPeopleCount: number;
  latitude?: number | null;
  longitude?: number | null;
  manualLocation: string;
  landmark?: string;
  contactMethod: 'IN_APP' | 'PHONE_CALL' | 'SMS' | 'WHATSAPP';
  contactPhone?: string;
  specialRequirements?: string;
  attachments: Array<{
    fileName: string;
    mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
    sizeBytes: number;
    contentBase64?: string;
  }>;
  clientDraftId?: string;
}

export interface RequestDetailView {
  request: Omit<AssistanceRequest, 'trackingTokenHash'>;
  timeline: RequestStatusHistoryEntry[];
  assignment: RequestAssignment | null;
  attachments: ImageAttachment[];
  messages: RequestMessage[];
}

function maskPhone(phone?: string | null): string | null {
  if (!phone || phone.length < 4) return null;
  return `${phone.slice(0, 3)}••••${phone.slice(-4)}`;
}

function generateReferenceCode(): string {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const randomPart = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `SS-${datePart}-${randomPart}`;
}

export class RequestService {
  constructor(
    private readonly config: AppConfig,
    private readonly opsRepo: IOperationsRepository,
    private readonly authRepo: IAuthRepository,
    private readonly supabase: SupabaseClients | null
  ) {}

  private hashTrackingToken(rawToken: string): string {
    return crypto
      .createHmac('sha256', this.config.ANONYMOUS_TRACKING_HMAC_SECRET)
      .update(rawToken)
      .digest('hex');
  }

  private verifyTrackingToken(request: AssistanceRequest, candidateToken?: string): boolean {
    if (!request.trackingTokenHash || !candidateToken) return false;
    const candidateHash = this.hashTrackingToken(candidateToken);
    if (candidateHash.length !== request.trackingTokenHash.length) return false;
    return crypto.timingSafeEqual(
      Buffer.from(candidateHash, 'hex'),
      Buffer.from(request.trackingTokenHash, 'hex')
    );
  }

  private sanitizeRequest(req: AssistanceRequest): Omit<AssistanceRequest, 'trackingTokenHash'> {
    const { trackingTokenHash: _hidden, ...safe } = req;
    return safe;
  }

  async submitRequest(
    auth: AuthenticatedContext | undefined,
    payload: CreateRequestPayload
  ): Promise<{
    request: Omit<AssistanceRequest, 'trackingTokenHash'>;
    trackingToken?: string;
    attachments: ImageAttachment[];
  }> {
    if (!payload.isAnonymous && !auth) {
      throw new UnauthorizedError(
        'Sign in to submit an identified request, or choose anonymous submission.',
        'AUTH_OR_ANONYMOUS_REQUIRED'
      );
    }

    // Offline sync idempotency: prevent duplicate submissions for the same clientDraftId
    if (payload.clientDraftId) {
      const existingDraft = await this.opsRepo.findRequestByClientDraftId(payload.clientDraftId);
      if (existingDraft) {
        const attachments = await this.opsRepo.listImageAttachments(existingDraft.id);
        return {
          request: this.sanitizeRequest(existingDraft),
          attachments,
        };
      }
    }

    const referenceCode = generateReferenceCode();
    let rawTrackingToken: string | undefined;
    let trackingTokenHash: string | null = null;

    if (payload.isAnonymous) {
      rawTrackingToken = crypto.randomBytes(24).toString('base64url');
      trackingTokenHash = this.hashTrackingToken(rawTrackingToken);
    }

    const contactPhoneMasked = payload.contactPhone
      ? maskPhone(payload.contactPhone)
      : auth
        ? maskPhone(auth.phoneE164)
        : null;

    const created = await this.opsRepo.createRequest({
      referenceCode,
      requesterId: payload.isAnonymous ? null : auth!.userId,
      isAnonymous: payload.isAnonymous,
      trackingTokenHash,
      disasterType: payload.disasterType,
      categories: payload.categories,
      description: payload.description,
      affectedPeopleCount: payload.affectedPeopleCount,
      latitude: payload.latitude ?? null,
      longitude: payload.longitude ?? null,
      manualLocation: payload.manualLocation,
      landmark: payload.landmark || null,
      contactMethod: payload.contactMethod,
      contactPhoneMasked,
      specialRequirements: payload.specialRequirements || null,
      priority: 'UNKNOWN',
      clientDraftId: payload.clientDraftId ?? null,
    });

    const savedAttachments: ImageAttachment[] = [];
    for (const file of payload.attachments) {
      const safeName = file.fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
      const storagePath = `${created.id}/${crypto.randomUUID()}-${safeName}`;

      if (this.supabase && file.contentBase64) {
        const buffer = Buffer.from(file.contentBase64, 'base64');
        const { error } = await this.supabase.admin.storage
          .from('request-attachments')
          .upload(storagePath, buffer, {
            contentType: file.mimeType,
            upsert: false,
          });
        if (error) {
          throw new BadRequestError(
            `Failed to upload image attachment: ${error.message}`,
            'ATTACHMENT_UPLOAD_FAILED'
          );
        }
      }

      const att = await this.opsRepo.addImageAttachment({
        requestId: created.id,
        uploadedBy: auth?.userId ?? null,
        storageBucket: 'request-attachments',
        storagePath,
        mimeType: file.mimeType,
        sizeBytes: file.sizeBytes,
      });
      savedAttachments.push(att);
    }

    if (auth && !payload.isAnonymous) {
      await this.opsRepo.createNotification({
        userId: auth.userId,
        title: 'Emergency Request Received',
        body: `Your request ${created.referenceCode} has been logged and is awaiting NGO assignment.`,
        notificationType: 'REQUEST_CREATED',
        referenceType: 'assistance_request',
        referenceId: created.id,
      });
    }

    return {
      request: this.sanitizeRequest(created),
      ...(rawTrackingToken ? { trackingToken: rawTrackingToken } : {}),
      attachments: savedAttachments,
    };
  }

  async listMyRequests(userId: string) {
    const items = await this.opsRepo.listRequests({ requesterId: userId });
    return Promise.all(
      items.map(async (item) => ({
        request: this.sanitizeRequest(item),
        assignment: await this.opsRepo.getActiveAssignment(item.id),
      }))
    );
  }

  async assertAccessAndGetDetail(
    referenceOrId: string,
    auth?: AuthenticatedContext,
    trackingToken?: string
  ): Promise<RequestDetailView> {
    const req = await this.opsRepo.findRequestByReferenceOrId(referenceOrId);
    if (!req) {
      throw new NotFoundError('Assistance request not found', 'REQUEST_NOT_FOUND');
    }

    const authorizedByToken = this.verifyTrackingToken(req, trackingToken);
    const authorizedByOwner = Boolean(auth && req.requesterId && req.requesterId === auth.userId);
    const authorizedByAdmin = Boolean(auth && ['ADMIN', 'MASTER_ADMIN'].includes(auth.role));

    let authorizedByNgo = false;
    if (auth && auth.role === 'NGO_ADMIN') {
      const ngo = await this.opsRepo.findNgoByAdminUserId(auth.userId);
      const assignment = await this.opsRepo.getActiveAssignment(req.id);
      if (ngo && ngo.verificationStatus === 'VERIFIED' && assignment?.ngoId === ngo.id) {
        authorizedByNgo = true;
      }
    }

    if (!authorizedByToken && !authorizedByOwner && !authorizedByAdmin && !authorizedByNgo) {
      if (!auth && !trackingToken) {
        throw new UnauthorizedError(
          'Authentication or a valid secure tracking token is required to view this request',
          'TRACKING_CREDENTIAL_REQUIRED'
        );
      }
      throw new ForbiddenError(
        'You are not authorized to access this private assistance request',
        'REQUEST_ACCESS_DENIED'
      );
    }

    const [timeline, assignment, attachments, messages] = await Promise.all([
      this.opsRepo.getRequestStatusHistory(req.id),
      this.opsRepo.getActiveAssignment(req.id),
      this.opsRepo.listImageAttachments(req.id),
      this.opsRepo.listRequestMessages(req.id),
    ]);

    return {
      request: this.sanitizeRequest(req),
      timeline,
      assignment,
      attachments,
      messages,
    };
  }

  async cancelOwnRequest(
    requestId: string,
    auth: AuthenticatedContext,
    note?: string
  ): Promise<Omit<AssistanceRequest, 'trackingTokenHash'>> {
    const req = await this.opsRepo.findRequestById(requestId);
    if (!req) throw new NotFoundError('Assistance request not found', 'REQUEST_NOT_FOUND');

    if (req.requesterId !== auth.userId) {
      throw new ForbiddenError('Only the request owner can cancel this request');
    }

    if (!['PENDING', 'UNDER_REVIEW', 'VERIFIED'].includes(req.status)) {
      throw new BadRequestError(
        `Cannot cancel request once it is ${req.status}`,
        'REQUEST_CANNOT_CANCEL'
      );
    }

    const updated = await this.opsRepo.updateRequestStatus(
      req.id,
      req.status,
      'CANCELLED',
      auth.userId,
      note || 'Cancelled by requester'
    );
    return this.sanitizeRequest(updated);
  }

  async postMessage(
    referenceOrId: string,
    messageText: string,
    auth?: AuthenticatedContext,
    trackingToken?: string,
    attachmentPath?: string
  ): Promise<RequestMessage> {
    const detail = await this.assertAccessAndGetDetail(referenceOrId, auth, trackingToken);
    const senderRole: UserRole = auth?.role ?? 'COMMON_USER';
    const senderName = auth?.profile.fullName ?? 'Anonymous Requester';

    const msg = await this.opsRepo.createRequestMessage({
      requestId: detail.request.id,
      senderId: auth?.userId ?? null,
      senderRole,
      senderName,
      messageText,
      attachmentPath: attachmentPath ?? null,
    });

    // Notify counterparty
    if (auth && auth.role === 'NGO_ADMIN' && detail.request.requesterId) {
      await this.opsRepo.createNotification({
        userId: detail.request.requesterId,
        title: `New message on ${detail.request.referenceCode}`,
        body: messageText.slice(0, 120),
        notificationType: 'REQUEST_MESSAGE',
        referenceType: 'assistance_request',
        referenceId: detail.request.id,
      });
    } else if (detail.assignment) {
      const ngo = await this.opsRepo.findNgoById(detail.assignment.ngoId);
      if (ngo) {
        await this.opsRepo.createNotification({
          userId: ngo.adminUserId,
          title: `Citizen message on ${detail.request.referenceCode}`,
          body: messageText.slice(0, 120),
          notificationType: 'REQUEST_MESSAGE',
          referenceType: 'assistance_request',
          referenceId: detail.request.id,
        });
      }
    }

    return msg;
  }

  async listNotifications(userId: string): Promise<NotificationItem[]> {
    return this.opsRepo.listNotifications(userId);
  }

  async markNotificationRead(userId: string, notificationId: string): Promise<NotificationItem> {
    return this.opsRepo.markNotificationRead(userId, notificationId);
  }
}
