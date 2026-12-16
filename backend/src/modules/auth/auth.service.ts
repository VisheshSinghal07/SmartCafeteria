import bcrypt from 'bcryptjs';
import { Role } from '@prisma/client';
import { prisma } from '../../config/db';
import { config } from '../../config';
import { RegisterInput, LoginInput } from './auth.schema';
import { ConflictError, ForbiddenError, LockedError, NotFoundError, UnauthorizedError } from '../../utils/errors';
import { generateAccessToken } from '../../utils/jwt';
import { generateOpaqueToken, hashToken } from '../../utils/secureTokens';
import { sendEmail } from '../../services/email.service';
import { supabaseAuthService } from '../../services/supabaseAuth.service';
import { recordAudit } from '../../utils/audit';

import { ADMINS, publishChange } from '../../sockets/liveSync';

const SALT_ROUNDS = 12;
const MAX_FAILED_ATTEMPTS = 5;
const LOCK_DURATION_MS = 15 * 60 * 1000;
const REFRESH_TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const RESET_TOKEN_TTL_MS = 60 * 60 * 1000;
const EMAIL_VERIFICATION_TTL_MS = 24 * 60 * 60 * 1000;

const publicUserSelect = {
  id: true,
  name: true,
  email: true,
  role: true,
  phone: true,
  isActive: true,
  emailVerifiedAt: true,
  verificationRequired: true,
  createdAt: true,
} as const;

const parseRefreshTtlMs = (): number => {
  // config.jwt.refreshExpiresIn is a human string like "30d"; for the DB
  // record we just need a millisecond duration, so this only needs to
  // handle the small set of unit suffixes we actually configure.
  const match = /^(\d+)\s*(d|h|m)?$/.exec(config.jwt.refreshExpiresIn.trim());
  if (!match) return REFRESH_TOKEN_TTL_MS;
  const value = parseInt(match[1], 10);
  const unit = match[2] || 'd';
  const unitMs = unit === 'h' ? 3600_000 : unit === 'm' ? 60_000 : 86_400_000;
  return value * unitMs;
};

export interface SessionMeta {
  userAgent?: string;
  ipAddress?: string;
}

export class AuthService {
  private async createSupabaseUser(input: RegisterInput) {
    try {
      return await supabaseAuthService.signUp(input);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to create the Supabase account';
      if (/already registered|already exists|user already/i.test(message)) {
        throw new ConflictError('A user with this email already exists');
      }
      throw new UnauthorizedError(`Supabase signup failed: ${message}`);
    }
  }

  private async issueTokenPair(user: { id: string; email: string; role: Role }, meta?: SessionMeta) {
    const accessToken = generateAccessToken({ userId: user.id, email: user.email, role: user.role });

    const refreshToken = generateOpaqueToken();
    await prisma.refreshToken.create({
      data: {
        userId: user.id,
        tokenHash: hashToken(refreshToken),
        expiresAt: new Date(Date.now() + parseRefreshTtlMs()),
        userAgent: meta?.userAgent,
        ipAddress: meta?.ipAddress,
      },
    });

    return { accessToken, refreshToken };
  }

  async register(input: RegisterInput, meta?: SessionMeta) {
    const existingUser = await prisma.user.findUnique({ where: { email: input.email } });
    if (existingUser) {
      throw new ConflictError('A user with this email already exists');
    }

    const passwordHash = await bcrypt.hash(input.password, SALT_ROUNDS);
    const supabaseUser = supabaseAuthService.enabled ? await this.createSupabaseUser(input) : null;

    // Public signup can only ever create a STUDENT — see auth.schema.ts.
    const user = await prisma.user.create({
      data: {
        name: input.name,
        email: input.email,
        passwordHash,
        role: Role.STUDENT,
        phone: input.phone,
        verificationRequired: true,
        supabaseUserId: supabaseUser?.id,
      },
      select: publicUserSelect,
    });

    const tokens = await this.issueTokenPair(user, meta);
    if (!supabaseAuthService.enabled) await this.sendVerificationEmail(user.id, user.name, user.email);
    await recordAudit({ actorId: user.id, action: 'auth.register', targetType: 'User', targetId: user.id });
    publishChange('users', { roles: ADMINS }, 'created', [user.id]);

    return { user, ...tokens };
  }

