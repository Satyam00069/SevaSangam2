import { NextFunction, Request, Response } from 'express';
import rateLimit from 'express-rate-limit';
import { ZodSchema } from 'zod';
import type { AppConfig } from '../config/env.js';
import type { SupabaseClients } from '../config/supabase.js';
import type { AuthService } from '../services/authService.js';
import type { AuthenticatedContext, UserRole } from '../types/auth.js';
import {
  AppError,
  BadRequestError,
  ForbiddenError,
  UnauthorizedError,
} from '../utils/errors.js';
import { verifyAccessToken } from '../utils/jwt.js';

declare global {
  namespace Express {
    interface Request {
      auth?: AuthenticatedContext;
    }
  }
}

export function createAuthMiddleware(
  config: AppConfig,
  supabase: SupabaseClients | null,
  authService: AuthService
) {
  return async function requireAuth(req: Request, _res: Response, next: NextFunction) {
    try {
      const header = req.headers.authorization;
      if (!header || !header.startsWith('Bearer ')) {
        throw new UnauthorizedError('Missing Bearer authorization token', 'MISSING_TOKEN');
      }

      const token = header.slice('Bearer '.length).trim();
      const verified = await verifyAccessToken(token, config, supabase);
      const context = await authService.resolveAuthenticatedContext(verified.userId);

      req.auth = context;
      next();
    } catch (err) {
      next(err);
    }
  };
}

export function createOptionalAuthMiddleware(
  config: AppConfig,
  supabase: SupabaseClients | null,
  authService: AuthService
) {
  return async function optionalAuth(req: Request, _res: Response, next: NextFunction) {
    try {
      const header = req.headers.authorization;
      if (!header || !header.startsWith('Bearer ')) {
        return next();
      }
      const token = header.slice('Bearer '.length).trim();
      const verified = await verifyAccessToken(token, config, supabase);
      req.auth = await authService.resolveAuthenticatedContext(verified.userId);
      return next();
    } catch (err) {
      return next(err);
    }
  };
}

export function requireRole(...allowedRoles: UserRole[]) {
  return function roleGuard(req: Request, _res: Response, next: NextFunction) {
    if (!req.auth) {
      return next(new UnauthorizedError('Authentication required'));
    }

    if (!allowedRoles.includes(req.auth.role)) {
      return next(
        new ForbiddenError(
          `Access denied. Required role: ${allowedRoles.join(' or ')}`,
          allowedRoles.length === 1 && allowedRoles[0] === 'MASTER_ADMIN'
            ? 'MASTER_ADMIN_REQUIRED'
            : 'INSUFFICIENT_ROLE'
        )
      );
    }

    return next();
  };
}

export function validateBody<T>(schema: ZodSchema<T>) {
  return (req: Request, _res: Response, next: NextFunction) => {
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      const details = parsed.error.issues.map((i) => ({
        field: i.path.join('.') || 'body',
        message: i.message,
      }));
      return next(
        new BadRequestError(
          details[0]?.message ?? 'Invalid request payload',
          'VALIDATION_ERROR',
          details
        )
      );
    }
    req.body = parsed.data;
    return next();
  };
}

export function createRateLimiters(isTestMode: boolean) {
  const otpSendLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: isTestMode ? 200 : 10,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      error: {
        code: 'RATE_LIMITED',
        message: 'Too many OTP requests from this IP. Please try again later.',
      },
    },
  });

  const otpVerifyLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: isTestMode ? 200 : 20,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      error: {
        code: 'RATE_LIMITED',
        message: 'Too many OTP verification attempts. Please wait and retry.',
      },
    },
  });

  return { otpSendLimiter, otpVerifyLimiter };
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
) {
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      success: false,
      error: {
        code: err.code,
        message: err.message,
        ...(err.details ? { details: err.details } : {}),
      },
    });
  }

  console.error('[Unhandled API Error]', err);
  return res.status(500).json({
    success: false,
    error: {
      code: 'INTERNAL_SERVER_ERROR',
      message: 'An unexpected error occurred. Please try again.',
    },
  });
}
