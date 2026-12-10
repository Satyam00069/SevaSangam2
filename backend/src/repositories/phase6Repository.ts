import crypto from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { ReliefCentre } from '../types/aiAndAnalytics.js';
import type { PriorityLevel } from '../types/operations.js';
import type {
  ResourceCategory,
  ResourceItem,
  ResourceTransaction,
  VolunteerProfile,
  VolunteerSkill,
  VolunteerTaskAssignment,
  Warehouse,
} from '../types/resourcesAndVolunteers.js';
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from '../utils/errors.js';
import type { IAuthRepository } from './authRepository.js';
import type { IOperationsRepository } from './operationsRepository.js';

export interface RouteHazard {
  id: string;
  reportedBy: string | null;
  title: string;
  description: string;
  latitude: number;
  longitude: number;
  severity: PriorityLevel;
  isResolved: boolean;
  createdAt: string;
}

export interface EmergencyAnnouncement {
  id: string;
  disasterId: string | null;
  title: string;
  message: string;
  targetRegions: string[];
  severity: PriorityLevel;
  publishedBy: string;
  isActive: boolean;
  createdAt: string;
}

export interface IPhase6Repository {
  // Volunteers
  upsertVolunteerProfile(input: {
    userId: string;
    ngoId: string | null;
    experienceYears: number;
    serviceArea: string;
    languages: string[];
    skills: VolunteerSkill[];
    emergencyContactName: string;
    emergencyContactPhone: string;
  }): Promise<VolunteerProfile>;
  findVolunteerByUserId(userId: string): Promise<VolunteerProfile | null>;
  listVolunteers(ngoId?: string): Promise<VolunteerProfile[]>;
  verifyVolunteer(
    volunteerId: string,
    reviewerId: string,
    isVerified: boolean,
    ngoId?: string | null
  ): Promise<VolunteerProfile>;
  setVolunteerAvailability(
    userId: string,
    isAvailable: boolean,
    notes?: string
  ): Promise<VolunteerProfile>;
  listVolunteerTasks(volunteerId: string): Promise<VolunteerTaskAssignment[]>;
  updateVolunteerTask(
    assignmentId: string,
    volunteerId: string,
    patch: {
      status: VolunteerTaskAssignment['status'];
      progressNotes?: string;
      completionReport?: string;
    }
  ): Promise<VolunteerTaskAssignment>;

  // Warehouses & Resources (atomic stock)
  createWarehouse(input: {
    ngoId: string;
    name: string;
    address: string;
    latitude?: number | null;
    longitude?: number | null;
  }): Promise<Warehouse>;
  listWarehouses(ngoId: string): Promise<Warehouse[]>;
  createResource(input: {
    ngoId: string;
    warehouseId: string;
    category: ResourceCategory;
    itemName: string;
    unit: string;
    initialQuantity: number;
    reorderThreshold: number;
    actorId: string;
  }): Promise<ResourceItem>;
  listResources(ngoId: string): Promise<ResourceItem[]>;
  mutateStockAtomic(input: {
    resourceId: string;
    ngoId: string;
    actorId: string;
    transactionType: 'ADD' | 'RESERVE' | 'RELEASE' | 'DISPATCH' | 'DELIVER';
    quantity: number;
    requestId?: string | null;
    notes?: string | null;
  }): Promise<{ resource: ResourceItem; transaction: ResourceTransaction }>;
  listResourceTransactions(ngoId: string): Promise<ResourceTransaction[]>;

  // Relief Centres
  createReliefCentre(input: {
    name: string;
    centreType: ReliefCentre['centreType'];
    managedByNgoId: string | null;
    address: string;
    latitude: number;
    longitude: number;
    capacity: number;
    currentOccupancy: number;
    facilities: string[];
    operationalStatus: ReliefCentre['operationalStatus'];
    isPublished: boolean;
    publishedBy: string | null;
  }): Promise<ReliefCentre>;
  listReliefCentres(includeUnpublished: boolean): Promise<ReliefCentre[]>;
  updateReliefCentrePublish(
    centreId: string,
    actorId: string,
    patch: {
      isPublished: boolean;
      operationalStatus?: ReliefCentre['operationalStatus'];
      currentOccupancy?: number;
    }
  ): Promise<ReliefCentre>;

  // Phase 7 Route Hazards & Broadcasts
  createRouteHazard(input: {
    reportedBy: string | null;
    title: string;
    description: string;
    latitude: number;
    longitude: number;
    severity: PriorityLevel;
  }): Promise<RouteHazard>;
  listRouteHazards(): Promise<RouteHazard[]>;

  createAnnouncement(input: {
    disasterId?: string | null;
    title: string;
    message: string;
    targetRegions: string[];
    severity: PriorityLevel;
    publishedBy: string;
  }): Promise<EmergencyAnnouncement>;
  listAnnouncements(activeOnly?: boolean): Promise<EmergencyAnnouncement[]>;
}

export class SupabasePhase6Repository implements IPhase6Repository {
  constructor(private readonly admin: SupabaseClient) {}

