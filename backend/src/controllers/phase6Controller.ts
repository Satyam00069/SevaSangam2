import { Request, Response } from 'express';
import type { VolunteerAndResourceService } from '../services/volunteerAndResourceService.js';
import { UnauthorizedError } from '../utils/errors.js';

export class Phase6Controller {
  constructor(private readonly service: VolunteerAndResourceService) {}

  registerVolunteer = async (req: Request, res: Response) => {
    if (!req.auth) throw new UnauthorizedError();
    const volunteer = await this.service.registerVolunteer(req.auth, req.body);
    res.status(201).json({ success: true, data: { volunteer } });
  };

  verifyVolunteer = async (req: Request, res: Response) => {
    if (!req.auth) throw new UnauthorizedError();
    const volunteer = await this.service.verifyVolunteer(
      req.auth,
      String(req.params.volunteerId),
      req.body.isVerified,
      req.body.ngoId
    );
    res.status(200).json({ success: true, data: { volunteer } });
  };

  listVolunteers = async (req: Request, res: Response) => {
    if (!req.auth) throw new UnauthorizedError();
    const volunteers = await this.service.listVolunteers(req.auth);
    res.status(200).json({ success: true, data: { volunteers } });
  };

  volunteerDashboard = async (req: Request, res: Response) => {
    if (!req.auth) throw new UnauthorizedError();
    const data = await this.service.getMyVolunteerDashboard(req.auth.userId);
    res.status(200).json({ success: true, data });
  };

  updateAvailability = async (req: Request, res: Response) => {
    if (!req.auth) throw new UnauthorizedError();
    const volunteer = await this.service.setAvailability(
      req.auth.userId,
      req.body.isAvailable,
      req.body.notes
    );
    res.status(200).json({ success: true, data: { volunteer } });
  };

  updateTask = async (req: Request, res: Response) => {
    if (!req.auth) throw new UnauthorizedError();
    const assignment = await this.service.updateTaskProgress(
      req.auth.userId,
      String(req.params.assignmentId),
      req.body
    );
    res.status(200).json({ success: true, data: { assignment } });
  };

  createWarehouse = async (req: Request, res: Response) => {
    if (!req.auth) throw new UnauthorizedError();
    const warehouse = await this.service.createWarehouse(req.auth.userId, req.body);
    res.status(201).json({ success: true, data: { warehouse } });
  };

  inventoryOverview = async (req: Request, res: Response) => {
    if (!req.auth) throw new UnauthorizedError();
    const data = await this.service.getInventoryOverview(req.auth.userId);
    res.status(200).json({ success: true, data });
  };

  addResource = async (req: Request, res: Response) => {
    if (!req.auth) throw new UnauthorizedError();
    const resource = await this.service.addResource(req.auth.userId, req.body);
    res.status(201).json({ success: true, data: { resource } });
  };

  mutateStock = async (req: Request, res: Response) => {
    if (!req.auth) throw new UnauthorizedError();
    const result = await this.service.mutateStock(
      req.auth.userId,
      String(req.params.resourceId),
      req.body
    );
    res.status(200).json({ success: true, data: result });
  };

  createReliefCentre = async (req: Request, res: Response) => {
    if (!req.auth) throw new UnauthorizedError();
    const centre = await this.service.createReliefCentre(req.auth, req.body);
    res.status(201).json({ success: true, data: { centre } });
  };

  listReliefCentres = async (req: Request, res: Response) => {
    const centres = await this.service.listReliefCentres(req.auth);
    res.status(200).json({ success: true, data: { centres } });
  };

  publishReliefCentre = async (req: Request, res: Response) => {
    if (!req.auth) throw new UnauthorizedError();
    const centre = await this.service.publishReliefCentre(
      req.auth,
      String(req.params.centreId),
      req.body
    );
    res.status(200).json({ success: true, data: { centre } });
  };
}
