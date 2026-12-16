import { Request, Response, NextFunction } from 'express';
import { authService, SessionMeta } from './auth.service';
import { sendSuccess } from '../../utils/response';

const sessionMeta = (req: Request): SessionMeta => ({
  userAgent: req.headers['user-agent'],
  ipAddress: req.ip,
});

export class AuthController {
  async register(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await authService.register(req.body, sessionMeta(req));
      return sendSuccess(res, result, 'Account created successfully', 201);
    } catch (error) {
      return next(error);
    }
  }

  async login(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await authService.login(req.body, sessionMeta(req));
      return sendSuccess(res, result, 'Login successful');
    } catch (error) {
      return next(error);
    }
  }

  async refresh(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await authService.refresh(req.body.refreshToken, sessionMeta(req));
      return sendSuccess(res, result, 'Token refreshed');
    } catch (error) {
      return next(error);
    }
  }

  async logout(req: Request, res: Response, next: NextFunction) {
    try {
      await authService.logout(req.body.refreshToken);
      return sendSuccess(res, null, 'Logged out');
    } catch (error) {
      return next(error);
    }
  }

  async logoutAll(req: Request, res: Response, next: NextFunction) {
    try {
      await authService.logoutAll(req.user!.userId);
      return sendSuccess(res, null, 'Logged out of all devices');
    } catch (error) {
      return next(error);
    }
  }

  async listSessions(req: Request, res: Response, next: NextFunction) {
    try {
      const sessions = await authService.listSessions(req.user!.userId);
      return sendSuccess(res, sessions, 'Active sessions retrieved');
    } catch (error) {
      return next(error);
    }
  }

  async revokeSession(req: Request, res: Response, next: NextFunction) {
    try {
      await authService.revokeSession(req.user!.userId, req.params.id);
      return sendSuccess(res, null, 'Session revoked');
    } catch (error) {
      return next(error);
    }
  }

  async forgotPassword(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await authService.forgotPassword(req.body.email);
      return sendSuccess(res, null, result.message);
    } catch (error) {
      return next(error);
    }
  }

  async resetPassword(req: Request, res: Response, next: NextFunction) {
    try {
      await authService.resetPassword(req.body.token, req.body.password);
      return sendSuccess(res, null, 'Password updated. Please sign in again.');
    } catch (error) {
      return next(error);
    }
  }

  async verifyEmail(req: Request, res: Response, next: NextFunction) {
    try {
      await authService.verifyEmail(req.body.token);
      return sendSuccess(res, null, 'Email verified successfully');
    } catch (error) {
      return next(error);
    }
  }

  async verifySupabaseEmail(req: Request, res: Response, next: NextFunction) {
    try {
      await authService.syncSupabaseEmailVerification(req.body.accessToken);
      return sendSuccess(res, null, 'Email verified successfully');
    } catch (error) {
      return next(error);
    }
  }

  async resendVerification(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await authService.resendVerification(req.user!.userId);
      return sendSuccess(res, null, result.message);
    } catch (error) {
      return next(error);
    }
  }

  async me(req: Request, res: Response, next: NextFunction) {
    try {
      const user = await authService.getMe(req.user!.userId);
      return sendSuccess(res, user, 'Profile retrieved successfully');
    } catch (error) {
      return next(error);
    }
  }
}

export const authController = new AuthController();