  async upsertVolunteerProfile(input: {
    userId: string;
    ngoId: string | null;
    experienceYears: number;
    serviceArea: string;
    languages: string[];
    skills: VolunteerSkill[];
    emergencyContactName: string;
    emergencyContactPhone: string;
  }): Promise<VolunteerProfile> {
    const { data, error } = await this.admin
      .from('volunteers')
      .upsert(
        {
          user_id: input.userId,
          ngo_id: input.ngoId,
          experience_years: input.experienceYears,
          service_area: input.serviceArea,
          languages: input.languages,
          emergency_contact_name: input.emergencyContactName,
          emergency_contact_phone: input.emergencyContactPhone,
        },
        { onConflict: 'user_id' }
      )
      .select('*')
      .single();

    if (error) throw new Error(`Supabase upsertVolunteerProfile failed: ${error.message}`);

    await this.admin.from('volunteer_skills').delete().eq('volunteer_id', data.id);
    if (input.skills.length > 0) {
      await this.admin.from('volunteer_skills').insert(
        input.skills.map((skill) => ({
          volunteer_id: data.id,
          skill_name: skill,
        }))
      );
    }

    await this.admin
      .from('volunteer_availability')
      .upsert({ volunteer_id: data.id, is_available: true }, { onConflict: 'volunteer_id' });

    const vol = await this.findVolunteerByUserId(input.userId);
    if (!vol) throw new Error('Volunteer missing after upsert');
    return vol;
  }

  async findVolunteerByUserId(userId: string): Promise<VolunteerProfile | null> {
    const { data, error } = await this.admin
      .from('volunteers')
      .select(
        '*, profiles(full_name, phone_e164), ngos(organisation_name), volunteer_skills(skill_name), volunteer_availability(is_available, notes)'
      )
      .eq('user_id', userId)
      .maybeSingle();

    if (error) throw new Error(`Supabase findVolunteerByUserId failed: ${error.message}`);
    if (!data) return null;

    const p = data.profiles as { full_name?: string; phone_e164?: string } | null;
    const n = data.ngos as { organisation_name?: string } | null;
    const skills = Array.isArray(data.volunteer_skills)
      ? data.volunteer_skills.map((s: { skill_name: VolunteerSkill }) => s.skill_name)
      : [];
    const avail = data.volunteer_availability as { is_available?: boolean; notes?: string } | null;

    return {
      id: String(data.id),
      userId: String(data.user_id),
      fullName: p?.full_name ?? 'Volunteer',
      phoneE164: p?.phone_e164 ?? '',
      ngoId: data.ngo_id ? String(data.ngo_id) : null,
      ngoName: n?.organisation_name ?? null,
      experienceYears: Number(data.experience_years ?? 0),
      serviceArea: String(data.service_area),
      languages: Array.isArray(data.languages) ? data.languages.map(String) : ['en'],
      skills,
      emergencyContactName: String(data.emergency_contact_name),
      emergencyContactPhone: String(data.emergency_contact_phone),
      isVerified: Boolean(data.is_verified),
      isAvailable: avail?.is_available ?? true,
      availabilityNotes: avail?.notes ?? null,
      createdAt: String(data.created_at),
    };
  }

  async listVolunteers(ngoId?: string): Promise<VolunteerProfile[]> {
    let query = this.admin
      .from('volunteers')
      .select(
        '*, profiles(full_name, phone_e164), ngos(organisation_name), volunteer_skills(skill_name), volunteer_availability(is_available, notes)'
      )
      .order('created_at', { ascending: false });
    if (ngoId) query = query.eq('ngo_id', ngoId);
    const { data, error } = await query;
    if (error) throw new Error(`Supabase listVolunteers failed: ${error.message}`);

    return (data ?? []).map((row) => {
      const p = row.profiles as { full_name?: string; phone_e164?: string } | null;
      const n = row.ngos as { organisation_name?: string } | null;
      const skills = Array.isArray(row.volunteer_skills)
        ? row.volunteer_skills.map((s: { skill_name: VolunteerSkill }) => s.skill_name)
        : [];
      const avail = row.volunteer_availability as { is_available?: boolean; notes?: string } | null;
      return {
        id: String(row.id),
        userId: String(row.user_id),
        fullName: p?.full_name ?? 'Volunteer',
        phoneE164: p?.phone_e164 ?? '',
        ngoId: row.ngo_id ? String(row.ngo_id) : null,
        ngoName: n?.organisation_name ?? null,
        experienceYears: Number(row.experience_years ?? 0),
        serviceArea: String(row.service_area),
        languages: Array.isArray(row.languages) ? row.languages.map(String) : ['en'],
        skills,
        emergencyContactName: String(row.emergency_contact_name),
        emergencyContactPhone: String(row.emergency_contact_phone),
        isVerified: Boolean(row.is_verified),
        isAvailable: avail?.is_available ?? true,
        availabilityNotes: avail?.notes ?? null,
        createdAt: String(row.created_at),
      };
    });
  }

  async verifyVolunteer(
    volunteerId: string,
    reviewerId: string,
    isVerified: boolean,
    ngoId?: string | null
  ): Promise<VolunteerProfile> {
    const patch: Record<string, unknown> = {
      is_verified: isVerified,
      verified_by: reviewerId,
    };
    if (ngoId !== undefined) patch.ngo_id = ngoId;

    const { data, error } = await this.admin
      .from('volunteers')
      .update(patch)
      .eq('id', volunteerId)
      .select('user_id')
      .single();
    if (error) throw new Error(`Supabase verifyVolunteer failed: ${error.message}`);
    return (await this.findVolunteerByUserId(String(data.user_id)))!;
  }

