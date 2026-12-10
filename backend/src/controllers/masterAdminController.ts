import { Request, Response } from 'express';
import type { MasterAdminService } from '../services/masterAdminService.js';
import type { UserRole } from '../types/auth.js';
import { UnauthorizedError } from '../utils/errors.js';

export class MasterAdminController {
  constructor(private readonly masterAdminService: MasterAdminService) {}

  overview = async (_req: Request, res: Response) => {
    const stats = await this.masterAdminService.getOverviewStats();
    res.status(200).json({
      success: true,
      data: {
        stats,
        systemHealth: {
          apiStatus: 'HEALTHY',
          timestamp: new Date().toISOString(),
          uptimeSeconds: Math.floor(process.uptime()),
        },
      },
    });
  };

  listUsers = async (req: Request, res: Response) => {
    const query = typeof req.query.q === 'string' ? req.query.q : undefined;
    const role = typeof req.query.role === 'string' ? (req.query.role as UserRole) : undefined;
    const verifiedOnly = req.query.verifiedOnly === 'true';

    const users = await this.masterAdminService.listUsers({
      query,
      role,
      verifiedOnly,
    });

    res.status(200).json({
      success: true,
      data: { users },
    });
  };

  listAdministrators = async (_req: Request, res: Response) => {
    const data = await this.masterAdminService.listAdministrators();
    res.status(200).json({
      success: true,
      data,
    });
  };

  promoteAdministrator = async (req: Request, res: Response) => {
    if (!req.auth) throw new UnauthorizedError();

    const { targetUserId, reason, permissions } = req.body;
    const promoted = await this.masterAdminService.promoteToAdmin(
      req.auth.profile,
      targetUserId,
      reason,
      permissions,
      {
        ipAddress: req.ip ?? null,
        userAgent: req.get('user-agent') ?? null,
      }
    );

    res.status(200).json({
      success: true,
      data: promoted,
    });
  };

  revokeAdministrator = async (req: Request, res: Response) => {
    if (!req.auth) throw new UnauthorizedError();

    const { targetUserId, fallbackRole, reason } = req.body;
    const updatedProfile = await this.masterAdminService.revokeAdmin(
      req.auth.profile,
      targetUserId,
      fallbackRole,
      reason,
      {
        ipAddress: req.ip ?? null,
        userAgent: req.get('user-agent') ?? null,
      }
    );

    res.status(200).json({
      success: true,
      data: { profile: updatedProfile },
    });
  };

  updateAdministratorPermissions = async (req: Request, res: Response) => {
    if (!req.auth) throw new UnauthorizedError();

    const targetUserId = String(req.params.userId);
    const { reason, permissions } = req.body;
    const updated = await this.masterAdminService.updatePermissions(
      req.auth.profile,
      targetUserId,
      permissions,
      reason,
      {
        ipAddress: req.ip ?? null,
        userAgent: req.get('user-agent') ?? null,
      }
    );

    res.status(200).json({
      success: true,
      data: { permissions: updated },
    });
  };

  listAuditLogs = async (req: Request, res: Response) => {
    const action = typeof req.query.action === 'string' ? req.query.action : undefined;
    const actorId = typeof req.query.actorId === 'string' ? req.query.actorId : undefined;
    const limit = req.query.limit ? Math.min(Number(req.query.limit) || 100, 250) : 100;

    const logs = await this.masterAdminService.listAuditLogs({
      action,
      actorId,
      limit,
    });

    res.status(200).json({
      success: true,
      data: { logs },
    });
  };
}
