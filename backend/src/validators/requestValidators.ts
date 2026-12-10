import { z } from 'zod';
import {
  ASSISTANCE_CATEGORIES,
  DISASTER_TYPES,
  REQUEST_STATUSES,
} from '../types/operations.js';

export const attachmentMetadataSchema = z
  .object({
    fileName: z.string().trim().min(1).max(200),
    mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp']),
    sizeBytes: z.number().int().positive().max(5 * 1024 * 1024, 'Image must be 5 MB or less'),
    contentBase64: z.string().max(7_500_000).optional(),
  })
  .strict();

export const createAssistanceRequestSchema = z
  .object({
    isAnonymous: z.boolean().default(false),
    disasterType: z.enum(DISASTER_TYPES),
    categories: z
      .array(z.enum(ASSISTANCE_CATEGORIES))
      .min(1, 'Select at least one assistance category'),
    description: z
      .string()
      .trim()
      .min(10, 'Please provide at least 10 characters describing the emergency')
      .max(2000),
    affectedPeopleCount: z.coerce.number().int().min(1).max(50000).default(1),
    latitude: z.number().min(-90).max(90).nullable().optional(),
    longitude: z.number().min(-180).max(180).nullable().optional(),
    manualLocation: z.string().trim().min(2, 'Manual location is required').max(300),
    landmark: z.string().trim().max(200).optional().or(z.literal('')),
    contactMethod: z.enum(['IN_APP', 'PHONE_CALL', 'SMS', 'WHATSAPP']).default('IN_APP'),
    contactPhone: z
      .string()
      .trim()
      .regex(/^\+?[0-9]{7,15}$/, 'Enter a valid contact phone number')
      .optional()
      .or(z.literal('')),
    specialRequirements: z.string().trim().max(500).optional().or(z.literal('')),
    attachments: z.array(attachmentMetadataSchema).max(4).optional().default([]),
    clientDraftId: z.string().trim().max(100).optional(),
  })
  .strict();

export const trackRequestCredentialSchema = z
  .object({
    trackingToken: z.string().trim().min(16).max(200).optional(),
  })
  .strict();

export const sendRequestMessageSchema = z
  .object({
    messageText: z.string().trim().min(1, 'Message cannot be empty').max(2000),
    attachmentPath: z.string().trim().max(300).optional(),
    trackingToken: z.string().trim().min(16).max(200).optional(),
  })
  .strict();

export const updateRequestStatusByOwnerSchema = z
  .object({
    status: z.enum(['CANCELLED']),
    note: z.string().trim().min(3).max(500).optional(),
  })
  .strict();

export const validRequestStatusSet = new Set<string>(REQUEST_STATUSES);