  async setVolunteerAvailability(
    userId: string,
    isAvailable: boolean,
    notes?: string
  ): Promise<VolunteerProfile> {
    const vol = await this.findVolunteerByUserId(userId);
    if (!vol) throw new NotFoundError('Volunteer profile not found');

    await this.admin
      .from('volunteer_availability')
      .upsert(
        { volunteer_id: vol.id, is_available: isAvailable, notes: notes ?? null },
        { onConflict: 'volunteer_id' }
      );
    return (await this.findVolunteerByUserId(userId))!;
  }

  async listVolunteerTasks(volunteerId: string): Promise<VolunteerTaskAssignment[]> {
    const { data, error } = await this.admin
      .from('volunteer_assignments')
      .select(
        '*, ngos(organisation_name), assistance_requests(reference_code, manual_location, description)'
      )
      .eq('volunteer_id', volunteerId)
      .order('assigned_at', { ascending: false });
    if (error) throw new Error(`Supabase listVolunteerTasks failed: ${error.message}`);

    return (data ?? []).map((row) => {
      const ngo = row.ngos as { organisation_name?: string } | null;
      const req = row.assistance_requests as {
        reference_code?: string;
        manual_location?: string;
        description?: string;
      } | null;
      return {
        id: String(row.id),
        requestId: String(row.request_id),
        requestReferenceCode: req?.reference_code,
        requestLocation: req?.manual_location,
        requestDescription: req?.description,
        volunteerId: String(row.volunteer_id),
        ngoId: String(row.ngo_id),
        ngoName: ngo?.organisation_name,
        status: row.status,
        progressNotes: row.progress_notes ? String(row.progress_notes) : null,
        completionReport: row.completion_report ? String(row.completion_report) : null,
        assignedAt: String(row.assigned_at),
        updatedAt: String(row.updated_at),
      };
    });
  }

  async updateVolunteerTask(
    assignmentId: string,
    volunteerId: string,
    patch: {
      status: VolunteerTaskAssignment['status'];
      progressNotes?: string;
      completionReport?: string;
    }
  ): Promise<VolunteerTaskAssignment> {
    const { data, error } = await this.admin
      .from('volunteer_assignments')
      .update({
        status: patch.status,
        ...(patch.progressNotes !== undefined ? { progress_notes: patch.progressNotes } : {}),
        ...(patch.completionReport !== undefined
          ? { completion_report: patch.completionReport }
          : {}),
      })
      .eq('id', assignmentId)
      .eq('volunteer_id', volunteerId)
      .select('*')
      .maybeSingle();

    if (error) throw new Error(`Supabase updateVolunteerTask failed: ${error.message}`);
    if (!data) throw new NotFoundError('Volunteer task assignment not found');
    return {
      id: String(data.id),
      requestId: String(data.request_id),
      volunteerId: String(data.volunteer_id),
      ngoId: String(data.ngo_id),
      status: data.status,
      progressNotes: data.progress_notes ? String(data.progress_notes) : null,
      completionReport: data.completion_report ? String(data.completion_report) : null,
      assignedAt: String(data.assigned_at),
      updatedAt: String(data.updated_at),
    };
  }

  async createWarehouse(input: {
    ngoId: string;
    name: string;
    address: string;
    latitude?: number | null;
    longitude?: number | null;
  }): Promise<Warehouse> {
    const location =
      input.latitude !== null &&
      input.latitude !== undefined &&
      input.longitude !== null &&
      input.longitude !== undefined
        ? `POINT(${input.longitude} ${input.latitude})`
        : null;

    const { data, error } = await this.admin
      .from('warehouses')
      .insert({
        ngo_id: input.ngoId,
        name: input.name,
        address: input.address,
        location,
      })
      .select('*')
      .single();

    if (error) throw new Error(`Supabase createWarehouse failed: ${error.message}`);
    return {
      id: String(data.id),
      ngoId: String(data.ngo_id),
      name: String(data.name),
      address: String(data.address),
      latitude: input.latitude ?? null,
      longitude: input.longitude ?? null,
      isActive: Boolean(data.is_active),
      createdAt: String(data.created_at),
    };
  }

  async listWarehouses(ngoId: string): Promise<Warehouse[]> {
    const { data, error } = await this.admin
      .from('warehouses')
      .select('*')
      .eq('ngo_id', ngoId)
      .order('created_at', { ascending: false });
    if (error) throw new Error(`Supabase listWarehouses failed: ${error.message}`);
    return (data ?? []).map((row) => ({
      id: String(row.id),
      ngoId: String(row.ngo_id),
      name: String(row.name),
      address: String(row.address),
      latitude: null,
      longitude: null,
      isActive: Boolean(row.is_active),
      createdAt: String(row.created_at),
    }));
  }

