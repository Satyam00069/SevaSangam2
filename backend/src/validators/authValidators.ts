import { z } from 'zod';

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email('Please enter a valid email address')
  .max(254);

export const countryCodeSchema = z
  .string()
  .trim()
  .regex(/^\+[1-9][0-9]{0,3}$/, 'Country code must be in +XX format (e.g. +91)');

export const phoneNumberSchema = z
  .string()
  .trim()
  .regex(/^[0-9]{6,15}$/, 'Phone number must contain 6 to 15 digits');

export const otpSchema = z
  .string()
  .trim()
  .regex(/^[0-9]{6}$/, 'OTP must be a 6-digit numeric code');

export const sendOtpSchema = z
  .object({
    email: emailSchema,
    purpose: z.enum(['login', 'register']).default('login'),
  })
  .strict();

export const verifyOtpLoginSchema = z
  .object({
    email: emailSchema,
    otp: otpSchema,
  })
  .strict();

// Strict schema: rejects any client attempt to inject role, isActive, or verification flags
export const registerSchema = z
  .object({
    email: emailSchema,
    otp: otpSchema.optional(),
    registrationToken: z.string().min(20).optional(),
    fullName: z.string().trim().min(2, 'Full name must be at least 2 characters').max(120),
    countryCode: countryCodeSchema.default('+91'),
    phoneNumber: phoneNumberSchema.optional().or(z.literal('')),
    preferredLanguage: z
      .enum(['en', 'hi', 'ta', 'te', 'bn', 'mr', 'gu', 'kn', 'ml', 'or', 'pa'])
      .default('en'),
    locationText: z.string().trim().min(2, 'Location is required').max(200),
    country: z.string().trim().min(2).max(2).default('IN'),
    termsAccepted: z.literal(true, {
      errorMap: () => ({ message: 'You must accept the Terms of Service and Privacy Policy' }),
    }),
  })
  .strict()
  .refine((data) => Boolean(data.otp || data.registrationToken), {
    message: 'Either otp or registrationToken is required for email verification',
    path: ['otp'],
  });

export const updateProfileSchema = z
  .object({
    fullName: z.string().trim().min(2).max(120).optional(),
    countryCode: countryCodeSchema.optional(),
    phoneNumber: phoneNumberSchema.optional().or(z.literal('')),
    preferredLanguage: z
      .enum(['en', 'hi', 'ta', 'te', 'bn', 'mr', 'gu', 'kn', 'ml', 'or', 'pa'])
      .optional(),
    locationText: z.string().trim().min(2).max(200).optional(),
  })
  .strict();
