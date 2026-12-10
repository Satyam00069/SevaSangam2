import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import type { AppConfig } from './config/env.js';
import { createSupabaseClients } from './config/supabase.js';
import { AiController } from './controllers/aiController.js';
import { AuthController } from './controllers/authController.js';
import { MapAndAdminController } from './controllers/mapAndAdminController.js';
import { MasterAdminController } from './controllers/masterAdminController.js';
import { NgoController } from './controllers/ngoController.js';
import { NotificationController } from './controllers/notificationController.js';
import { Phase6Controller } from './controllers/phase6Controller.js';
import { Phase7Controller } from './controllers/phase7Controller.js';
import { RequestController } from './controllers/requestController.js';
import {
  createAuthMiddleware,
  createOptionalAuthMiddleware,
  createRateLimiters,
  errorHandler,
  requireRole,
} from './middleware/authMiddleware.js';
import {
  IAiAndAnalyticsRepository,
  InMemoryAiAndAnalyticsRepository,
  SupabaseAiAndAnalyticsRepository,
} from './repositories/aiAndAnalyticsRepository.js';
import {
  IAuthRepository,
  InMemoryAuthRepository,
  SupabaseAuthRepository,
} from './repositories/authRepository.js';
import {
  IOperationsRepository,
  InMemoryOperationsRepository,
  SupabaseOperationsRepository,
} from './repositories/operationsRepository.js';
import {
  IPhase6Repository,
  InMemoryPhase6Repository,
  SupabasePhase6Repository,
} from './repositories/phase6Repository.js';
import { createAdminRouter } from './routes/adminRoutes.js';
import { createAiRouter } from './routes/aiRoutes.js';
import { createAuthRouter } from './routes/authRoutes.js';
import { createHealthRouter } from './routes/healthRoutes.js';
import { createMapRouter } from './routes/mapRoutes.js';
import { createMasterAdminRouter } from './routes/masterAdminRoutes.js';
import { createNgoRouter } from './routes/ngoRoutes.js';
import { createNotificationRouter } from './routes/notificationRoutes.js';
import {
  createInventoryRouter,
  createReliefCentreRouter,
  createVolunteerRouter,
} from './routes/phase6Routes.js';
import { createPhase7Router } from './routes/phase7Routes.js';
import { createRequestRouter } from './routes/requestRoutes.js';
import { AuthService } from './services/authService.js';
import {
  GeminiAiService,
  GoogleGenAiTransport,
  type IGeminiTransport,
} from './services/geminiService.js';
import { MapAndAnalyticsService } from './services/mapAndAnalyticsService.js';
import { MasterAdminService } from './services/masterAdminService.js';
import { NgoService } from './services/ngoService.js';
import { NotificationAdapterRegistry } from './services/notificationAdapters.js';
import {
  DevelopmentOtpService,
  IOtpService,
  SmtpEmailOtpService,
  SupabaseEmailOtpService,
} from './services/otpService.js';
import { Phase7Service } from './services/phase7Service.js';
import { RequestService } from './services/requestService.js';
import { VolunteerAndResourceService } from './services/volunteerAndResourceService.js';
import { NotFoundError } from './utils/errors.js';

export interface AppDependencies {
  config: AppConfig;
  repo: IAuthRepository;
  opsRepo: IOperationsRepository;
  aiRepo: IAiAndAnalyticsRepository;
  phase6Repo: IPhase6Repository;
  geminiTransport: IGeminiTransport;
  otpService: IOtpService;
  authService: AuthService;
  masterAdminService: MasterAdminService;
  requestService: RequestService;
  ngoService: NgoService;
  aiService: GeminiAiService;
  mapAndAnalyticsService: MapAndAnalyticsService;
  volunteerAndResourceService: VolunteerAndResourceService;
  phase7Service: Phase7Service;
  notificationAdapters: NotificationAdapterRegistry;
}