  async createResource(input: {
    ngoId: string;
    warehouseId: string;
    category: ResourceCategory;
    itemName: string;
    unit: string;
    initialQuantity: number;
    reorderThreshold: number;
    actorId: string;
  }): Promise<ResourceItem> {
    const { data: wh } = await this.admin
      .from('warehouses')
      .select('id, ngo_id, name')
      .eq('id', input.warehouseId)
      .maybeSingle();
    if (!wh) throw new NotFoundError('Warehouse not found');
    if (String(wh.ngo_id) !== input.ngoId) {
      throw new ForbiddenError('Warehouse belongs to another NGO');
    }

    const { data, error } = await this.admin
      .from('resources')
      .insert({
        warehouse_id: input.warehouseId,
        ngo_id: input.ngoId,
        category: input.category,
        item_name: input.itemName,
        unit: input.unit,
        available_quantity: input.initialQuantity,
        reorder_threshold: input.reorderThreshold,
      })
      .select('*')
      .single();

    if (error) throw new Error(`Supabase createResource failed: ${error.message}`);

    if (input.initialQuantity > 0) {
      await this.admin.from('resource_transactions').insert({
        resource_id: data.id,
        actor_id: input.actorId,
        transaction_type: 'ADD',
        quantity: input.initialQuantity,
        notes: 'Initial inventory entry',
      });
    }

    return {
      id: String(data.id),
      warehouseId: String(data.warehouse_id),
      warehouseName: String(wh.name),
      ngoId: String(data.ngo_id),
      category: data.category as ResourceCategory,
      itemName: String(data.item_name),
      unit: String(data.unit),
      availableQuantity: Number(data.available_quantity),
      reservedQuantity: Number(data.reserved_quantity),
      dispatchedQuantity: Number(data.dispatched_quantity),
      reorderThreshold: Number(data.reorder_threshold),
      isShortage: Number(data.available_quantity) <= Number(data.reorder_threshold),
      updatedAt: String(data.updated_at),
    };
  }

  async listResources(ngoId: string): Promise<ResourceItem[]> {
    const { data, error } = await this.admin
      .from('resources')
      .select('*, warehouses(name)')
      .eq('ngo_id', ngoId)
      .order('updated_at', { ascending: false });
    if (error) throw new Error(`Supabase listResources failed: ${error.message}`);
    return (data ?? []).map((row) => {
      const wh = row.warehouses as { name?: string } | null;
      const avail = Number(row.available_quantity);
      const threshold = Number(row.reorder_threshold);
      return {
        id: String(row.id),
        warehouseId: String(row.warehouse_id),
        warehouseName: wh?.name,
        ngoId: String(row.ngo_id),
        category: row.category as ResourceCategory,
        itemName: String(row.item_name),
        unit: String(row.unit),
        availableQuantity: avail,
        reservedQuantity: Number(row.reserved_quantity),
        dispatchedQuantity: Number(row.dispatched_quantity),
        reorderThreshold: threshold,
        isShortage: avail <= threshold,
        updatedAt: String(row.updated_at),
      };
    });
  }

  async mutateStockAtomic(input: {
    resourceId: string;
    ngoId: string;
    actorId: string;
    transactionType: 'ADD' | 'RESERVE' | 'RELEASE' | 'DISPATCH' | 'DELIVER';
    quantity: number;
    requestId?: string | null;
    notes?: string | null;
  }): Promise<{ resource: ResourceItem; transaction: ResourceTransaction }> {
    const { data, error } = await this.admin.rpc('mutate_resource_stock', {
      p_resource_id: input.resourceId,
      p_ngo_id: input.ngoId,
      p_actor_id: input.actorId,
      p_tx_type: input.transactionType,
      p_quantity: input.quantity,
      p_request_id: input.requestId ?? null,
      p_notes: input.notes ?? null,
    });

    if (error) {
      if (error.message.includes('INSUFFICIENT')) {
        throw new ConflictError('Insufficient available or reserved stock', 'INSUFFICIENT_STOCK');
      }
      if (error.message.includes('NGO_BOUNDARY_VIOLATION')) {
        throw new ForbiddenError('Resource belongs to another NGO', 'NGO_BOUNDARY_VIOLATION');
      }
      if (error.message.includes('RESOURCE_NOT_FOUND')) {
        throw new NotFoundError('Resource not found');
      }
      throw new Error(`Atomic stock RPC failed: ${error.message}`);
    }

    const row = Array.isArray(data) ? data[0] : data;
    const resources = await this.listResources(input.ngoId);
    const resource = resources.find((r) => r.id === input.resourceId)!;
    return {
      resource,
      transaction: {
        id: String(row.transaction_id),
        resourceId: input.resourceId,
        requestId: input.requestId ?? null,
        actorId: input.actorId,
        transactionType: input.transactionType,
        quantity: input.quantity,
        notes: input.notes ?? null,
        createdAt: new Date().toISOString(),
      },
    };
  }

  async listResourceTransactions(ngoId: string): Promise<ResourceTransaction[]> {
    const { data, error } = await this.admin
      .from('resource_transactions')
      .select('*, resources!inner(ngo_id)')
      .eq('resources.ngo_id', ngoId)
      .order('created_at', { ascending: false })
      .limit(100);
    if (error) throw new Error(`Supabase listResourceTransactions failed: ${error.message}`);
    return (data ?? []).map((row) => ({
      id: String(row.id),
      resourceId: String(row.resource_id),
      requestId: row.request_id ? String(row.request_id) : null,
      actorId: String(row.actor_id),
      transactionType: row.transaction_type,
      quantity: Number(row.quantity),
      notes: row.notes ? String(row.notes) : null,
      createdAt: String(row.created_at),
    }));
  }

