import type { UserRole } from '../types/auth';

export const COUNTRY_CODES = [
  { code: '+91', label: 'India (+91)', country: 'IN' },
  { code: '+1', label: 'United States / Canada (+1)', country: 'US' },
  { code: '+44', label: 'United Kingdom (+44)', country: 'GB' },
  { code: '+61', label: 'Australia (+61)', country: 'AU' },
  { code: '+65', label: 'Singapore (+65)', country: 'SG' },
  { code: '+971', label: 'UAE (+971)', country: 'AE' },
  { code: '+977', label: 'Nepal (+977)', country: 'NP' },
  { code: '+880', label: 'Bangladesh (+880)', country: 'BD' },
  { code: '+94', label: 'Sri Lanka (+94)', country: 'LK' },
];

export const LANGUAGES = [
  { value: 'en', label: 'English' },
  { value: 'hi', label: 'Hindi (हिन्दी)' },
  { value: 'ta', label: 'Tamil (தமிழ்)' },
  { value: 'te', label: 'Telugu (తెలుగు)' },
  { value: 'bn', label: 'Bengali (বাংলা)' },
  { value: 'mr', label: 'Marathi (मराठी)' },
  { value: 'gu', label: 'Gujarati (ગુજરાતી)' },
  { value: 'kn', label: 'Kannada (ಕನ್ನಡ)' },
  { value: 'ml', label: 'Malayalam (മലയാളം)' },
  { value: 'or', label: 'Odia (ଓଡ଼ିଆ)' },
  { value: 'pa', label: 'Punjabi (ਪੰਜਾਬੀ)' },
];

export const ROLE_LABELS: Record<UserRole, string> = {
  MASTER_ADMIN: 'Master Administrator',
  ADMIN: 'Platform Administrator',
  NGO_ADMIN: 'NGO Administrator',
  VOLUNTEER: 'Field Volunteer',
  COMMON_USER: 'Citizen / Victim',
};

export function getDashboardRouteForRole(role: UserRole): string {
  switch (role) {
    case 'MASTER_ADMIN':
      return '/master-admin/dashboard';
    case 'ADMIN':
      return '/admin/dashboard';
    case 'NGO_ADMIN':
      return '/ngo/dashboard';
    case 'VOLUNTEER':
      return '/volunteer/dashboard';
    case 'COMMON_USER':
    default:
      return '/user/dashboard';
  }
}
