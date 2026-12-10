import { z } from 'zod';
import { DISASTER_TYPES, PRIORITY_LEVELS } from '../types/operations.js';

export const createDisasterSchema = z
  .object({
    title: z.string().trim().min(3).max(200),
    disasterType: z.enum(DISASTER_TYPES),
    description: z.string().trim().max(2000).optional(),
    severity: z.enum(PRIORITY_LEVELS).default('HIGH'),
    country: z.string().trim().min(2).max(2).default('IN'),
    stateRegion: z.string().trim().min(2).max(120),
    epicenterLat: z.number().min(-90).max(90).nullable().optional(),
    epicenterLng: z.number().min(-180).max(180).nullable().optional(),
    radiusKm: z.number().min(1).max(1000).optional(),
    boundaryPolygon: z.array(z.tuple([z.number(), z.number()])).min(3).optional(),
  })
  .strict();

export const updateNotificationPreferencesSchema = z
  .object({
    inAppEnabled: z.boolean().optional(),
    smsEnabled: z.boolean().optional(),
    emailEnabled: z.boolean().optional(),
    whatsappEnabled: z.boolean().optional(),
    criticalAlertsOnly: z.boolean().optional(),
  })
  .strict();

export const createAnnouncementSchema = z
  .object({
    disasterId: z.string().uuid().optional(),
    title: z.string().trim().min(3).max(200),
    message: z.string().trim().min(5).max(2000),
    targetRegions: z.array(z.string().trim().min(1)).min(1).default(['ALL']),
    severity: z.enum(PRIORITY_LEVELS).default('HIGH'),
  })
  .strict();