  async createReliefCentre(input: {
    name: string;
    centreType: ReliefCentre['centreType'];
    managedByNgoId: string | null;
    address: string;
    latitude: number;
    longitude: number;
    capacity: number;
    currentOccupancy: number;
    facilities: string[];
    operationalStatus: ReliefCentre['operationalStatus'];
    isPublished: boolean;
    publishedBy: string | null;
  }): Promise<ReliefCentre> {
    const { data, error } = await this.admin
      .from('relief_centres')
      .insert({
        name: input.name,
        centre_type: input.centreType,
        managed_by_ngo_id: input.managedByNgoId,
        address: input.address,
        latitude: input.latitude,
        longitude: input.longitude,
        location: `POINT(${input.longitude} ${input.latitude})`,
        capacity: input.capacity,
        current_occupancy: input.currentOccupancy,
        facilities: input.facilities,
        operational_status: input.operationalStatus,
        is_published: input.isPublished,
        published_by: input.publishedBy,
      })
      .select('*')
      .single();
    if (error) throw new Error(`Supabase createReliefCentre failed: ${error.message}`);
    return {
      id: String(data.id),
      name: String(data.name),
      centreType: data.centre_type,
      managedByNgoId: data.managed_by_ngo_id ? String(data.managed_by_ngo_id) : null,
      address: String(data.address),
      latitude: Number(data.latitude),
      longitude: Number(data.longitude),
      capacity: Number(data.capacity),
      currentOccupancy: Number(data.current_occupancy),
      facilities: Array.isArray(data.facilities) ? data.facilities.map(String) : [],
      operationalStatus: data.operational_status,
      isPublished: Boolean(data.is_published),
    };
  }

  async listReliefCentres(includeUnpublished: boolean): Promise<ReliefCentre[]> {
    let query = this.admin.from('relief_centres').select('*').order('created_at', { ascending: false });
    if (!includeUnpublished) query = query.eq('is_published', true);
    const { data, error } = await query;
    if (error) throw new Error(`Supabase listReliefCentres failed: ${error.message}`);
    return (data ?? []).map((row) => ({
      id: String(row.id),
      name: String(row.name),
      centreType: row.centre_type,
      managedByNgoId: row.managed_by_ngo_id ? String(row.managed_by_ngo_id) : null,
      address: String(row.address),
      latitude: Number(row.latitude),
      longitude: Number(row.longitude),
      capacity: Number(row.capacity),
      currentOccupancy: Number(row.current_occupancy),
      facilities: Array.isArray(row.facilities) ? row.facilities.map(String) : [],
      operationalStatus: row.operational_status,
      isPublished: Boolean(row.is_published),
    }));
  }

  async updateReliefCentrePublish(
    centreId: string,
    actorId: string,
    patch: {
      isPublished: boolean;
      operationalStatus?: ReliefCentre['operationalStatus'];
      currentOccupancy?: number;
    }
  ): Promise<ReliefCentre> {
    const updateObj: Record<string, unknown> = {
      is_published: patch.isPublished,
      published_by: patch.isPublished ? actorId : null,
    };
    if (patch.operationalStatus !== undefined) updateObj.operational_status = patch.operationalStatus;
    if (patch.currentOccupancy !== undefined) updateObj.current_occupancy = patch.currentOccupancy;

    const { data, error } = await this.admin
      .from('relief_centres')
      .update(updateObj)
      .eq('id', centreId)
      .select('*')
      .maybeSingle();
    if (error) throw new Error(`Supabase updateReliefCentrePublish failed: ${error.message}`);
    if (!data) throw new NotFoundError('Relief centre not found');
    return {
      id: String(data.id),
      name: String(data.name),
      centreType: data.centre_type,
      managedByNgoId: data.managed_by_ngo_id ? String(data.managed_by_ngo_id) : null,
      address: String(data.address),
      latitude: Number(data.latitude),
      longitude: Number(data.longitude),
      capacity: Number(data.capacity),
      currentOccupancy: Number(data.current_occupancy),
      facilities: Array.isArray(data.facilities) ? data.facilities.map(String) : [],
      operationalStatus: data.operational_status,
      isPublished: Boolean(data.is_published),
    };
  }

  async createRouteHazard(input: {
    reportedBy: string | null;
    title: string;
    description: string;
    latitude: number;
    longitude: number;
    severity: PriorityLevel;
  }): Promise<RouteHazard> {
    const { data, error } = await this.admin
      .from('route_hazards')
      .insert({
        reported_by: input.reportedBy,
        title: input.title,
        description: input.description,
        latitude: input.latitude,
        longitude: input.longitude,
        severity: input.severity,
      })
      .select('*')
      .single();
    if (error) throw new Error(`Supabase createRouteHazard failed: ${error.message}`);
    return {
      id: String(data.id),
      reportedBy: data.reported_by ? String(data.reported_by) : null,
      title: String(data.title),
      description: String(data.description),
      latitude: Number(data.latitude),
      longitude: Number(data.longitude),
      severity: data.severity as PriorityLevel,
      isResolved: Boolean(data.is_resolved),
      createdAt: String(data.created_at),
    };
  }

  async listRouteHazards(): Promise<RouteHazard[]> {
    const { data, error } = await this.admin
      .from('route_hazards')
      .select('*')
      .eq('is_resolved', false)
      .order('created_at', { ascending: false });
    if (error) throw new Error(`Supabase listRouteHazards failed: ${error.message}`);
    return (data ?? []).map((row) => ({
      id: String(row.id),
      reportedBy: row.reported_by ? String(row.reported_by) : null,
      title: String(row.title),
      description: String(row.description),
      latitude: Number(row.latitude),
      longitude: Number(row.longitude),
      severity: row.severity as PriorityLevel,
      isResolved: Boolean(row.is_resolved),
      createdAt: String(row.created_at),
    }));
  }

