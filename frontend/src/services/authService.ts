import type { AdministratorPermissions, Profile } from '../types/auth';
import { apiRequest } from './apiClient';

export interface SendOtpResponse {
  email: string;
  expiresInSeconds: number;
  resendAvailableInSeconds: number;
  mode: 'supabase' | 'smtp' | 'development';
  devNotice?: string;
  previewUrl?: string;
}

export interface AuthSessionResponse {
  accessToken: string;
  refreshToken?: string;
  user: Profile;
  redirectPath: string;
}

export interface VerifyRegistrationOtpResponse {
  email: string;
  registrationToken: string;
  expiresInSeconds: number;
}

export interface MeResponse {
  user: Profile;
  permissions: AdministratorPermissions | null;
  redirectPath: string;
}

export const authService = {
  sendOtp(payload: {
    email: string;
    purpose: 'login' | 'register';
  }) {
    return apiRequest<SendOtpResponse>('/auth/send-otp', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  verifyOtpLogin(payload: {
    email: string;
    otp: string;
  }) {
    return apiRequest<AuthSessionResponse>('/auth/verify-otp', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  verifyRegistrationOtp(payload: {
    email: string;
    otp: string;
  }) {
    return apiRequest<VerifyRegistrationOtpResponse>('/auth/verify-registration-otp', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  register(payload: {
    email: string;
    registrationToken?: string;
    otp?: string;
    fullName: string;
    countryCode?: string;
    phoneNumber?: string;
    preferredLanguage: string;
    locationText: string;
    country: string;
    termsAccepted: true;
  }) {
    return apiRequest<AuthSessionResponse>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  me() {
    return apiRequest<MeResponse>('/auth/me');
  },

  updateProfile(payload: {
    fullName?: string;
    countryCode?: string;
    phoneNumber?: string;
    preferredLanguage?: string;
    locationText?: string;
  }) {
    return apiRequest<{ user: Profile }>('/auth/me', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  logout() {
    return apiRequest<{ message: string }>('/auth/logout', {
      method: 'POST',
    });
  },
};
