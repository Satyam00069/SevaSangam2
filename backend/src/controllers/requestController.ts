import { Request, Response } from 'express';
import type { RequestService } from '../services/requestService.js';
import { BadRequestError, UnauthorizedError } from '../utils/errors.js';

export class RequestController {
  constructor(private readonly requestService: RequestService) {}

  private extractTrackingToken(req: Request): string | undefined {
    // Never allow tracking tokens in URL query parameters (prevents server/browser log exposure)
    if (req.query.token || req.query.trackingToken) {
      throw new BadRequestError(
        'Tracking tokens must not be passed in URL query parameters; use request body or X-Tracking-Token header',
        'TRACKING_TOKEN_IN_URL_FORBIDDEN'
      );
    }
    const headerToken = req.get('x-tracking-token');
    const bodyToken =
      req.body && typeof req.body.trackingToken === 'string'
        ? req.body.trackingToken
        : undefined;
    return headerToken?.trim() || bodyToken?.trim() || undefined;
  }

  submit = async (req: Request, res: Response) => {
    const result = await this.requestService.submitRequest(req.auth, req.body);
    res.status(201).json({
      success: true,
      data: result,
    });
  };

  myRequests = async (req: Request, res: Response) => {
    if (!req.auth) throw new UnauthorizedError();
    const items = await this.requestService.listMyRequests(req.auth.userId);
    res.status(200).json({
      success: true,
      data: { requests: items },
    });
  };

  getOrTrack = async (req: Request, res: Response) => {
    const referenceOrId = String(req.params.id);
    const trackingToken = this.extractTrackingToken(req);
    const detail = await this.requestService.assertAccessAndGetDetail(
      referenceOrId,
      req.auth,
      trackingToken
    );
    res.status(200).json({
      success: true,
      data: detail,
    });
  };

  cancel = async (req: Request, res: Response) => {
    if (!req.auth) throw new UnauthorizedError();
    const requestId = String(req.params.id);
    const updated = await this.requestService.cancelOwnRequest(
      requestId,
      req.auth,
      req.body.note
    );
    res.status(200).json({
      success: true,
      data: { request: updated },
    });
  };

  postMessage = async (req: Request, res: Response) => {
    const referenceOrId = String(req.params.id);
    const trackingToken = this.extractTrackingToken(req);
    const msg = await this.requestService.postMessage(
      referenceOrId,
      req.body.messageText,
      req.auth,
      trackingToken,
      req.body.attachmentPath
    );
    res.status(201).json({
      success: true,
      data: { message: msg },
    });
  };
}