  async createAnnouncement(input: {
    disasterId?: string | null;
    title: string;
    message: string;
    targetRegions: string[];
    severity: PriorityLevel;
    publishedBy: string;
  }): Promise<EmergencyAnnouncement> {
    const { data, error } = await this.admin
      .from('emergency_announcements')
      .insert({
        disaster_id: input.disasterId ?? null,
        title: input.title,
        message: input.message,
        target_regions: input.targetRegions,
        severity: input.severity,
        published_by: input.publishedBy,
      })
      .select('*')
      .single();
    if (error) throw new Error(`Supabase createAnnouncement failed: ${error.message}`);
    return {
      id: String(data.id),
      disasterId: data.disaster_id ? String(data.disaster_id) : null,
      title: String(data.title),
      message: String(data.message),
      targetRegions: Array.isArray(data.target_regions) ? data.target_regions.map(String) : ['ALL'],
      severity: data.severity as PriorityLevel,
      publishedBy: String(data.published_by),
      isActive: Boolean(data.is_active),
      createdAt: String(data.created_at),
    };
  }

  async listAnnouncements(activeOnly = true): Promise<EmergencyAnnouncement[]> {
    let query = this.admin
      .from('emergency_announcements')
      .select('*')
      .order('created_at', { ascending: false });
    if (activeOnly) query = query.eq('is_active', true);
    const { data, error } = await query;
    if (error) throw new Error(`Supabase listAnnouncements failed: ${error.message}`);
    return (data ?? []).map((row) => ({
      id: String(row.id),
      disasterId: row.disaster_id ? String(row.disaster_id) : null,
      title: String(row.title),
      message: String(row.message),
      targetRegions: Array.isArray(row.target_regions) ? row.target_regions.map(String) : ['ALL'],
      severity: row.severity as PriorityLevel,
      publishedBy: String(row.published_by),
      isActive: Boolean(row.is_active),
      createdAt: String(row.created_at),
    }));
  }
}

export class InMemoryPhase6Repository implements IPhase6Repository {
  private volunteers = new Map<string, VolunteerProfile>();
  private tasks = new Map<string, VolunteerTaskAssignment>();
  private warehouses = new Map<string, Warehouse>();
  private resources = new Map<string, ResourceItem>();
  private transactions: ResourceTransaction[] = [];
  private reliefCentres = new Map<string, ReliefCentre>();
  private hazards: RouteHazard[] = [];
  private announcements: EmergencyAnnouncement[] = [];

  constructor(
    private readonly authRepo: IAuthRepository,
    private readonly opsRepo: IOperationsRepository
  ) {}

  async upsertVolunteerProfile(input: {
    userId: string;
    ngoId: string | null;
    experienceYears: number;
    serviceArea: string;
    languages: string[];
    skills: VolunteerSkill[];
    emergencyContactName: string;
    emergencyContactPhone: string;
  }): Promise<VolunteerProfile> {
    const profile = await this.authRepo.findProfileById(input.userId);
    if (!profile) throw new NotFoundError('User profile not found');
    const ngo = input.ngoId ? await this.opsRepo.findNgoById(input.ngoId) : null;
    const existing = this.volunteers.get(input.userId);

    const vol: VolunteerProfile = {
      id: existing?.id ?? crypto.randomUUID(),
      userId: input.userId,
      fullName: profile.fullName,
      phoneE164: profile.phoneE164 ?? '',
      ngoId: input.ngoId,
      ngoName: ngo?.organisationName ?? null,
      experienceYears: input.experienceYears,
      serviceArea: input.serviceArea,
      languages: [...input.languages],
      skills: [...input.skills],
      emergencyContactName: input.emergencyContactName,
      emergencyContactPhone: input.emergencyContactPhone,
      isVerified: existing?.isVerified ?? false,
      isAvailable: existing?.isAvailable ?? true,
      availabilityNotes: existing?.availabilityNotes ?? null,
      createdAt: existing?.createdAt ?? new Date().toISOString(),
    };
    this.volunteers.set(input.userId, vol);
    return { ...vol };
  }

  async findVolunteerByUserId(userId: string): Promise<VolunteerProfile | null> {
    const v = this.volunteers.get(userId);
    return v ? { ...v } : null;
  }

  async listVolunteers(ngoId?: string): Promise<VolunteerProfile[]> {
    let items = Array.from(this.volunteers.values());
    if (ngoId) items = items.filter((v) => v.ngoId === ngoId);
    return items.map((v) => ({ ...v }));
  }

  async verifyVolunteer(
    volunteerId: string,
    _reviewerId: string,
    isVerified: boolean,
    ngoId?: string | null
  ): Promise<VolunteerProfile> {
    for (const [userId, vol] of this.volunteers.entries()) {
      if (vol.id === volunteerId) {
        const ngo = ngoId ? await this.opsRepo.findNgoById(ngoId) : null;
        const updated: VolunteerProfile = {
          ...vol,
          isVerified,
          ngoId: ngoId !== undefined ? ngoId : vol.ngoId,
          ngoName: ngoId !== undefined ? (ngo?.organisationName ?? null) : vol.ngoName,
        };
        this.volunteers.set(userId, updated);
        return { ...updated };
      }
    }
    throw new NotFoundError('Volunteer not found');
  }

