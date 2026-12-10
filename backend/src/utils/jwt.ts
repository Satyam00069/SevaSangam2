import jwt from 'jsonwebtoken';
import type { AppConfig } from '../config/env.js';
import type { SupabaseClients } from '../config/supabase.js';
import { UnauthorizedError } from './errors.js';

export interface VerifiedTokenPayload {
  userId: string;
  email?: string;
  provider: 'supabase' | 'local';
}

export function signLocalSessionToken(
  userId: string,
  email: string,
  config: AppConfig
): string {
  return jwt.sign(
    {
      sub: userId,
      email,
      iss: 'seva-sangam-auth',
    },
    config.BACKEND_JWT_SECRET,
    { expiresIn: '12h' }
  );
}

export async function verifyAccessToken(
  token: string,
  config: AppConfig,
  supabase: SupabaseClients | null
): Promise<VerifiedTokenPayload> {
  if (!token || token.trim().length < 10) {
    throw new UnauthorizedError('Invalid or missing access token', 'INVALID_TOKEN');
  }

  if (config.OTP_PROVIDER_MODE === 'supabase' && supabase) {
    const { data, error } = await supabase.admin.auth.getUser(token);
    if (error || !data.user) {
      throw new UnauthorizedError('Session expired or invalid token', 'INVALID_TOKEN');
    }

    return {
      userId: data.user.id,
      email: data.user.email ?? undefined,
      provider: 'supabase',
    };
  }

  try {
    const decoded = jwt.verify(token, config.BACKEND_JWT_SECRET) as jwt.JwtPayload;
    if (!decoded.sub) {
      throw new UnauthorizedError('Malformed token subject', 'INVALID_TOKEN');
    }
    return {
      userId: String(decoded.sub),
      email: typeof decoded.email === 'string' ? decoded.email : undefined,
      provider: 'local',
    };
  } catch {
    throw new UnauthorizedError('Session expired or invalid token', 'INVALID_TOKEN');
  }
}
