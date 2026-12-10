import { z } from 'zod';
import {
  RELIEF_CENTRE_TYPES,
  RESOURCE_CATEGORIES,
  VOLUNTEER_SKILLS,
} from '../types/resourcesAndVolunteers.js';

export const registerVolunteerSchema = z
  .object({
    ngoId: z.string().uuid().optional().nullable(),
    experienceYears: z.coerce.number().int().min(0).max(60).default(0),
    serviceArea: z.string().trim().min(2).max(200),
    languages: z.array(z.string().trim().min(2)).min(1).default(['en']),
    skills: z.array(z.enum(VOLUNTEER_SKILLS)).min(1, 'Select at least one skill'),
    emergencyContactName: z.string().trim().min(2).max(120),
    emergencyContactPhone: z.string().trim().regex(/^\+?[0-9]{7,15}$/),
  })
  .strict();

export const updateVolunteerAvailabilitySchema = z
  .object({
    isAvailable: z.boolean(),
    notes: z.string().trim().max(300).optional(),
  })
  .strict();

export const verifyVolunteerSchema = z
  .object({
    isVerified: z.boolean(),
    ngoId: z.string().uuid().optional().nullable(),
  })
  .strict();

export const volunteerTaskUpdateSchema = z
  .object({
    status: z.enum(['ACCEPTED', 'DECLINED', 'IN_PROGRESS', 'COMPLETED']),
    progressNotes: z.string().trim().max(1000).optional(),
    completionReport: z.string().trim().max(2000).optional(),
  })
  .strict();

export const createWarehouseSchema = z
  .object({
    name: z.string().trim().min(2).max(150),
    address: z.string().trim().min(5).max(300),
    latitude: z.number().min(-90).max(90).nullable().optional(),
    longitude: z.number().min(-180).max(180).nullable().optional(),
  })
  .strict();

export const createResourceSchema = z
  .object({
    warehouseId: z.string().uuid(),
    category: z.enum(RESOURCE_CATEGORIES),
    itemName: z.string().trim().min(2).max(150),
    unit: z.string().trim().min(1).max(30).default('units'),
    initialQuantity: z.coerce.number().int().min(0).default(0),
    reorderThreshold: z.coerce.number().int().min(0).default(10),
  })
  .strict();

export const mutateStockSchema = z
  .object({
    transactionType: z.enum(['ADD', 'RESERVE', 'RELEASE', 'DISPATCH', 'DELIVER']),
    quantity: z.coerce.number().int().positive('Quantity must be greater than 0'),
    requestId: z.string().uuid().optional(),
    notes: z.string().trim().max(500).optional(),
  })
  .strict();

export const createReliefCentreSchema = z
  .object({
    name: z.string().trim().min(2).max(200),
    centreType: z.enum(RELIEF_CENTRE_TYPES),
    managedByNgoId: z.string().uuid().optional().nullable(),
    address: z.string().trim().min(5).max(300),
    latitude: z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180),
    capacity: z.coerce.number().int().min(1).max(100000),
    currentOccupancy: z.coerce.number().int().min(0).default(0),
    facilities: z.array(z.string().trim().min(1)).default([]),
    operationalStatus: z.enum(['OPEN', 'LIMITED', 'FULL', 'CLOSED']).default('OPEN'),
    publishImmediately: z.boolean().default(false),
  })
  .strict();

export const publishReliefCentreSchema = z
  .object({
    isPublished: z.boolean(),
    operationalStatus: z.enum(['OPEN', 'LIMITED', 'FULL', 'CLOSED']).optional(),
    currentOccupancy: z.coerce.number().int().min(0).optional(),
  })
  .strict();

export const routeEstimateQuerySchema = z
  .object({
    originLat: z.number().min(-90).max(90),
    originLng: z.number().min(-180).max(180),
    destLat: z.number().min(-90).max(90),
    destLng: z.number().min(-180).max(180),
  })
  .strict();

export const reportHazardSchema = z
  .object({
    title: z.string().trim().min(3).max(150),
    description: z.string().trim().min(5).max(500),
    latitude: z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180),
    severity: z.enum(['CRITICAL', 'HIGH', 'MEDIUM', 'LOW']).default('HIGH'),
  })
  .strict();