  async setVolunteerAvailability(
    userId: string,
    isAvailable: boolean,
    notes?: string
  ): Promise<VolunteerProfile> {
    const vol = this.volunteers.get(userId);
    if (!vol) throw new NotFoundError('Volunteer profile not found');
    const updated: VolunteerProfile = {
      ...vol,
      isAvailable,
      availabilityNotes: notes ?? null,
    };
    this.volunteers.set(userId, updated);
    return { ...updated };
  }

  public addVolunteerTaskAssignment(task: VolunteerTaskAssignment): void {
    this.tasks.set(task.id, task);
  }

  async listVolunteerTasks(volunteerId: string): Promise<VolunteerTaskAssignment[]> {
    return Array.from(this.tasks.values())
      .filter((t) => t.volunteerId === volunteerId)
      .map((t) => ({ ...t }));
  }

  async updateVolunteerTask(
    assignmentId: string,
    volunteerId: string,
    patch: {
      status: VolunteerTaskAssignment['status'];
      progressNotes?: string;
      completionReport?: string;
    }
  ): Promise<VolunteerTaskAssignment> {
    const task = this.tasks.get(assignmentId);
    if (!task || task.volunteerId !== volunteerId) {
      throw new NotFoundError('Volunteer task assignment not found');
    }
    const updated: VolunteerTaskAssignment = {
      ...task,
      status: patch.status,
      progressNotes: patch.progressNotes ?? task.progressNotes,
      completionReport: patch.completionReport ?? task.completionReport,
      updatedAt: new Date().toISOString(),
    };
    this.tasks.set(assignmentId, updated);
    return { ...updated };
  }

  async createWarehouse(input: {
    ngoId: string;
    name: string;
    address: string;
    latitude?: number | null;
    longitude?: number | null;
  }): Promise<Warehouse> {
    const wh: Warehouse = {
      id: crypto.randomUUID(),
      ngoId: input.ngoId,
      name: input.name,
      address: input.address,
      latitude: input.latitude ?? null,
      longitude: input.longitude ?? null,
      isActive: true,
      createdAt: new Date().toISOString(),
    };
    this.warehouses.set(wh.id, wh);
    return { ...wh };
  }

  async listWarehouses(ngoId: string): Promise<Warehouse[]> {
    return Array.from(this.warehouses.values())
      .filter((w) => w.ngoId === ngoId)
      .map((w) => ({ ...w }));
  }

  async createResource(input: {
    ngoId: string;
    warehouseId: string;
    category: ResourceCategory;
    itemName: string;
    unit: string;
    initialQuantity: number;
    reorderThreshold: number;
    actorId: string;
  }): Promise<ResourceItem> {
    const wh = this.warehouses.get(input.warehouseId);
    if (!wh) throw new NotFoundError('Warehouse not found');
    if (wh.ngoId !== input.ngoId) {
      throw new ForbiddenError('Warehouse belongs to another NGO', 'NGO_BOUNDARY_VIOLATION');
    }

    const res: ResourceItem = {
      id: crypto.randomUUID(),
      warehouseId: input.warehouseId,
      warehouseName: wh.name,
      ngoId: input.ngoId,
      category: input.category,
      itemName: input.itemName,
      unit: input.unit,
      availableQuantity: input.initialQuantity,
      reservedQuantity: 0,
      dispatchedQuantity: 0,
      reorderThreshold: input.reorderThreshold,
      isShortage: input.initialQuantity <= input.reorderThreshold,
      updatedAt: new Date().toISOString(),
    };
    this.resources.set(res.id, res);

    if (input.initialQuantity > 0) {
      this.transactions.unshift({
        id: crypto.randomUUID(),
        resourceId: res.id,
        requestId: null,
        actorId: input.actorId,
        transactionType: 'ADD',
        quantity: input.initialQuantity,
        notes: 'Initial inventory entry',
        createdAt: new Date().toISOString(),
      });
    }

    return { ...res };
  }

  async listResources(ngoId: string): Promise<ResourceItem[]> {
    return Array.from(this.resources.values())
      .filter((r) => r.ngoId === ngoId)
      .map((r) => ({ ...r }));
  }

