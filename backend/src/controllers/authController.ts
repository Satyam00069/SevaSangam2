import { Request, Response } from 'express';
import { AuthService, getDashboardPathForRole } from '../services/authService.js';
import { UnauthorizedError } from '../utils/errors.js';

export class AuthController {
  constructor(private readonly authService: AuthService) {}

  sendOtp = async (req: Request, res: Response) => {
    const { email, purpose } = req.body;
    const result = await this.authService.sendOtp(email, purpose);

    res.status(200).json({
      success: true,
      data: result,
    });
  };

  verifyOtpLogin = async (req: Request, res: Response) => {
    const { email, otp } = req.body;
    const result = await this.authService.verifyOtpAndLogin(email, otp, {
      ipAddress: req.ip ?? null,
      userAgent: req.get('user-agent') ?? null,
    });

    res.status(200).json({
      success: true,
      data: result,
    });
  };

  verifyRegistrationOtp = async (req: Request, res: Response) => {
    const { email, otp } = req.body;
    const result = await this.authService.verifyRegistrationOtp(email, otp);

    res.status(200).json({
      success: true,
      data: result,
    });
  };

  register = async (req: Request, res: Response) => {
    const result = await this.authService.completeRegistration(req.body, {
      ipAddress: req.ip ?? null,
      userAgent: req.get('user-agent') ?? null,
    });

    res.status(201).json({
      success: true,
      data: result,
    });
  };

  me = async (req: Request, res: Response) => {
    if (!req.auth) {
      throw new UnauthorizedError();
    }

    res.status(200).json({
      success: true,
      data: {
        user: req.auth.profile,
        permissions: req.auth.permissions,
        redirectPath: getDashboardPathForRole(req.auth.role),
      },
    });
  };

  updateMe = async (req: Request, res: Response) => {
    if (!req.auth) {
      throw new UnauthorizedError();
    }

    const updated = await this.authService.updateOwnProfile(req.auth.userId, req.body);
    res.status(200).json({
      success: true,
      data: {
        user: updated,
      },
    });
  };

  logout = async (_req: Request, res: Response) => {
    res.status(200).json({
      success: true,
      message: 'Session closed',
    });
  };
}
