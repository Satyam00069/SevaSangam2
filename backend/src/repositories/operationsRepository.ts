import crypto from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { UserRole } from '../types/auth.js';
import type {
  AssistanceCategory,
  AssistanceRequest,
  DisasterType,
  ImageAttachment,
  Ngo,
  NgoDashboardStats,
  NgoVerificationRecord,
  NgoVerificationStatus,
  NotificationItem,
  PriorityLevel,
  RequestAssignment,
  RequestMessage,
  RequestStatus,
  RequestStatusHistoryEntry,
} from '../types/operations.js';
import { ConflictError, ForbiddenError, NotFoundError } from '../utils/errors.js';

export interface CreateRequestInput {
  referenceCode: string;
  requesterId: string | null;
  isAnonymous: boolean;
  trackingTokenHash: string | null;
  disasterType: DisasterType;
  categories: AssistanceCategory[];
  description: string;
  affectedPeopleCount: number;
  latitude: number | null;
  longitude: number | null;
  manualLocation: string;
  landmark: string | null;
  contactMethod: string;
  contactPhoneMasked: string | null;
  specialRequirements: string | null;
  priority: PriorityLevel;
  clientDraftId?: string | null;
}

export interface RequestListFilter {
  requesterId?: string;
  status?: RequestStatus;
  category?: AssistanceCategory;
  priority?: PriorityLevel;
  regionQuery?: string;
  search?: string;
}

export interface CreateNgoInput {
  adminUserId: string;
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
  documentPaths: string[];
}

export interface NgoVolunteerSummary {
  volunteerId: string;
  userId: string;
  fullName: string;
  phoneE164: string;
  serviceArea: string;
  isAvailable: boolean;
}

export interface IOperationsRepository {
  // Requests
  createRequest(input: CreateRequestInput): Promise<AssistanceRequest>;
  findRequestById(id: string): Promise<AssistanceRequest | null>;
  findRequestByReferenceOrId(referenceOrId: string): Promise<AssistanceRequest | null>;
  findRequestByClientDraftId(clientDraftId: string): Promise<AssistanceRequest | null>;
  listRequests(filter: RequestListFilter): Promise<AssistanceRequest[]>;
  updateRequestStatus(
    requestId: string,
    previousStatus: RequestStatus,
    newStatus: RequestStatus,
    changedBy: string | null,
    note: string | null
  ): Promise<AssistanceRequest>;
  getRequestStatusHistory(requestId: string): Promise<RequestStatusHistoryEntry[]>;

  // Attachments
  addImageAttachment(input: {
    requestId: string;
    uploadedBy: string | null;
    storageBucket: string;
    storagePath: string;
    mimeType: string;
    sizeBytes: number;
  }): Promise<ImageAttachment>;
  listImageAttachments(requestId: string): Promise<ImageAttachment[]>;

  // NGOs & Verifications
  createNgo(input: CreateNgoInput): Promise<Ngo>;
  findNgoById(ngoId: string): Promise<Ngo | null>;
  findNgoByAdminUserId(userId: string): Promise<Ngo | null>;
  listNgos(status?: NgoVerificationStatus): Promise<Ngo[]>;
  updateNgoVerification(
    ngoId: string,
    reviewerId: string,
    newStatus: NgoVerificationStatus,
    reviewNotes: string
  ): Promise<Ngo>;
  listNgoVerifications(ngoId: string): Promise<NgoVerificationRecord[]>;

  // Assignments & Volunteers
  claimRequestAtomic(
    requestId: string,
    ngoId: string,
    actorId: string,
    notes?: string
  ): Promise<RequestAssignment>;
  getActiveAssignment(requestId: string): Promise<RequestAssignment | null>;
  completeActiveAssignment(requestId: string, ngoId: string): Promise<void>;
  listAssignmentsForNgo(ngoId: string): Promise<RequestAssignment[]>;
  listVolunteersForNgo(ngoId: string): Promise<NgoVolunteerSummary[]>;
  assignVolunteerToRequest(input: {
    requestId: string;
    volunteerId: string;
    ngoId: string;
    assignedBy: string;
    notes?: string;
  }): Promise<{ id: string; requestId: string; volunteerId: string; status: string }>;

  // Messaging & Notifications
  createRequestMessage(input: {
    requestId: string;
    senderId: string | null;
    senderRole: UserRole;
    senderName?: string;
    messageText: string;
    attachmentPath?: string | null;
  }): Promise<RequestMessage>;
  listRequestMessages(requestId: string): Promise<RequestMessage[]>;

  createNotification(input: {
    userId: string;
    title: string;
    body: string;
    notificationType: string;
    referenceType?: string | null;
    referenceId?: string | null;
  }): Promise<NotificationItem>;
  listNotifications(userId: string): Promise<NotificationItem[]>;
  markNotificationRead(userId: string, notificationId: string): Promise<NotificationItem>;

  // NGO Stats
  getNgoDashboardStats(ngoId: string): Promise<NgoDashboardStats>;
}