  async mutateStockAtomic(input: {
    resourceId: string;
    ngoId: string;
    actorId: string;
    transactionType: 'ADD' | 'RESERVE' | 'RELEASE' | 'DISPATCH' | 'DELIVER';
    quantity: number;
    requestId?: string | null;
    notes?: string | null;
  }): Promise<{ resource: ResourceItem; transaction: ResourceTransaction }> {
    if (input.quantity <= 0) {
      throw new BadRequestError('Quantity must be greater than zero', 'INVALID_QUANTITY');
    }

    const existing = this.resources.get(input.resourceId);
    if (!existing) throw new NotFoundError('Resource not found');
    if (existing.ngoId !== input.ngoId) {
      throw new ForbiddenError('Resource belongs to another NGO', 'NGO_BOUNDARY_VIOLATION');
    }

    let avail = existing.availableQuantity;
    let reserved = existing.reservedQuantity;
    let dispatched = existing.dispatchedQuantity;

    switch (input.transactionType) {
      case 'ADD':
        avail += input.quantity;
        break;
      case 'RESERVE':
        if (avail < input.quantity) {
          throw new ConflictError('Insufficient available stock to reserve', 'INSUFFICIENT_STOCK');
        }
        avail -= input.quantity;
        reserved += input.quantity;
        break;
      case 'RELEASE':
        if (reserved < input.quantity) {
          throw new ConflictError('Insufficient reserved stock to release', 'INSUFFICIENT_STOCK');
        }
        reserved -= input.quantity;
        avail += input.quantity;
        break;
      case 'DISPATCH':
        if (reserved >= input.quantity) {
          reserved -= input.quantity;
        } else if (avail >= input.quantity) {
          avail -= input.quantity;
        } else {
          throw new ConflictError('Insufficient stock for dispatch', 'INSUFFICIENT_STOCK');
        }
        dispatched += input.quantity;
        break;
      case 'DELIVER':
        break;
    }

    const updated: ResourceItem = {
      ...existing,
      availableQuantity: avail,
      reservedQuantity: reserved,
      dispatchedQuantity: dispatched,
      isShortage: avail <= existing.reorderThreshold,
      updatedAt: new Date().toISOString(),
    };
    this.resources.set(existing.id, updated);

    const tx: ResourceTransaction = {
      id: crypto.randomUUID(),
      resourceId: existing.id,
      requestId: input.requestId ?? null,
      actorId: input.actorId,
      transactionType: input.transactionType,
      quantity: input.quantity,
      notes: input.notes ?? null,
      createdAt: new Date().toISOString(),
    };
    this.transactions.unshift(tx);

    return { resource: { ...updated }, transaction: { ...tx } };
  }

  async listResourceTransactions(ngoId: string): Promise<ResourceTransaction[]> {
    const ngoResourceIds = new Set(
      Array.from(this.resources.values())
        .filter((r) => r.ngoId === ngoId)
        .map((r) => r.id)
    );
    return this.transactions
      .filter((t) => ngoResourceIds.has(t.resourceId))
      .map((t) => ({ ...t }));
  }

  async createReliefCentre(input: {
    name: string;
    centreType: ReliefCentre['centreType'];
    managedByNgoId: string | null;
    address: string;
    latitude: number;
    longitude: number;
    capacity: number;
    currentOccupancy: number;
    facilities: string[];
    operationalStatus: ReliefCentre['operationalStatus'];
    isPublished: boolean;
    publishedBy: string | null;
  }): Promise<ReliefCentre> {
    const centre: ReliefCentre = {
      id: crypto.randomUUID(),
      name: input.name,
      centreType: input.centreType,
      managedByNgoId: input.managedByNgoId,
      address: input.address,
      latitude: input.latitude,
      longitude: input.longitude,
      capacity: input.capacity,
      currentOccupancy: input.currentOccupancy,
      facilities: [...input.facilities],
      operationalStatus: input.operationalStatus,
      isPublished: input.isPublished,
    };
    this.reliefCentres.set(centre.id, centre);
    return { ...centre };
  }

  async listReliefCentres(includeUnpublished: boolean): Promise<ReliefCentre[]> {
    const all = Array.from(this.reliefCentres.values());
    return (includeUnpublished ? all : all.filter((c) => c.isPublished)).map((c) => ({ ...c }));
  }

  async updateReliefCentrePublish(
    centreId: string,
    _actorId: string,
    patch: {
      isPublished: boolean;
      operationalStatus?: ReliefCentre['operationalStatus'];
      currentOccupancy?: number;
    }
  ): Promise<ReliefCentre> {
    const existing = this.reliefCentres.get(centreId);
    if (!existing) throw new NotFoundError('Relief centre not found');
    const updated: ReliefCentre = {
      ...existing,
      isPublished: patch.isPublished,
      operationalStatus: patch.operationalStatus ?? existing.operationalStatus,
      currentOccupancy: patch.currentOccupancy ?? existing.currentOccupancy,
    };
    this.reliefCentres.set(centreId, updated);
    return { ...updated };
  }

  async createRouteHazard(input: {
    reportedBy: string | null;
    title: string;
    description: string;
    latitude: number;
    longitude: number;
    severity: PriorityLevel;
  }): Promise<RouteHazard> {
    const hazard: RouteHazard = {
      id: crypto.randomUUID(),
      reportedBy: input.reportedBy,
      title: input.title,
      description: input.description,
      latitude: input.latitude,
      longitude: input.longitude,
      severity: input.severity,
      isResolved: false,
      createdAt: new Date().toISOString(),
    };
    this.hazards.unshift(hazard);
    return { ...hazard };
  }

  async listRouteHazards(): Promise<RouteHazard[]> {
    return this.hazards.filter((h) => !h.isResolved).map((h) => ({ ...h }));
  }

  async createAnnouncement(input: {
    disasterId?: string | null;
    title: string;
    message: string;
    targetRegions: string[];
    severity: PriorityLevel;
    publishedBy: string;
  }): Promise<EmergencyAnnouncement> {
    const ann: EmergencyAnnouncement = {
      id: crypto.randomUUID(),
      disasterId: input.disasterId ?? null,
      title: input.title,
      message: input.message,
      targetRegions: [...input.targetRegions],
      severity: input.severity,
      publishedBy: input.publishedBy,
      isActive: true,
      createdAt: new Date().toISOString(),
    };
    this.announcements.unshift(ann);
    return { ...ann };
  }

  async listAnnouncements(activeOnly = true): Promise<EmergencyAnnouncement[]> {
    return (activeOnly ? this.announcements.filter((a) => a.isActive) : this.announcements).map(
      (a) => ({ ...a })
    );
  }
}
