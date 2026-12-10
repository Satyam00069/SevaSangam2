import { z } from 'zod';
import { ASSISTANCE_CATEGORIES } from '../types/operations.js';

export const ngoRegisterSchema = z
  .object({
    organisationName: z.string().trim().min(2).max(200),
    registrationNumber: z.string().trim().min(3).max(100),
    contactPerson: z.string().trim().min(2).max(120),
    countryCode: z.string().trim().regex(/^\+[1-9][0-9]{0,3}$/).default('+91'),
    phoneNumber: z.string().trim().regex(/^[0-9]{6,15}$/),
    email: z.string().trim().email(),
    address: z.string().trim().min(5).max(300),
    operationalRegions: z.array(z.string().trim().min(2)).min(1, 'Select at least one operational region'),
    assistanceCategories: z
      .array(z.enum(ASSISTANCE_CATEGORIES))
      .min(1, 'Select at least one assistance category'),
    description: z.string().trim().min(10).max(2000),
    documentNames: z.array(z.string().trim().min(1).max(200)).min(1, 'Provide at least one verification document'),
  })
  .strict();

export const verifyNgoSchema = z
  .object({
    status: z.enum(['UNDER_REVIEW', 'VERIFIED', 'REJECTED', 'SUSPENDED']),
    reviewNotes: z.string().trim().min(5, 'Review notes must be at least 5 characters').max(1000),
  })
  .strict();

export const ngoAcceptRequestSchema = z
  .object({
    notes: z.string().trim().max(500).optional(),
  })
  .strict();

export const ngoRejectRequestSchema = z
  .object({
    reason: z.string().trim().min(5, 'Rejection reason is required').max(500),
  })
  .strict();

export const ngoUpdateProgressSchema = z
  .object({
    status: z.enum(['IN_PROGRESS', 'RESOLVED', 'COMPLETED']),
    note: z.string().trim().min(3, 'Progress note is required').max(1000),
  })
  .strict();

export const ngoAssignVolunteerSchema = z
  .object({
    volunteerUserId: z.string().uuid('Valid volunteerUserId is required'),
    notes: z.string().trim().max(500).optional(),
  })
  .strict();
