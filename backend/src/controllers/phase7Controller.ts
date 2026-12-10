import { Request, Response } from 'express';
import type { Phase7Service } from '../services/phase7Service.js';
import { UnauthorizedError } from '../utils/errors.js';

export class Phase7Controller {
  constructor(private readonly service: Phase7Service) {}

  matchVolunteers = async (req: Request, res: Response) => {
    const data = await this.service.matchVolunteersForRequest(String(req.params.requestId));
    res.status(200).json({ success: true, data });
  };

  demandForecast = async (_req: Request, res: Response) => {
    const data = await this.service.forecastResourceDemand();
    res.status(200).json({ success: true, data });
  };

  estimateRoute = async (req: Request, res: Response) => {
    const data = await this.service.estimateRoute(req.body);
    res.status(200).json({ success: true, data });
  };

  reportHazard = async (req: Request, res: Response) => {
    const hazard = await this.service.reportHazard(req.auth, req.body);
    res.status(201).json({ success: true, data: { hazard } });
  };

  listHazards = async (_req: Request, res: Response) => {
    const hazards = await this.service.listHazards();
    res.status(200).json({ success: true, data: { hazards } });
  };

  publishAnnouncement = async (req: Request, res: Response) => {
    if (!req.auth) throw new UnauthorizedError();
    const data = await this.service.publishAnnouncement(req.auth, req.body);
    res.status(201).json({ success: true, data });
  };

  listAnnouncements = async (_req: Request, res: Response) => {
    const announcements = await this.service.listAnnouncements();
    res.status(200).json({ success: true, data: { announcements } });
  };

  advancedAnalytics = async (_req: Request, res: Response) => {
    const data = await this.service.getAdvancedAnalytics();
    res.status(200).json({ success: true, data: { advancedAnalytics: data } });
  };
}
