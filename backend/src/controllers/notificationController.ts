import { Request, Response } from 'express';
import type { RequestService } from '../services/requestService.js';
import { UnauthorizedError } from '../utils/errors.js';

export class NotificationController {
  constructor(private readonly requestService: RequestService) {}

  list = async (req: Request, res: Response) => {
    if (!req.auth) throw new UnauthorizedError();
    const notifications = await this.requestService.listNotifications(req.auth.userId);
    res.status(200).json({
      success: true,
      data: { notifications },
    });
  };

  markRead = async (req: Request, res: Response) => {
    if (!req.auth) throw new UnauthorizedError();
    const id = String(req.params.id);
    const notification = await this.requestService.markNotificationRead(req.auth.userId, id);
    res.status(200).json({
      success: true,
      data: { notification },
    });
  };
}