  async login(input: LoginInput, meta?: SessionMeta) {
    const user = await prisma.user.findUnique({ where: { email: input.email } });

    // Same generic message whether the email doesn't exist or the password
    // is wrong — don't let login responses be used to enumerate accounts.
    if (!user) {
      throw new UnauthorizedError('Invalid email or password');
    }

    if (!user.isActive) {
      throw new ForbiddenError('This account has been deactivated. Contact an administrator.');
    }

    if (user.lockedUntil && user.lockedUntil > new Date()) {
      const minutesLeft = Math.ceil((user.lockedUntil.getTime() - Date.now()) / 60_000);
      throw new LockedError(`Too many failed attempts. Try again in ${minutesLeft} minute(s).`);
    }

    let isMatch = false;
    if (supabaseAuthService.enabled && user.supabaseUserId) {
      try {
        const supabaseUser = await supabaseAuthService.signIn(input.email, input.password);
        isMatch = !!supabaseUser;
        if (supabaseUser?.email_confirmed_at && !user.emailVerifiedAt) {
          await prisma.user.update({ where: { id: user.id }, data: { emailVerifiedAt: new Date(supabaseUser.email_confirmed_at) } });
          user.emailVerifiedAt = new Date(supabaseUser.email_confirmed_at);
        }
      } catch {
        throw new UnauthorizedError('Invalid email, password, or unverified email');
      }
    } else {
      isMatch = await bcrypt.compare(input.password, user.passwordHash);
    }

    if (!isMatch) {
      // A lock that has since expired starts a fresh count — otherwise the
      // stale counter (still >= MAX) would re-lock on the very next typo.
      const lockExpired = user.lockedUntil !== null && user.lockedUntil <= new Date();
      const failedLoginAttempts = (lockExpired ? 0 : user.failedLoginAttempts) + 1;
      const lockedUntil = failedLoginAttempts >= MAX_FAILED_ATTEMPTS ? new Date(Date.now() + LOCK_DURATION_MS) : null;

      await prisma.user.update({
        where: { id: user.id },
        data: { failedLoginAttempts, lockedUntil },
      });

      if (lockedUntil) {
        throw new LockedError('Too many failed attempts. This account is locked for 15 minutes.');
      }
      throw new UnauthorizedError('Invalid email or password');
    }

    await prisma.user.update({
      where: { id: user.id },
      data: { failedLoginAttempts: 0, lockedUntil: null, lastLoginAt: new Date() },
    });

    const tokens = await this.issueTokenPair(user, meta);

    return {
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        phone: user.phone,
        isActive: user.isActive,
        emailVerifiedAt: user.emailVerifiedAt,
        createdAt: user.createdAt,
      },
      ...tokens,
    };
  }

  /** Refresh-token rotation: the presented token is revoked and a new pair issued, so a stolen
   *  token can only ever be used once before the legitimate owner's next refresh invalidates it. */
  async refresh(rawToken: string, meta?: SessionMeta) {
    const tokenHash = hashToken(rawToken);
    const record = await prisma.refreshToken.findUnique({ where: { tokenHash }, include: { user: true } });

    if (!record || record.revokedAt || record.expiresAt < new Date()) {
      throw new UnauthorizedError('Refresh token is invalid or has expired');
    }

    if (!record.user.isActive) {
      throw new ForbiddenError('This account has been deactivated. Contact an administrator.');
    }

    // Conditional on still being unrevoked, so two concurrent refreshes with
    // the same token can't both succeed and fork the session.
    const revoked = await prisma.refreshToken.updateMany({
      where: { id: record.id, revokedAt: null },
      data: { revokedAt: new Date(), lastUsedAt: new Date() },
    });
    if (revoked.count === 0) {
      throw new UnauthorizedError('Refresh token is invalid or has expired');
    }

    // Carries the session's identity (same device/browser) forward to the new
    // token record, rather than losing it on every rotation.
    return this.issueTokenPair(record.user, meta ?? { userAgent: record.userAgent ?? undefined, ipAddress: record.ipAddress ?? undefined });
  }

  async logout(rawToken?: string) {
    if (!rawToken) return;
    await prisma.refreshToken.updateMany({
      where: { tokenHash: hashToken(rawToken), revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  async logoutAll(userId: string) {
    await prisma.refreshToken.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } });
  }

  /** Lists this user's active (non-revoked, non-expired) sessions — the "signed in on these
   *  devices" view a user needs before they can revoke just one of them. */
  async listSessions(userId: string) {
    const sessions = await prisma.refreshToken.findMany({
      where: { userId, revokedAt: null, expiresAt: { gt: new Date() } },
      select: { id: true, userAgent: true, ipAddress: true, createdAt: true, lastUsedAt: true, expiresAt: true },
      orderBy: { lastUsedAt: 'desc' },
    });
    return sessions;
  }

  /** Revokes one specific session by id. Scoped to the caller's own userId so a session id
   *  can't be guessed to sign someone else out. */
  async revokeSession(userId: string, sessionId: string) {
    const result = await prisma.refreshToken.updateMany({
      where: { id: sessionId, userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    if (result.count === 0) {
      throw new NotFoundError('Session not found');
    }
  }

  async forgotPassword(email: string) {
    const user = await prisma.user.findUnique({ where: { email } });

    // Always behave the same way whether or not the email is registered —
    // otherwise this endpoint becomes an account-enumeration oracle.
    if (user && user.isActive) {
      const rawToken = generateOpaqueToken();
      await prisma.passwordResetToken.create({
        data: {
          userId: user.id,
          tokenHash: hashToken(rawToken),
          expiresAt: new Date(Date.now() + RESET_TOKEN_TTL_MS),
        },
      });

      const resetLink = `${config.clientUrl}/reset-password?token=${rawToken}`;
      await sendEmail({
        to: user.email,
        subject: 'Reset your Smart Campus password',
        text: `We received a request to reset your password. This link expires in 1 hour:\n\n${resetLink}\n\nIf you didn't request this, you can ignore this email.`,
      });
    }

    return { message: 'If that email is registered, a reset link has been sent.' };
  }

  async resetPassword(rawToken: string, newPassword: string) {
    const tokenHash = hashToken(rawToken);
    const record = await prisma.passwordResetToken.findUnique({ where: { tokenHash } });

    if (!record || record.usedAt || record.expiresAt < new Date()) {
      throw new UnauthorizedError('This reset link is invalid or has expired');
    }

    const passwordHash = await bcrypt.hash(newPassword, SALT_ROUNDS);

    await prisma.$transaction(async tx => {
      // Claim the token first (single-use, even under concurrent requests).
      const claimed = await tx.passwordResetToken.updateMany({
        where: { id: record.id, usedAt: null },
        data: { usedAt: new Date() },
      });
      if (claimed.count === 0) {
        throw new UnauthorizedError('This reset link is invalid or has expired');
      }
      await tx.user.update({
        where: { id: record.userId },
        data: { passwordHash, failedLoginAttempts: 0, lockedUntil: null },
      });
      // Resetting a password should force every existing session to re-authenticate.
      await tx.refreshToken.updateMany({ where: { userId: record.userId, revokedAt: null }, data: { revokedAt: new Date() } });
    });

    await recordAudit({ actorId: record.userId, action: 'auth.password_reset', targetType: 'User', targetId: record.userId });
  }

  private async sendVerificationEmail(userId: string, name: string, email: string) {
    const rawToken = generateOpaqueToken();
    await prisma.emailVerificationToken.create({
      data: { userId, tokenHash: hashToken(rawToken), expiresAt: new Date(Date.now() + EMAIL_VERIFICATION_TTL_MS) },
    });
    const link = `${config.clientUrl}/verify-email?token=${rawToken}`;
    await sendEmail({
      to: email,
      subject: 'Verify your Smart Campus email',
      text: `Hi ${name}, verify your Smart Campus account within 24 hours:

${link}

If you did not create this account, you can ignore this email.`,
    });
  }

  async verifyEmail(rawToken: string) {
    const record = await prisma.emailVerificationToken.findUnique({ where: { tokenHash: hashToken(rawToken) }, include: { user: true } });
    if (!record || record.usedAt || record.expiresAt < new Date()) throw new UnauthorizedError('This verification link is invalid or has expired');

    await prisma.$transaction(async tx => {
      const claimed = await tx.emailVerificationToken.updateMany({ where: { id: record.id, usedAt: null }, data: { usedAt: new Date() } });
      if (claimed.count === 0) throw new UnauthorizedError('This verification link is invalid or has expired');
      await tx.user.update({ where: { id: record.userId }, data: { emailVerifiedAt: new Date() } });
    });
    await recordAudit({ actorId: record.userId, action: 'auth.email_verified', targetType: 'User', targetId: record.userId });
    publishChange('users', { users: [record.userId], roles: ADMINS }, 'updated', [record.userId]);
  }

  async resendVerification(userId: string) {
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { id: true, name: true, email: true, emailVerifiedAt: true } });
    if (!user) throw new UnauthorizedError('User session invalid');
    if (user.emailVerifiedAt) return { message: 'This email is already verified.' };
    await prisma.emailVerificationToken.updateMany({ where: { userId, usedAt: null }, data: { usedAt: new Date() } });
    if (supabaseAuthService.enabled) {
      try {
        await supabaseAuthService.resendSignup(user.email);
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Unable to resend the verification email';
        throw new UnauthorizedError(message);
      }
    } else {
      await this.sendVerificationEmail(user.id, user.name, user.email);
    }
    return { message: 'A new verification link has been sent.' };
  }

  async syncSupabaseEmailVerification(accessToken: string) {
    if (!supabaseAuthService.enabled) throw new UnauthorizedError('Supabase Auth is not configured');
    let supabaseUser;
    try {
      supabaseUser = await supabaseAuthService.getUser(accessToken);
    } catch {
      throw new UnauthorizedError('Invalid Supabase verification session');
    }
    if (!supabaseUser?.email_confirmed_at) throw new UnauthorizedError('This email has not been verified by Supabase');
    const user = await prisma.user.findUnique({ where: { supabaseUserId: supabaseUser.id } });
    if (!user) throw new NotFoundError('Campus account not found');
    await prisma.user.update({ where: { id: user.id }, data: { emailVerifiedAt: new Date(supabaseUser.email_confirmed_at) } });
    await recordAudit({ actorId: user.id, action: 'auth.email_verified', targetType: 'User', targetId: user.id });
    publishChange('users', { users: [user.id], roles: ADMINS }, 'updated', [user.id]);
  }

  async getMe(userId: string) {
    const user = await prisma.user.findUnique({ where: { id: userId }, select: publicUserSelect });

    if (!user) {
      throw new UnauthorizedError('User session invalid');
    }

    return user;
  }
}

export const authService = new AuthService();