function mapRequestRow(row: Record<string, unknown>): AssistanceRequest {
  return {
    id: String(row.id),
    referenceCode: String(row.reference_code),
    requesterId: row.requester_id ? String(row.requester_id) : null,
    isAnonymous: Boolean(row.is_anonymous),
    trackingTokenHash: row.tracking_token_hash ? String(row.tracking_token_hash) : null,
    disasterId: row.disaster_id ? String(row.disaster_id) : null,
    disasterType: row.disaster_type as DisasterType,
    categories: (row.categories as AssistanceCategory[]) ?? [],
    description: String(row.description),
    affectedPeopleCount: Number(row.affected_people_count ?? 1),
    latitude: row.latitude !== null && row.latitude !== undefined ? Number(row.latitude) : null,
    longitude: row.longitude !== null && row.longitude !== undefined ? Number(row.longitude) : null,
    manualLocation: String(row.manual_location),
    landmark: row.landmark ? String(row.landmark) : null,
    contactMethod: String(row.contact_method ?? 'IN_APP'),
    contactPhoneMasked: row.contact_phone_masked ? String(row.contact_phone_masked) : null,
    specialRequirements: row.special_requirements ? String(row.special_requirements) : null,
    status: row.status as RequestStatus,
    priority: row.priority as PriorityLevel,
    isSyncedOffline: Boolean(row.is_synced_offline),
    clientDraftId: row.client_draft_id ? String(row.client_draft_id) : null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function mapNgoRow(row: Record<string, unknown>): Ngo {
  return {
    id: String(row.id),
    adminUserId: String(row.admin_user_id),
    organisationName: String(row.organisation_name),
    registrationNumber: String(row.registration_number),
    contactPerson: String(row.contact_person),
    countryCode: String(row.country_code ?? '+91'),
    phoneNumber: String(row.phone_number),
    email: String(row.email),
    address: String(row.address),
    operationalRegions: Array.isArray(row.operational_regions)
      ? row.operational_regions.map(String)
      : [],
    assistanceCategories: Array.isArray(row.assistance_categories)
      ? (row.assistance_categories as AssistanceCategory[])
      : [],
    description: row.description ? String(row.description) : null,
    verificationStatus: row.verification_status as NgoVerificationStatus,
    verifiedAt: row.verified_at ? String(row.verified_at) : null,
    verifiedBy: row.verified_by ? String(row.verified_by) : null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

export class SupabaseOperationsRepository implements IOperationsRepository {
  constructor(private readonly admin: SupabaseClient) {}

  async createRequest(input: CreateRequestInput): Promise<AssistanceRequest> {
    const locationPoint =
      input.latitude !== null && input.longitude !== null
        ? `POINT(${input.longitude} ${input.latitude})`
        : null;

    const { data, error } = await this.admin
      .from('assistance_requests')
      .insert({
        reference_code: input.referenceCode,
        requester_id: input.requesterId,
        is_anonymous: input.isAnonymous,
        tracking_token_hash: input.trackingTokenHash,
        disaster_type: input.disasterType,
        categories: input.categories,
        description: input.description,
        affected_people_count: input.affectedPeopleCount,
        latitude: input.latitude,
        longitude: input.longitude,
        location_point: locationPoint,
        manual_location: input.manualLocation,
        landmark: input.landmark,
        contact_method: input.contactMethod,
        contact_phone_masked: input.contactPhoneMasked,
        special_requirements: input.specialRequirements,
        status: 'PENDING',
        priority: input.priority,
        client_draft_id: input.clientDraftId ?? null,
      })
      .select('*')
      .single();

    if (error) throw new Error(`Supabase createRequest failed: ${error.message}`);

    await this.admin.from('request_status_history').insert({
      request_id: data.id,
      previous_status: null,
      new_status: 'PENDING',
      changed_by: input.requesterId,
      note: 'Assistance request submitted',
    });

    return mapRequestRow(data);
  }

  async findRequestById(id: string): Promise<AssistanceRequest | null> {
    const { data, error } = await this.admin
      .from('assistance_requests')
      .select('*')
      .eq('id', id)
      .maybeSingle();
    if (error) throw new Error(`Supabase findRequestById failed: ${error.message}`);
    return data ? mapRequestRow(data) : null;
  }

  async findRequestByReferenceOrId(referenceOrId: string): Promise<AssistanceRequest | null> {
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      referenceOrId
    );
    const { data, error } = await this.admin
      .from('assistance_requests')
      .select('*')
      .eq(isUuid ? 'id' : 'reference_code', referenceOrId)
      .maybeSingle();
    if (error) throw new Error(`Supabase findRequestByReferenceOrId failed: ${error.message}`);
    return data ? mapRequestRow(data) : null;
  }

  async findRequestByClientDraftId(clientDraftId: string): Promise<AssistanceRequest | null> {
    const { data, error } = await this.admin
      .from('assistance_requests')
      .select('*')
      .eq('client_draft_id', clientDraftId)
      .maybeSingle();
    if (error) throw new Error(`Supabase findRequestByClientDraftId failed: ${error.message}`);
    return data ? mapRequestRow(data) : null;
  }

  async listRequests(filter: RequestListFilter): Promise<AssistanceRequest[]> {
    let query = this.admin
      .from('assistance_requests')
      .select('*')
      .order('created_at', { ascending: false });

    if (filter.requesterId) query = query.eq('requester_id', filter.requesterId);
    if (filter.status) query = query.eq('status', filter.status);
    if (filter.priority) query = query.eq('priority', filter.priority);
    if (filter.category) query = query.contains('categories', [filter.category]);
    if (filter.regionQuery) query = query.ilike('manual_location', `%${filter.regionQuery}%`);
    if (filter.search) {
      const q = filter.search.trim();
      query = query.or(
        `reference_code.ilike.%${q}%,description.ilike.%${q}%,manual_location.ilike.%${q}%`
      );
    }

    const { data, error } = await query.limit(100);
    if (error) throw new Error(`Supabase listRequests failed: ${error.message}`);
    return (data ?? []).map(mapRequestRow);
  }

  async updateRequestStatus(
    requestId: string,
    previousStatus: RequestStatus,
    newStatus: RequestStatus,
    changedBy: string | null,
    note: string | null
  ): Promise<AssistanceRequest> {
    const { data, error } = await this.admin
      .from('assistance_requests')
      .update({ status: newStatus })
      .eq('id', requestId)
      .select('*')
      .single();
    if (error) throw new Error(`Supabase updateRequestStatus failed: ${error.message}`);

    await this.admin.from('request_status_history').insert({
      request_id: requestId,
      previous_status: previousStatus,
      new_status: newStatus,
      changed_by: changedBy,
      note,
    });

    return mapRequestRow(data);
  }

  async getRequestStatusHistory(requestId: string): Promise<RequestStatusHistoryEntry[]> {
    const { data, error } = await this.admin
      .from('request_status_history')
      .select('*')
      .eq('request_id', requestId)
      .order('created_at', { ascending: true });
    if (error) throw new Error(`Supabase getRequestStatusHistory failed: ${error.message}`);
    return (data ?? []).map((row) => ({
      id: String(row.id),
      requestId: String(row.request_id),
      previousStatus: (row.previous_status as RequestStatus) ?? null,
      newStatus: row.new_status as RequestStatus,
      changedBy: row.changed_by ? String(row.changed_by) : null,
      note: row.note ? String(row.note) : null,
      createdAt: String(row.created_at),
    }));
  }

  async addImageAttachment(input: {
    requestId: string;
    uploadedBy: string | null;
    storageBucket: string;
    storagePath: string;
    mimeType: string;
    sizeBytes: number;
  }): Promise<ImageAttachment> {
    const { data, error } = await this.admin
      .from('image_attachments')
      .insert({
        request_id: input.requestId,
        uploaded_by: input.uploadedBy,
        storage_bucket: input.storageBucket,
        storage_path: input.storagePath,
        mime_type: input.mimeType,
        size_bytes: input.sizeBytes,
      })
      .select('*')
      .single();
    if (error) throw new Error(`Supabase addImageAttachment failed: ${error.message}`);
    return {
      id: String(data.id),
      requestId: String(data.request_id),
      uploadedBy: data.uploaded_by ? String(data.uploaded_by) : null,
      storageBucket: String(data.storage_bucket),
      storagePath: String(data.storage_path),
      mimeType: String(data.mime_type),
      sizeBytes: Number(data.size_bytes),
      createdAt: String(data.created_at),
    };
  }

  async listImageAttachments(requestId: string): Promise<ImageAttachment[]> {
    const { data, error } = await this.admin
      .from('image_attachments')
      .select('*')
      .eq('request_id', requestId)
      .order('created_at', { ascending: true });
    if (error) throw new Error(`Supabase listImageAttachments failed: ${error.message}`);
    return (data ?? []).map((row) => ({
      id: String(row.id),
      requestId: String(row.request_id),
      uploadedBy: row.uploaded_by ? String(row.uploaded_by) : null,
      storageBucket: String(row.storage_bucket),
      storagePath: String(row.storage_path),
      mimeType: String(row.mime_type),
      sizeBytes: Number(row.size_bytes),
      createdAt: String(row.created_at),
    }));
  }

  async createNgo(input: CreateNgoInput): Promise<Ngo> {
    const { data, error } = await this.admin
      .from('ngos')
      .insert({
        admin_user_id: input.adminUserId,
        organisation_name: input.organisationName,
        registration_number: input.registrationNumber,
        contact_person: input.contactPerson,
        country_code: input.countryCode,
        phone_number: input.phoneNumber,
        email: input.email,
        address: input.address,
        operational_regions: input.operationalRegions,
        assistance_categories: input.assistanceCategories,
        description: input.description,
        verification_status: 'PENDING',
      })
      .select('*')
      .single();

    if (error) {
      if (error.code === '23505') {
        throw new ConflictError(
          'An NGO is already registered for this registration number or user',
          'NGO_ALREADY_EXISTS'
        );
      }
      throw new Error(`Supabase createNgo failed: ${error.message}`);
    }

    await this.admin.from('ngo_verifications').insert({
      ngo_id: data.id,
      previous_status: 'PENDING',
      new_status: 'PENDING',
      document_paths: input.documentPaths,
      review_notes: 'Initial NGO registration submitted',
    });

    return mapNgoRow(data);
  }

  async findNgoById(ngoId: string): Promise<Ngo | null> {
    const { data, error } = await this.admin
      .from('ngos')
      .select('*')
      .eq('id', ngoId)
      .maybeSingle();
    if (error) throw new Error(`Supabase findNgoById failed: ${error.message}`);
    return data ? mapNgoRow(data) : null;
  }

  async findNgoByAdminUserId(userId: string): Promise<Ngo | null> {
    const { data, error } = await this.admin
      .from('ngos')
      .select('*')
      .eq('admin_user_id', userId)
      .maybeSingle();
    if (error) throw new Error(`Supabase findNgoByAdminUserId failed: ${error.message}`);
    return data ? mapNgoRow(data) : null;
  }

  async listNgos(status?: NgoVerificationStatus): Promise<Ngo[]> {
    let query = this.admin.from('ngos').select('*').order('created_at', { ascending: false });
    if (status) query = query.eq('verification_status', status);
    const { data, error } = await query;
    if (error) throw new Error(`Supabase listNgos failed: ${error.message}`);
    return (data ?? []).map(mapNgoRow);
  }

  async updateNgoVerification(
    ngoId: string,
    reviewerId: string,
    newStatus: NgoVerificationStatus,
    reviewNotes: string
  ): Promise<Ngo> {
    const existing = await this.findNgoById(ngoId);
    if (!existing) throw new NotFoundError('NGO not found', 'NGO_NOT_FOUND');

    const { data, error } = await this.admin
      .from('ngos')
      .update({
        verification_status: newStatus,
        verified_at: newStatus === 'VERIFIED' ? new Date().toISOString() : existing.verifiedAt,
        verified_by: reviewerId,
      })
      .eq('id', ngoId)
      .select('*')
      .single();
    if (error) throw new Error(`Supabase updateNgoVerification failed: ${error.message}`);

    await this.admin.from('ngo_verifications').insert({
      ngo_id: ngoId,
      reviewer_id: reviewerId,
      previous_status: existing.verificationStatus,
      new_status: newStatus,
      review_notes: reviewNotes,
    });

    return mapNgoRow(data);
  }

  async listNgoVerifications(ngoId: string): Promise<NgoVerificationRecord[]> {
    const { data, error } = await this.admin
      .from('ngo_verifications')
      .select('*')
      .eq('ngo_id', ngoId)
      .order('created_at', { ascending: false });
    if (error) throw new Error(`Supabase listNgoVerifications failed: ${error.message}`);
    return (data ?? []).map((row) => ({
      id: String(row.id),
      ngoId: String(row.ngo_id),
      reviewerId: row.reviewer_id ? String(row.reviewer_id) : null,
      previousStatus: row.previous_status as NgoVerificationStatus,
      newStatus: row.new_status as NgoVerificationStatus,
      documentPaths: Array.isArray(row.document_paths) ? row.document_paths.map(String) : [],
      reviewNotes: row.review_notes ? String(row.review_notes) : null,
      createdAt: String(row.created_at),
    }));
  }

  async claimRequestAtomic(
    requestId: string,
    ngoId: string,
    actorId: string,
    notes?: string
  ): Promise<RequestAssignment> {
    const { data, error } = await this.admin.rpc('claim_assistance_request', {
      p_request_id: requestId,
      p_ngo_id: ngoId,
      p_actor_id: actorId,
      p_notes: notes ?? null,
    });

    if (error) {
      if (error.message.includes('REQUEST_ALREADY_CLAIMED')) {
        throw new ConflictError(
          'This request has already been accepted by another verified NGO',
          'REQUEST_ALREADY_CLAIMED'
        );
      }
      if (error.message.includes('NGO_NOT_VERIFIED')) {
        throw new ForbiddenError('Only verified NGOs can accept requests', 'NGO_NOT_VERIFIED');
      }
      if (error.message.includes('REQUEST_NOT_FOUND')) {
        throw new NotFoundError('Assistance request not found', 'REQUEST_NOT_FOUND');
      }
      throw new Error(`Atomic claim RPC failed: ${error.message}`);
    }

    const row = Array.isArray(data) ? data[0] : data;
    const ngo = await this.findNgoById(ngoId);
    return {
      id: String(row.assignment_id),
      requestId: String(row.request_id),
      ngoId: String(row.ngo_id),
      ngoName: ngo?.organisationName,
      assignedBy: actorId,
      isActive: true,
      acceptedAt: String(row.accepted_at),
      completedAt: null,
      notes: notes ?? null,
    };
  }

  async getActiveAssignment(requestId: string): Promise<RequestAssignment | null> {
    const { data, error } = await this.admin
      .from('request_assignments')
      .select('*, ngos(organisation_name, country_code, phone_number)')
      .eq('request_id', requestId)
      .eq('is_active', true)
      .maybeSingle();

    if (error) throw new Error(`Supabase getActiveAssignment failed: ${error.message}`);
    if (!data) return null;

    const ngoInfo = data.ngos as { organisation_name?: string; country_code?: string; phone_number?: string } | null;
    return {
      id: String(data.id),
      requestId: String(data.request_id),
      ngoId: String(data.ngo_id),
      ngoName: ngoInfo?.organisation_name,
      ngoPhoneMasked: ngoInfo?.phone_number
        ? `${ngoInfo.country_code ?? ''}••••${ngoInfo.phone_number.slice(-4)}`
        : undefined,
      assignedBy: String(data.assigned_by),
      isActive: Boolean(data.is_active),
      acceptedAt: String(data.accepted_at),
      completedAt: data.completed_at ? String(data.completed_at) : null,
      notes: data.notes ? String(data.notes) : null,
    };
  }

  async completeActiveAssignment(requestId: string, ngoId: string): Promise<void> {
    const { error } = await this.admin
      .from('request_assignments')
      .update({ completed_at: new Date().toISOString() })
      .eq('request_id', requestId)
      .eq('ngo_id', ngoId)
      .eq('is_active', true);
    if (error) throw new Error(`Supabase completeActiveAssignment failed: ${error.message}`);
  }

  async listAssignmentsForNgo(ngoId: string): Promise<RequestAssignment[]> {
    const { data, error } = await this.admin
      .from('request_assignments')
      .select('*')
      .eq('ngo_id', ngoId)
      .order('accepted_at', { ascending: false });
    if (error) throw new Error(`Supabase listAssignmentsForNgo failed: ${error.message}`);
    return (data ?? []).map((row) => ({
      id: String(row.id),
      requestId: String(row.request_id),
      ngoId: String(row.ngo_id),
      assignedBy: String(row.assigned_by),
      isActive: Boolean(row.is_active),
      acceptedAt: String(row.accepted_at),
      completedAt: row.completed_at ? String(row.completed_at) : null,
      notes: row.notes ? String(row.notes) : null,
    }));
  }

  async listVolunteersForNgo(ngoId: string): Promise<NgoVolunteerSummary[]> {
    const { data, error } = await this.admin
      .from('volunteers')
      .select('id, user_id, service_area, profiles(full_name, phone_e164), volunteer_availability(is_available)')
      .eq('ngo_id', ngoId);
    if (error) throw new Error(`Supabase listVolunteersForNgo failed: ${error.message}`);
    return (data ?? []).map((row) => {
      const profile = row.profiles as { full_name?: string; phone_e164?: string } | null;
      const avail = row.volunteer_availability as { is_available?: boolean } | null;
      return {
        volunteerId: String(row.id),
        userId: String(row.user_id),
        fullName: profile?.full_name ?? 'Volunteer',
        phoneE164: profile?.phone_e164 ?? '',
        serviceArea: String(row.service_area),
        isAvailable: avail?.is_available ?? true,
      };
    });
  }

  async assignVolunteerToRequest(input: {
    requestId: string;
    volunteerId: string;
    ngoId: string;
    assignedBy: string;
    notes?: string;
  }) {
    const { data, error } = await this.admin
      .from('volunteer_assignments')
      .upsert(
        {
          request_id: input.requestId,
          volunteer_id: input.volunteerId,
          ngo_id: input.ngoId,
          assigned_by: input.assignedBy,
          status: 'ASSIGNED',
          progress_notes: input.notes ?? null,
        },
        { onConflict: 'request_id,volunteer_id' }
      )
      .select('id, request_id, volunteer_id, status')
      .single();
    if (error) throw new Error(`Supabase assignVolunteerToRequest failed: ${error.message}`);
    return {
      id: String(data.id),
      requestId: String(data.request_id),
      volunteerId: String(data.volunteer_id),
      status: String(data.status),
    };
  }

  async createRequestMessage(input: {
    requestId: string;
    senderId: string | null;
    senderRole: UserRole;
    messageText: string;
    attachmentPath?: string | null;
  }): Promise<RequestMessage> {
    const { data, error } = await this.admin
      .from('request_messages')
      .insert({
        request_id: input.requestId,
        sender_id: input.senderId,
        sender_role: input.senderRole,
        message_text: input.messageText,
        attachment_path: input.attachmentPath ?? null,
      })
      .select('*')
      .single();
    if (error) throw new Error(`Supabase createRequestMessage failed: ${error.message}`);
    return {
      id: String(data.id),
      requestId: String(data.request_id),
      senderId: data.sender_id ? String(data.sender_id) : null,
      senderRole: data.sender_role as UserRole,
      messageText: String(data.message_text),
      attachmentPath: data.attachment_path ? String(data.attachment_path) : null,
      createdAt: String(data.created_at),
    };
  }

  async listRequestMessages(requestId: string): Promise<RequestMessage[]> {
    const { data, error } = await this.admin
      .from('request_messages')
      .select('*')
      .eq('request_id', requestId)
      .order('created_at', { ascending: true });
    if (error) throw new Error(`Supabase listRequestMessages failed: ${error.message}`);
    return (data ?? []).map((row) => ({
      id: String(row.id),
      requestId: String(row.request_id),
      senderId: row.sender_id ? String(row.sender_id) : null,
      senderRole: row.sender_role as UserRole,
      messageText: String(row.message_text),
      attachmentPath: row.attachment_path ? String(row.attachment_path) : null,
      createdAt: String(row.created_at),
    }));
  }

  async createNotification(input: {
    userId: string;
    title: string;
    body: string;
    notificationType: string;
    referenceType?: string | null;
    referenceId?: string | null;
  }): Promise<NotificationItem> {
    const { data, error } = await this.admin
      .from('notifications')
      .insert({
        user_id: input.userId,
        title: input.title,
        body: input.body,
        notification_type: input.notificationType,
        reference_type: input.referenceType ?? null,
        reference_id: input.referenceId ?? null,
      })
      .select('*')
      .single();
    if (error) throw new Error(`Supabase createNotification failed: ${error.message}`);
    return {
      id: String(data.id),
      userId: String(data.user_id),
      title: String(data.title),
      body: String(data.body),
      notificationType: String(data.notification_type),
      referenceType: data.reference_type ? String(data.reference_type) : null,
      referenceId: data.reference_id ? String(data.reference_id) : null,
      isRead: Boolean(data.is_read),
      readAt: data.read_at ? String(data.read_at) : null,
      createdAt: String(data.created_at),
    };
  }

  async listNotifications(userId: string): Promise<NotificationItem[]> {
    const { data, error } = await this.admin
      .from('notifications')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(50);
    if (error) throw new Error(`Supabase listNotifications failed: ${error.message}`);
    return (data ?? []).map((row) => ({
      id: String(row.id),
      userId: String(row.user_id),
      title: String(row.title),
      body: String(row.body),
      notificationType: String(row.notification_type),
      referenceType: row.reference_type ? String(row.reference_type) : null,
      referenceId: row.reference_id ? String(row.reference_id) : null,
      isRead: Boolean(row.is_read),
      readAt: row.read_at ? String(row.read_at) : null,
      createdAt: String(row.created_at),
    }));
  }

  async markNotificationRead(userId: string, notificationId: string): Promise<NotificationItem> {
    const { data, error } = await this.admin
      .from('notifications')
      .update({ is_read: true, read_at: new Date().toISOString() })
      .eq('id', notificationId)
      .eq('user_id', userId)
      .select('*')
      .maybeSingle();
    if (error) throw new Error(`Supabase markNotificationRead failed: ${error.message}`);
    if (!data) throw new NotFoundError('Notification not found');
    return {
      id: String(data.id),
      userId: String(data.user_id),
      title: String(data.title),
      body: String(data.body),
      notificationType: String(data.notification_type),
      referenceType: data.reference_type ? String(data.reference_type) : null,
      referenceId: data.reference_id ? String(data.reference_id) : null,
      isRead: Boolean(data.is_read),
      readAt: data.read_at ? String(data.read_at) : null,
      createdAt: String(data.created_at),
    };
  }

  async getNgoDashboardStats(ngoId: string): Promise<NgoDashboardStats> {
    const [allReqs, assignments, resourcesRes, volunteersRes] = await Promise.all([
      this.admin.from('assistance_requests').select('id, status, priority'),
      this.admin.from('request_assignments').select('request_id, is_active').eq('ngo_id', ngoId),
      this.admin
        .from('resources')
        .select('available_quantity, reorder_threshold')
        .eq('ngo_id', ngoId),
      this.admin
        .from('volunteers')
        .select('id, volunteer_availability(is_available)')
        .eq('ngo_id', ngoId),
    ]);

    const reqRows = allReqs.data ?? [];
    const ngoReqIds = new Set((assignments.data ?? []).map((a) => String(a.request_id)));
    const ngoReqs = reqRows.filter((r) => ngoReqIds.has(String(r.id)));
    const resRows = resourcesRes.data ?? [];
    const volRows = volunteersRes.data ?? [];

    return {
      totalRequests: reqRows.length,
      criticalRequests: reqRows.filter((r) => r.priority === 'CRITICAL').length,
      pendingRequests: reqRows.filter((r) =>
        ['PENDING', 'UNDER_REVIEW', 'VERIFIED'].includes(String(r.status))
      ).length,
      acceptedRequests: ngoReqs.length,
      activeOperations: ngoReqs.filter((r) =>
        ['ACCEPTED', 'IN_PROGRESS'].includes(String(r.status))
      ).length,
      completedOperations: ngoReqs.filter((r) =>
        ['RESOLVED', 'COMPLETED'].includes(String(r.status))
      ).length,
      availableResources: resRows.reduce((sum, r) => sum + Number(r.available_quantity ?? 0), 0),
      resourceShortages: resRows.filter(
        (r) => Number(r.available_quantity ?? 0) <= Number(r.reorder_threshold ?? 0)
      ).length,
      totalVolunteers: volRows.length,
      availableVolunteers: volRows.filter(
        (v) => (v.volunteer_availability as { is_available?: boolean } | null)?.is_available !== false
      ).length,
      assignedVolunteers: 0,
    };
  }
}

export class InMemoryOperationsRepository implements IOperationsRepository {
  private requests = new Map<string, AssistanceRequest>();
  private statusHistory = new Map<string, RequestStatusHistoryEntry[]>();
  private attachments = new Map<string, ImageAttachment[]>();
  private ngos = new Map<string, Ngo>();
  private ngoVerifications = new Map<string, NgoVerificationRecord[]>();
  private assignments = new Map<string, RequestAssignment>();
  private activeAssignmentByRequest = new Map<string, string>();
  private messages = new Map<string, RequestMessage[]>();
  private notifications = new Map<string, NotificationItem[]>();
  private volunteers = new Map<string, NgoVolunteerSummary>();
  private volunteerAssignments: Array<{
    id: string;
    requestId: string;
    volunteerId: string;
    ngoId: string;
    assignedBy: string;
    status: string;
    notes?: string;
  }> = [];

  /** Helper for automated tests / dev seeding of NGO volunteers */
  public seedVolunteer(ngoId: string, summary: NgoVolunteerSummary): void {
    this.volunteers.set(`${ngoId}:${summary.volunteerId}`, summary);
  }

  async createRequest(input: CreateRequestInput): Promise<AssistanceRequest> {
    const now = new Date().toISOString();
    const record: AssistanceRequest = {
      id: crypto.randomUUID(),
      referenceCode: input.referenceCode,
      requesterId: input.requesterId,
      isAnonymous: input.isAnonymous,
      trackingTokenHash: input.trackingTokenHash,
      disasterId: null,
      disasterType: input.disasterType,
      categories: [...input.categories],
      description: input.description,
      affectedPeopleCount: input.affectedPeopleCount,
      latitude: input.latitude,
      longitude: input.longitude,
      manualLocation: input.manualLocation,
      landmark: input.landmark,
      contactMethod: input.contactMethod,
      contactPhoneMasked: input.contactPhoneMasked,
      specialRequirements: input.specialRequirements,
      status: 'PENDING',
      priority: input.priority,
      isSyncedOffline: false,
      clientDraftId: input.clientDraftId ?? null,
      createdAt: now,
      updatedAt: now,
    };
    this.requests.set(record.id, record);
    this.statusHistory.set(record.id, [
      {
        id: crypto.randomUUID(),
        requestId: record.id,
        previousStatus: null,
        newStatus: 'PENDING',
        changedBy: input.requesterId,
        note: 'Assistance request submitted',
        createdAt: now,
      },
    ]);
    return { ...record };
  }

  async findRequestById(id: string): Promise<AssistanceRequest | null> {
    const r = this.requests.get(id);
    return r ? { ...r } : null;
  }

  async findRequestByReferenceOrId(referenceOrId: string): Promise<AssistanceRequest | null> {
    const direct = this.requests.get(referenceOrId);
    if (direct) return { ...direct };
    for (const r of this.requests.values()) {
      if (r.referenceCode === referenceOrId) return { ...r };
    }
    return null;
  }

  async findRequestByClientDraftId(clientDraftId: string): Promise<AssistanceRequest | null> {
    for (const r of this.requests.values()) {
      if (r.clientDraftId === clientDraftId) return { ...r };
    }
    return null;
  }

  async listRequests(filter: RequestListFilter): Promise<AssistanceRequest[]> {
    let items = Array.from(this.requests.values());
    if (filter.requesterId) items = items.filter((r) => r.requesterId === filter.requesterId);
    if (filter.status) items = items.filter((r) => r.status === filter.status);
    if (filter.priority) items = items.filter((r) => r.priority === filter.priority);
    if (filter.category) items = items.filter((r) => r.categories.includes(filter.category!));
    if (filter.regionQuery) {
      const rq = filter.regionQuery.toLowerCase();
      items = items.filter(
        (r) =>
          r.manualLocation.toLowerCase().includes(rq) ||
          (r.landmark && r.landmark.toLowerCase().includes(rq))
      );
    }
    if (filter.search) {
      const q = filter.search.toLowerCase();
      items = items.filter(
        (r) =>
          r.referenceCode.toLowerCase().includes(q) ||
          r.description.toLowerCase().includes(q) ||
          r.manualLocation.toLowerCase().includes(q)
      );
    }
    return items
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((r) => ({ ...r }));
  }

  async updateRequestStatus(
    requestId: string,
    previousStatus: RequestStatus,
    newStatus: RequestStatus,
    changedBy: string | null,
    note: string | null
  ): Promise<AssistanceRequest> {
    const existing = this.requests.get(requestId);
    if (!existing) throw new NotFoundError('Assistance request not found', 'REQUEST_NOT_FOUND');

    const now = new Date().toISOString();
    const updated: AssistanceRequest = {
      ...existing,
      status: newStatus,
      updatedAt: now,
    };
    this.requests.set(requestId, updated);

    const history = this.statusHistory.get(requestId) ?? [];
    history.push({
      id: crypto.randomUUID(),
      requestId,
      previousStatus,
      newStatus,
      changedBy,
      note,
      createdAt: now,
    });
    this.statusHistory.set(requestId, history);

    return { ...updated };
  }

  async getRequestStatusHistory(requestId: string): Promise<RequestStatusHistoryEntry[]> {
    return (this.statusHistory.get(requestId) ?? []).map((h) => ({ ...h }));
  }

  async addImageAttachment(input: {
    requestId: string;
    uploadedBy: string | null;
    storageBucket: string;
    storagePath: string;
    mimeType: string;
    sizeBytes: number;
  }): Promise<ImageAttachment> {
    const att: ImageAttachment = {
      id: crypto.randomUUID(),
      requestId: input.requestId,
      uploadedBy: input.uploadedBy,
      storageBucket: input.storageBucket,
      storagePath: input.storagePath,
      mimeType: input.mimeType,
      sizeBytes: input.sizeBytes,
      createdAt: new Date().toISOString(),
    };
    const list = this.attachments.get(input.requestId) ?? [];
    list.push(att);
    this.attachments.set(input.requestId, list);
    return { ...att };
  }

  async listImageAttachments(requestId: string): Promise<ImageAttachment[]> {
    return (this.attachments.get(requestId) ?? []).map((a) => ({ ...a }));
  }

  async createNgo(input: CreateNgoInput): Promise<Ngo> {
    for (const ngo of this.ngos.values()) {
      if (ngo.registrationNumber === input.registrationNumber) {
        throw new ConflictError('Registration number already exists', 'NGO_REG_EXISTS');
      }
      if (ngo.adminUserId === input.adminUserId) {
        throw new ConflictError('An NGO is already registered for this user', 'NGO_USER_EXISTS');
      }
    }

    const now = new Date().toISOString();
    const ngo: Ngo = {
      id: crypto.randomUUID(),
      adminUserId: input.adminUserId,
      organisationName: input.organisationName,
      registrationNumber: input.registrationNumber,
      contactPerson: input.contactPerson,
      countryCode: input.countryCode,
      phoneNumber: input.phoneNumber,
      email: input.email,
      address: input.address,
      operationalRegions: [...input.operationalRegions],
      assistanceCategories: [...input.assistanceCategories],
      description: input.description,
      verificationStatus: 'PENDING',
      verifiedAt: null,
      verifiedBy: null,
      createdAt: now,
      updatedAt: now,
    };
    this.ngos.set(ngo.id, ngo);
    this.ngoVerifications.set(ngo.id, [
      {
        id: crypto.randomUUID(),
        ngoId: ngo.id,
        reviewerId: null,
        previousStatus: 'PENDING',
        newStatus: 'PENDING',
        documentPaths: [...input.documentPaths],
        reviewNotes: 'Initial NGO registration submitted',
        createdAt: now,
      },
    ]);
    return { ...ngo };
  }

  async findNgoById(ngoId: string): Promise<Ngo | null> {
    const n = this.ngos.get(ngoId);
    return n ? { ...n } : null;
  }

  async findNgoByAdminUserId(userId: string): Promise<Ngo | null> {
    for (const ngo of this.ngos.values()) {
      if (ngo.adminUserId === userId) return { ...ngo };
    }
    return null;
  }

  async listNgos(status?: NgoVerificationStatus): Promise<Ngo[]> {
    let items = Array.from(this.ngos.values());
    if (status) items = items.filter((n) => n.verificationStatus === status);
    return items
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((n) => ({ ...n }));
  }

  async updateNgoVerification(
    ngoId: string,
    reviewerId: string,
    newStatus: NgoVerificationStatus,
    reviewNotes: string
  ): Promise<Ngo> {
    const existing = this.ngos.get(ngoId);
    if (!existing) throw new NotFoundError('NGO not found', 'NGO_NOT_FOUND');

    const now = new Date().toISOString();
    const updated: Ngo = {
      ...existing,
      verificationStatus: newStatus,
      verifiedAt: newStatus === 'VERIFIED' ? now : existing.verifiedAt,
      verifiedBy: reviewerId,
      updatedAt: now,
    };
    this.ngos.set(ngoId, updated);

    const history = this.ngoVerifications.get(ngoId) ?? [];
    history.unshift({
      id: crypto.randomUUID(),
      ngoId,
      reviewerId,
      previousStatus: existing.verificationStatus,
      newStatus,
      documentPaths: [],
      reviewNotes,
      createdAt: now,
    });
    this.ngoVerifications.set(ngoId, history);

    return { ...updated };
  }

  async listNgoVerifications(ngoId: string): Promise<NgoVerificationRecord[]> {
    return (this.ngoVerifications.get(ngoId) ?? []).map((v) => ({ ...v }));
  }

  async claimRequestAtomic(
    requestId: string,
    ngoId: string,
    actorId: string,
    notes?: string
  ): Promise<RequestAssignment> {
    const ngo = this.ngos.get(ngoId);
    if (!ngo) throw new NotFoundError('NGO not found', 'NGO_NOT_FOUND');
    if (ngo.verificationStatus !== 'VERIFIED') {
      throw new ForbiddenError('Only verified NGOs can accept operational requests', 'NGO_NOT_VERIFIED');
    }

    const req = this.requests.get(requestId);
    if (!req) throw new NotFoundError('Assistance request not found', 'REQUEST_NOT_FOUND');

    if (['CANCELLED', 'REJECTED', 'COMPLETED', 'RESOLVED'].includes(req.status)) {
      throw new ConflictError('Request is closed and cannot be claimed', 'REQUEST_NOT_CLAIMABLE');
    }

    if (this.activeAssignmentByRequest.has(requestId)) {
      throw new ConflictError(
        'This request has already been accepted by another verified NGO',
        'REQUEST_ALREADY_CLAIMED'
      );
    }

    const now = new Date().toISOString();
    const assignment: RequestAssignment = {
      id: crypto.randomUUID(),
      requestId,
      ngoId,
      ngoName: ngo.organisationName,
      ngoPhoneMasked: `${ngo.countryCode}••••${ngo.phoneNumber.slice(-4)}`,
      assignedBy: actorId,
      isActive: true,
      acceptedAt: now,
      completedAt: null,
      notes: notes ?? null,
    };

    this.assignments.set(assignment.id, assignment);
    this.activeAssignmentByRequest.set(requestId, assignment.id);

    await this.updateRequestStatus(
      requestId,
      req.status,
      'ACCEPTED',
      actorId,
      notes ?? `Accepted by ${ngo.organisationName}`
    );

    return { ...assignment };
  }

  async getActiveAssignment(requestId: string): Promise<RequestAssignment | null> {
    const assignmentId = this.activeAssignmentByRequest.get(requestId);
    if (!assignmentId) return null;
    const a = this.assignments.get(assignmentId);
    return a ? { ...a } : null;
  }

  async completeActiveAssignment(requestId: string, ngoId: string): Promise<void> {
    const assignmentId = this.activeAssignmentByRequest.get(requestId);
    if (!assignmentId) return;
    const existing = this.assignments.get(assignmentId);
    if (existing && existing.ngoId === ngoId) {
      this.assignments.set(assignmentId, {
        ...existing,
        completedAt: new Date().toISOString(),
      });
    }
  }

  async listAssignmentsForNgo(ngoId: string): Promise<RequestAssignment[]> {
    return Array.from(this.assignments.values())
      .filter((a) => a.ngoId === ngoId)
      .map((a) => ({ ...a }));
  }

  async listVolunteersForNgo(ngoId: string): Promise<NgoVolunteerSummary[]> {
    const items: NgoVolunteerSummary[] = [];
    for (const [key, vol] of this.volunteers.entries()) {
      if (key.startsWith(`${ngoId}:`)) items.push({ ...vol });
    }
    return items;
  }

  async assignVolunteerToRequest(input: {
    requestId: string;
    volunteerId: string;
    ngoId: string;
    assignedBy: string;
    notes?: string;
  }) {
    const entry = {
      id: crypto.randomUUID(),
      requestId: input.requestId,
      volunteerId: input.volunteerId,
      ngoId: input.ngoId,
      assignedBy: input.assignedBy,
      status: 'ASSIGNED',
      notes: input.notes,
    };
    this.volunteerAssignments.push(entry);
    return entry;
  }

  async createRequestMessage(input: {
    requestId: string;
    senderId: string | null;
    senderRole: UserRole;
    senderName?: string;
    messageText: string;
    attachmentPath?: string | null;
  }): Promise<RequestMessage> {
    const msg: RequestMessage = {
      id: crypto.randomUUID(),
      requestId: input.requestId,
      senderId: input.senderId,
      senderRole: input.senderRole,
      senderName: input.senderName,
      messageText: input.messageText,
      attachmentPath: input.attachmentPath ?? null,
      createdAt: new Date().toISOString(),
    };
    const list = this.messages.get(input.requestId) ?? [];
    list.push(msg);
    this.messages.set(input.requestId, list);
    return { ...msg };
  }

  async listRequestMessages(requestId: string): Promise<RequestMessage[]> {
    return (this.messages.get(requestId) ?? []).map((m) => ({ ...m }));
  }

  async createNotification(input: {
    userId: string;
    title: string;
    body: string;
    notificationType: string;
    referenceType?: string | null;
    referenceId?: string | null;
  }): Promise<NotificationItem> {
    const notif: NotificationItem = {
      id: crypto.randomUUID(),
      userId: input.userId,
      title: input.title,
      body: input.body,
      notificationType: input.notificationType,
      referenceType: input.referenceType ?? null,
      referenceId: input.referenceId ?? null,
      isRead: false,
      readAt: null,
      createdAt: new Date().toISOString(),
    };
    const list = this.notifications.get(input.userId) ?? [];
    list.unshift(notif);
    this.notifications.set(input.userId, list);
    return { ...notif };
  }

  async listNotifications(userId: string): Promise<NotificationItem[]> {
    return (this.notifications.get(userId) ?? []).map((n) => ({ ...n }));
  }

  async markNotificationRead(userId: string, notificationId: string): Promise<NotificationItem> {
    const list = this.notifications.get(userId) ?? [];
    const idx = list.findIndex((n) => n.id === notificationId);
    if (idx === -1) throw new NotFoundError('Notification not found');
    const updated: NotificationItem = {
      ...list[idx]!,
      isRead: true,
      readAt: new Date().toISOString(),
    };
    list[idx] = updated;
    this.notifications.set(userId, list);
    return { ...updated };
  }

  async getNgoDashboardStats(ngoId: string): Promise<NgoDashboardStats> {
    const allReqs = Array.from(this.requests.values());
    const ngoAssignments = await this.listAssignmentsForNgo(ngoId);
    const ngoReqIds = new Set(ngoAssignments.map((a) => a.requestId));
    const ngoReqs = allReqs.filter((r) => ngoReqIds.has(r.id));
    const vols = await this.listVolunteersForNgo(ngoId);

    return {
      totalRequests: allReqs.length,
      criticalRequests: allReqs.filter((r) => r.priority === 'CRITICAL').length,
      pendingRequests: allReqs.filter((r) =>
        ['PENDING', 'UNDER_REVIEW', 'VERIFIED'].includes(r.status)
      ).length,
      acceptedRequests: ngoReqs.length,
      activeOperations: ngoReqs.filter((r) => ['ACCEPTED', 'IN_PROGRESS'].includes(r.status)).length,
      completedOperations: ngoReqs.filter((r) => ['RESOLVED', 'COMPLETED'].includes(r.status)).length,
      availableResources: 0,
      resourceShortages: 0,
      totalVolunteers: vols.length,
      availableVolunteers: vols.filter((v) => v.isAvailable).length,
      assignedVolunteers: this.volunteerAssignments.filter((va) => va.ngoId === ngoId).length,
    };
  }
}
