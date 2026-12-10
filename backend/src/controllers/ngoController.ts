import { Request, Response } from 'express';
import type { NgoService } from '../services/ngoService.js';
import type {
  AssistanceCategory,
  NgoVerificationStatus,
  PriorityLevel,
  RequestStatus,
} from '../types/operations.js';
import { UnauthorizedError } from '../utils/errors.js';

export class NgoController {
  constructor(private readonly ngoService: NgoService) {}

  register = async (req: Request, res: Response) => {
    if (!req.auth) throw new UnauthorizedError();
    const ngo = await this.ngoService.registerNgo(req.auth, req.body);
    res.status(201).json({
      success: true,
      data: { ngo },
    });
  };

  myNgo = async (req: Request, res: Response) => {
    if (!req.auth) throw new UnauthorizedError();
    const ngo = await this.ngoService.getMyNgo(req.auth.userId);
    res.status(200).json({
      success: true,
      data: { ngo },
    });
  };

  listAll = async (req: Request, res: Response) => {
    const status = typeof req.query.status === 'string'
      ? (req.query.status as NgoVerificationStatus)
      : undefined;
    const ngos = await this.ngoService.listNgos(status);
    res.status(200).json({
      success: true,
      data: { ngos },
    });
  };

  verify = async (req: Request, res: Response) => {
    if (!req.auth) throw new UnauthorizedError();
    const ngoId = String(req.params.ngoId);
    const ngo = await this.ngoService.verifyNgo(
      req.auth,
      ngoId,
      req.body.status,
      req.body.reviewNotes
    );
    res.status(200).json({
      success: true,
      data: { ngo },
    });
  };

  dashboard = async (req: Request, res: Response) => {
    if (!req.auth) throw new UnauthorizedError();
    const data = await this.ngoService.getDashboard(req.auth.userId);
    res.status(200).json({
      success: true,
      data,
    });
  };

  listRequests = async (req: Request, res: Response) => {
    if (!req.auth) throw new UnauthorizedError();
    const data = await this.ngoService.listOperationalRequests(req.auth.userId, {
      status: typeof req.query.status === 'string' ? (req.query.status as RequestStatus) : undefined,
      category: typeof req.query.category === 'string' ? (req.query.category as AssistanceCategory) : undefined,
      priority: typeof req.query.priority === 'string' ? (req.query.priority as PriorityLevel) : undefined,
      region: typeof req.query.region === 'string' ? req.query.region : undefined,
      search: typeof req.query.q === 'string' ? req.query.q : undefined,
    });
    res.status(200).json({
      success: true,
      data,
    });
  };

  acceptRequest = async (req: Request, res: Response) => {
    if (!req.auth) throw new UnauthorizedError();
    const requestId = String(req.params.requestId);
    const assignment = await this.ngoService.acceptRequest(
      req.auth.userId,
      requestId,
      req.body.notes
    );
    res.status(200).json({
      success: true,
      data: { assignment },
    });
  };

  rejectRequest = async (req: Request, res: Response) => {
    if (!req.auth) throw new UnauthorizedError();
    const requestId = String(req.params.requestId);
    const request = await this.ngoService.rejectRequest(
      req.auth.userId,
      requestId,
      req.body.reason
    );
    res.status(200).json({
      success: true,
      data: { request },
    });
  };

  updateProgress = async (req: Request, res: Response) => {
    if (!req.auth) throw new UnauthorizedError();
    const requestId = String(req.params.requestId);
    const request = await this.ngoService.updateRequestProgress(
      req.auth.userId,
      requestId,
      req.body.status,
      req.body.note
    );
    res.status(200).json({
      success: true,
      data: { request },
    });
  };

  listVolunteers = async (req: Request, res: Response) => {
    if (!req.auth) throw new UnauthorizedError();
    const volunteers = await this.ngoService.listMyVolunteers(req.auth.userId);
    res.status(200).json({
      success: true,
      data: { volunteers },
    });
  };

  assignVolunteer = async (req: Request, res: Response) => {
    if (!req.auth) throw new UnauthorizedError();
    const requestId = String(req.params.requestId);
    const assignment = await this.ngoService.assignVolunteer(
      req.auth.userId,
      requestId,
      req.body.volunteerUserId,
      req.body.notes
    );
    res.status(201).json({
      success: true,
      data: { volunteerAssignment: assignment },
    });
  };
}
