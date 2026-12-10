import { Request, Response } from 'express';
import type { MapAndAnalyticsService } from '../services/mapAndAnalyticsService.js';
import type {
  AssistanceCategory,
  DisasterType,
  PriorityLevel,
  RequestStatus,
} from '../types/operations.js';
import { UnauthorizedError } from '../utils/errors.js';

export class MapAndAdminController {
  constructor(private readonly service: MapAndAnalyticsService) {}

  private parseFilters(req: Request) {
    return {
      disasterType:
        typeof req.query.disasterType === 'string'
          ? (req.query.disasterType as DisasterType)
          : undefined,
      category:
        typeof req.query.category === 'string'
          ? (req.query.category as AssistanceCategory)
          : undefined,
      priority:
        typeof req.query.priority === 'string'
          ? (req.query.priority as PriorityLevel)
          : undefined,
      status:
        typeof req.query.status === 'string'
          ? (req.query.status as RequestStatus)
          : undefined,
      search: typeof req.query.q === 'string' ? req.query.q : undefined,
    };
  }

  publicMap = async (req: Request, res: Response) => {
    const data = await this.service.getPublicMapData(this.parseFilters(req));
    res.status(200).json({ success: true, data });
  };

  operationalMap = async (req: Request, res: Response) => {
    if (!req.auth) throw new UnauthorizedError();
    const data = await this.service.getOperationalMapData(req.auth, this.parseFilters(req));
    res.status(200).json({ success: true, data });
  };

  listDisasters = async (req: Request, res: Response) => {
    const activeOnly = req.query.activeOnly !== 'false';
    const disasters = await this.service.listDisasters(activeOnly);
    res.status(200).json({ success: true, data: { disasters } });
  };

  createDisaster = async (req: Request, res: Response) => {
    if (!req.auth) throw new UnauthorizedError();
    const disaster = await this.service.createDisaster(req.auth, req.body);
    res.status(201).json({ success: true, data: { disaster } });
  };

  adminAnalytics = async (_req: Request, res: Response) => {
    const analytics = await this.service.getAdminAnalytics();
    res.status(200).json({ success: true, data: { analytics } });
  };

  getNotificationPreferences = async (req: Request, res: Response) => {
    if (!req.auth) throw new UnauthorizedError();
    const preferences = await this.service.getNotificationPreferences(req.auth.userId);
    res.status(200).json({ success: true, data: { preferences } });
  };

  updateNotificationPreferences = async (req: Request, res: Response) => {
    if (!req.auth) throw new UnauthorizedError();
    const preferences = await this.service.updateNotificationPreferences(
      req.auth.userId,
      req.body
    );
    res.status(200).json({ success: true, data: { preferences } });
  };
}