export function createApp(config: AppConfig, customDeps?: Partial<AppDependencies>) {
  const supabase = createSupabaseClients(config);

  const repo: IAuthRepository =
    customDeps?.repo ??
    (config.hasSupabaseCredentials && supabase
      ? new SupabaseAuthRepository(supabase.admin)
      : new InMemoryAuthRepository());

  const opsRepo: IOperationsRepository =
    customDeps?.opsRepo ??
    (config.hasSupabaseCredentials && supabase
      ? new SupabaseOperationsRepository(supabase.admin)
      : new InMemoryOperationsRepository());

  const aiRepo: IAiAndAnalyticsRepository =
    customDeps?.aiRepo ??
    (config.hasSupabaseCredentials && supabase
      ? new SupabaseAiAndAnalyticsRepository(supabase.admin)
      : new InMemoryAiAndAnalyticsRepository(opsRepo, repo));

  const phase6Repo: IPhase6Repository =
    customDeps?.phase6Repo ??
    (config.hasSupabaseCredentials && supabase
      ? new SupabasePhase6Repository(supabase.admin)
      : new InMemoryPhase6Repository(repo, opsRepo));

  const geminiTransport: IGeminiTransport =
    customDeps?.geminiTransport ?? new GoogleGenAiTransport(config);

  const notificationAdapters =
    customDeps?.notificationAdapters ??
    new NotificationAdapterRegistry({
      smsProvider: config.SMS_PROVIDER,
      twilioSid: config.TWILIO_ACCOUNT_SID,
      twilioToken: config.TWILIO_AUTH_TOKEN,
      twilioFrom: config.TWILIO_FROM_NUMBER,
      msg91AuthKey: config.MSG91_AUTH_KEY,
      resendApiKey: config.RESEND_API_KEY,
      emailFrom: config.EMAIL_FROM,
      whatsappToken: config.WHATSAPP_CLOUD_API_TOKEN,
      whatsappPhoneNumberId: config.WHATSAPP_PHONE_NUMBER_ID,
    });

  const otpService: IOtpService =
    customDeps?.otpService ??
    (config.OTP_PROVIDER_MODE === 'supabase' && supabase
      ? new SupabaseEmailOtpService(config, supabase)
      : config.OTP_PROVIDER_MODE === 'smtp'
        ? new SmtpEmailOtpService(config)
        : new DevelopmentOtpService(config));

  const authService = customDeps?.authService ?? new AuthService(config, repo, otpService);
  const masterAdminService =
    customDeps?.masterAdminService ??
    new MasterAdminService(config, repo, supabase, otpService);
  const requestService =
    customDeps?.requestService ?? new RequestService(config, opsRepo, repo, supabase);
  const ngoService = customDeps?.ngoService ?? new NgoService(opsRepo, repo, phase6Repo);
  const aiService = customDeps?.aiService ?? new GeminiAiService(geminiTransport, opsRepo, aiRepo);
  const mapAndAnalyticsService =
    customDeps?.mapAndAnalyticsService ??
    new MapAndAnalyticsService(aiRepo, opsRepo, repo, phase6Repo);
  const volunteerAndResourceService =
    customDeps?.volunteerAndResourceService ??
    new VolunteerAndResourceService(phase6Repo, opsRepo, repo);
  const phase7Service =
    customDeps?.phase7Service ??
    new Phase7Service(phase6Repo, opsRepo, aiRepo, repo, notificationAdapters);

  const app = express();

  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );

  app.use(
    cors({
      origin: config.FRONTEND_ORIGIN.split(',').map((s) => s.trim()),
      credentials: true,
    })
  );

  app.use(express.json({ limit: '12mb' }));

  const requireAuth = createAuthMiddleware(config, supabase, authService);
  const optionalAuth = createOptionalAuthMiddleware(config, supabase, authService);
  const limiters = createRateLimiters(config.NODE_ENV === 'test');

  const authController = new AuthController(authService);
  const masterAdminController = new MasterAdminController(masterAdminService);
  const requestController = new RequestController(requestService);
  const ngoController = new NgoController(ngoService);
  const notificationController = new NotificationController(requestService);
  const aiController = new AiController(aiService);
  const mapAndAdminController = new MapAndAdminController(mapAndAnalyticsService);
  const phase6Controller = new Phase6Controller(volunteerAndResourceService);
  const phase7Controller = new Phase7Controller(phase7Service);

  const phase7Routers = createPhase7Router(phase7Controller, requireAuth, optionalAuth);

  app.use('/api/v1', createHealthRouter(config));
  app.use('/api/v1/auth', createAuthRouter(authController, requireAuth, limiters));
  app.use('/api/v1/master-admin', createMasterAdminRouter(masterAdminController, requireAuth));
  app.use('/api/v1/requests', createRequestRouter(requestController, requireAuth, optionalAuth));
  app.use('/api/v1/ngos', createNgoRouter(ngoController, requireAuth));
  app.use(
    '/api/v1/notifications',
    createNotificationRouter(notificationController, requireAuth, mapAndAdminController)
  );
  app.use('/api/v1/ai', phase7Routers.aiAdditions, createAiRouter(aiController, requireAuth, optionalAuth));
  app.use('/api/v1/map', phase7Routers.mapAdditions, createMapRouter(mapAndAdminController, requireAuth));
  app.use('/api/v1/admin', phase7Routers.adminAdditions, createAdminRouter(mapAndAdminController, requireAuth));

  // Phase 6 Routes
  app.use('/api/v1/volunteers', createVolunteerRouter(phase6Controller, requireAuth));
  app.use('/api/v1/inventory', createInventoryRouter(phase6Controller, requireAuth));
  app.use('/api/v1/relief-centres', createReliefCentreRouter(phase6Controller, requireAuth, optionalAuth));

  // Role-gated dashboard verification endpoint
  app.get('/api/v1/admin/overview', requireAuth, requireRole('ADMIN', 'MASTER_ADMIN'), (req, res) => {
    return res.json({
      success: true,
      data: { role: req.auth!.role, permissions: req.auth!.permissions },
    });
  });

  app.use((_req, _res, next) => {
    next(new NotFoundError('API endpoint not found', 'ENDPOINT_NOT_FOUND'));
  });

  app.use(errorHandler);

  return {
    app,
    deps: {
      config,
      repo,
      opsRepo,
      aiRepo,
      phase6Repo,
      geminiTransport,
      otpService,
      authService,
      masterAdminService,
      requestService,
      ngoService,
      aiService,
      mapAndAnalyticsService,
      volunteerAndResourceService,
      phase7Service,
      notificationAdapters,
    },
  };
}
