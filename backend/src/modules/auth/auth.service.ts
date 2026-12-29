import { BadRequestException, ConflictException, Injectable, NotFoundException, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { AccountRole, Prisma } from '@prisma/client';
import { hash, verify, Algorithm } from '@node-rs/argon2';
import { createHmac, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { AuthPrincipal, AuthTokens, PublicUser } from '../../common/interfaces/auth.interface.js';
import type { RegisterDto, LoginDto, GoogleLoginDto, ChangePasswordDto, ResetPasswordDto } from './dto/auth.dto.js';
import { refreshPattern, uuidPattern } from '../../common/constants/auth.constants.js';
import { UnverifiedEmails } from './unverified-emails.js';
import { nationalNumber, verifyPhoneProof } from './firebase-phone.js';

const publicUser = { id: true, email: true, name: true, role: true, phone: true } as const;
const passwordOptions = { algorithm: Algorithm.Argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1, outputLen: 32 };
// Neon can take several seconds to wake from sleep, and a slow network adds more. Prisma's defaults (2 s to start, 5 s to finish)
// made sign-up fail with P2028 "Transaction not found / timed out", so allow more time.
const transactionLimits = { maxWait: 15000, timeout: 20000 };
export const issuer = 'agentmart-api';
export const audience = 'agentmart-clients';

export function durationSeconds(value: string): number {
  const match = /^([1-9]\d*)(s|m|h|d)$/.exec(value);
  if (!match) throw Error('Invalid authentication token duration.');
  const units: Record<string, number> = { s: 1, m: 60, h: 3600, d: 86400 };
  const seconds = Number(match[1]) * units[match[2]];
  if (!Number.isSafeInteger(seconds)) throw Error('Authentication token duration is too large.');
  return seconds;
}

@Injectable()
export class AuthService {
  private readonly dummyHash = hash(randomBytes(32), passwordOptions);

  constructor(private readonly prisma: PrismaService, private readonly config: ConfigService, private readonly jwt: JwtService, private readonly unverified: UnverifiedEmails) {}

  private database() {
    if (!this.prisma.configured) throw new ServiceUnavailableException('Authentication database is not configured.');
    return this.prisma;
  }

  private refreshHash(token: string): string {
    return createHmac('sha256', this.config.getOrThrow<string>('auth.refreshSecret')).update(token).digest('hex');
  }

  private nextRefreshToken(id: string, token: string): string {
    return `${id}.${createHmac('sha256', this.config.getOrThrow<string>('auth.refreshSecret')).update(`next:${token}`).digest('base64url')}`;
  }

  private newSession(userId: string) {
    const id = randomUUID();
    const token = `${id}.${randomBytes(32).toString('base64url')}`;
    const seconds = durationSeconds(this.config.getOrThrow<string>('auth.refreshExpiration'));
    return { token, record: { id, userId, tokenHash: this.refreshHash(token), expiresAt: new Date(Date.now() + seconds * 1000) } };
  }

  private async issue(user: PublicUser, sessionId: string, refreshToken: string, refreshExpiry: Date): Promise<AuthTokens> {
    const seconds = durationSeconds(this.config.getOrThrow<string>('auth.accessExpiration'));
    const accessToken = await this.jwt.signAsync({ sub: user.id, sid: sessionId, type: 'access' }, {
      secret: this.config.getOrThrow<string>('auth.accessSecret'), algorithm: 'HS256', issuer, audience, expiresIn: seconds,
    });
    return { accessToken, refreshToken, expiresAt: Date.now() + seconds * 1000, refreshExpiresAt: refreshExpiry.getTime(), user };
  }

  async register(input: RegisterDto): Promise<AuthTokens> {
    const db = this.database();
    // When FIREBASE_PROJECT_ID is set, the mobile number must be proven with an SMS OTP before the account is created.
    let phone = input.phone || null;
    const projectId = this.config.get<string>('firebase.projectId');
    if (projectId) {
      if (!input.phoneProof) throw new BadRequestException('Verify your mobile number with the OTP to create an account.');
      const verified = await verifyPhoneProof(input.phoneProof, projectId);
      if (input.phone && nationalNumber(input.phone) !== verified.phone) throw new BadRequestException('The verified mobile number does not match the one entered.');
      phone = verified.phone;
    }
    const passwordHash = await hash(input.password, passwordOptions);
    await this.unverified.prepare();
    try {
      const result = await db.$transaction(async tx => {
        const user = await tx.user.create({ data: { email: input.email.trim().toLowerCase(), phone, name: input.name.trim(), passwordHash, role: input.role || AccountRole.BUYER }, select: publicUser });
        await tx.unverifiedEmail.create({ data: { userId: user.id } });
        const session = this.newSession(user.id);
        await tx.refreshSession.create({ data: session.record });
        return { user, session };
      }, transactionLimits);
      return this.issue(result.user, result.session.record.id, result.session.token, result.session.record.expiresAt);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') throw new ConflictException(String(error.meta?.target).includes('phone') ? 'An account with this mobile number already exists.' : 'An account with this email already exists.');
      throw error;
    }
  }

  async login(input: LoginDto): Promise<AuthTokens> {
    const db = this.database();
    const user = await db.user.findUnique({ where: input.email ? { email: input.email.trim().toLowerCase() } : { phone: input.phone! } });
    let valid = false;
    try { valid = await verify(user?.passwordHash || await this.dummyHash, input.password); } catch { /* Malformed stored hashes cannot authenticate. */ }
    if (!user || !valid) throw new UnauthorizedException('Email or password is incorrect.');
    // One account works as both Buyer and Seller: signing in from the other workspace switches the account to it.
    if (input.role && user.role !== input.role) { await db.user.update({ where: { id: user.id }, data: { role: input.role } }); user.role = input.role; }
    const session = this.newSession(user.id);
    await db.refreshSession.create({ data: session.record });
    return this.issue({ id: user.id, email: user.email, name: user.name, role: user.role, phone: user.phone }, session.record.id, session.token, session.record.expiresAt);
  }

  // Sign in with Google: the ID token is verified by Google, must be issued to one of our client IDs, and its email must be verified.
  async google(input: GoogleLoginDto): Promise<AuthTokens> {
    const db = this.database();
    const allowed = (process.env.GOOGLE_CLIENT_IDS || '').split(',').map(id => id.trim()).filter(Boolean);
    if (!allowed.length) throw new ServiceUnavailableException('Google sign-in is not set up yet.');
    let claims: { aud?: string; iss?: string; email?: string; email_verified?: string | boolean; name?: string; exp?: string };
    try {
      const response = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(input.idToken)}`, { signal: AbortSignal.timeout(8000) });
      if (!response.ok) throw new Error('rejected');
      claims = await response.json() as typeof claims;
    } catch { throw new UnauthorizedException('Google sign-in could not be verified. Try again.'); }
    const verified = claims.email_verified === true || claims.email_verified === 'true';
    if (!claims.aud || !allowed.includes(claims.aud) || !['accounts.google.com', 'https://accounts.google.com'].includes(claims.iss || '') || !claims.email || !verified || Number(claims.exp) * 1000 <= Date.now()) {
      throw new UnauthorizedException('Google sign-in could not be verified. Try again.');
    }
    const email = claims.email.trim().toLowerCase();
    let user = await db.user.findUnique({ where: { email }, select: publicUser });
    // Google proves who owns this email. An account made with a password never proved it, so someone else may have made it with this address:
    // the first Google sign-in takes the account over for the owner. The old password, mobile number and signed-in devices stop working.
    if (user && await this.unverified.has(user.id)) {
      const [passwordHash, id] = [await hash(randomBytes(32).toString('base64url'), passwordOptions), user.id];
      [user] = await db.$transaction([
        db.user.update({ where: { id }, data: { passwordHash, phone: null }, select: publicUser }),
        db.refreshSession.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: new Date() } }),
        db.unverifiedEmail.deleteMany({ where: { userId: id } }),
      ]);
    }
    if (user && input.role && user.role !== input.role) user = await db.user.update({ where: { id: user.id }, data: { role: input.role }, select: publicUser });
    if (!user) {
      // New Google accounts get a random password nobody knows, so they can only sign in with Google (or after a reset).
      const passwordHash = await hash(randomBytes(32).toString('base64url'), passwordOptions);
      user = await db.user.create({ data: { email, name: (claims.name || email.split('@')[0]).trim().slice(0, 100), passwordHash, role: input.role || AccountRole.BUYER }, select: publicUser });
    }
    const session = this.newSession(user.id);
    await db.refreshSession.create({ data: session.record });
    return this.issue(user, session.record.id, session.token, session.record.expiresAt);
  }

  async refresh(token: string | undefined): Promise<AuthTokens> {
    if (!token || !refreshPattern.test(token)) throw new UnauthorizedException('Sign in again to continue.');
    const db = this.database();
    const id = token.split('.')[0];
    const session = await db.refreshSession.findUnique({ where: { id }, include: { user: { select: publicUser } } });
    const candidate = Buffer.from(this.refreshHash(token), 'hex');
    const stored = Buffer.from(session?.tokenHash || '0'.repeat(64), 'hex');
    if (!session || session.revokedAt || session.expiresAt.getTime() <= Date.now()) throw new UnauthorizedException('Sign in again to continue.');
    // The next token is worked out from this one and the server's secret. When the reply is lost on a weak network, or two browser tabs
    // refresh together, the same token arrives again: it is exactly one step behind, so the same next token is handed over once more.
    const next = this.nextRefreshToken(id, token);
    const following = Buffer.from(this.refreshHash(next), 'hex');
    if (following.length === stored.length && timingSafeEqual(following, stored)) return this.issue(session.user, id, next, session.expiresAt);
    if (candidate.length !== stored.length || !timingSafeEqual(candidate, stored)) throw new UnauthorizedException('Sign in again to continue.');
    const updated = await db.refreshSession.updateMany({ where: { id, tokenHash: session.tokenHash, revokedAt: null, expiresAt: { gt: new Date() } }, data: { tokenHash: this.refreshHash(next) } });
    if (updated.count !== 1) {
      // Another request with the same token was a moment faster: it stored this same next token. Anything else is refused.
      const same = await db.refreshSession.count({ where: { id, tokenHash: this.refreshHash(next), revokedAt: null, expiresAt: { gt: new Date() } } });
      if (!same) throw new UnauthorizedException('This refresh token has already been used.');
    }
    return this.issue(session.user, id, next, session.expiresAt);
  }

  async validateAccess(payload: Record<string, unknown>): Promise<AuthPrincipal> {
    if (payload.type !== 'access' || typeof payload.sub !== 'string' || typeof payload.sid !== 'string' || !uuidPattern.test(payload.sub) || !uuidPattern.test(payload.sid)) throw new UnauthorizedException();
    const session = await this.database().refreshSession.findFirst({ where: { id: payload.sid, userId: payload.sub, revokedAt: null, expiresAt: { gt: new Date() } }, include: { user: { select: publicUser } } });
    if (!session) throw new UnauthorizedException('Your session has expired. Sign in again.');
    return { user: session.user, sessionId: session.id };
  }

  async sessionActive(userId: string, sessionId: string): Promise<boolean> {
    return (await this.database().refreshSession.count({ where: { id: sessionId, userId, revokedAt: null, expiresAt: { gt: new Date() } } })) > 0;
  }

  // Switches the signed-in account between its Buyer and Seller workspaces. It is the same account, so no new sign-in is needed.
  async switchRole(principal: AuthPrincipal, role: AccountRole): Promise<PublicUser> {
    return this.database().user.update({ where: { id: principal.user.id }, data: { role }, select: publicUser });
  }

  // Lets a signed-in user add or change their own mobile number (10 digits, already validated by the controller).
  // When FIREBASE_PROJECT_ID is set, the new number must be proven with an SMS OTP, as at sign-up.
  async updatePhone(principal: AuthPrincipal, phone: string, phoneProof?: string): Promise<PublicUser> {
    const projectId = this.config.get<string>('firebase.projectId');
    if (projectId) {
      if (!phoneProof) throw new BadRequestException('Verify your mobile number with the OTP first.');
      const verified = await verifyPhoneProof(phoneProof, projectId);
      if (nationalNumber(phone) !== verified.phone) throw new BadRequestException('The verified mobile number does not match the one entered.');
    }
    try { return await this.database().user.update({ where: { id: principal.user.id }, data: { phone }, select: publicUser }); }
    catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') throw new ConflictException('An account with this mobile number already exists.');
      throw error;
    }
  }

  // Deletes the signed-in user's own account. Sessions, saved and compared properties and drafts are removed with it.
  // Enquiries already sent stay with the seller (they are the seller's records) but lose the buyer's name, email and mobile number.
  // A seller who still owns a firm or listings must remove or hand those over first, so their buyers' enquiries are not orphaned.
  async deleteAccount(principal: AuthPrincipal): Promise<void> {
    const id = principal.user.id;
    await this.database().$transaction(async tx => {
      const [firms, listings] = await Promise.all([tx.firm.count({ where: { ownerId: id } }), tx.property.count({ where: { ownerId: id } })]);
      if (firms || listings) throw new ConflictException('This account still owns a firm or listings. Remove or hand them over in Seller Studio, then delete the account.');
      await tx.enquiry.updateMany({ where: { buyerId: id }, data: { buyerId: null, name: 'Deleted user', email: null, phone: null } });
      await tx.user.delete({ where: { id } });
    }, transactionLimits);
  }

  // Change your own password: the current one must be right. Every other signed-in device is signed out; this one stays signed in.
  async changePassword(principal: AuthPrincipal, input: ChangePasswordDto): Promise<void> {
    const db = this.database();
    const user = await db.user.findUnique({ where: { id: principal.user.id }, select: { id: true, passwordHash: true } });
    let valid = false;
    try { valid = !!user && await verify(user.passwordHash, input.currentPassword); } catch { /* Malformed stored hashes cannot authenticate. */ }
    if (!user || !valid) throw new BadRequestException('Your current password is incorrect.');
    if (input.newPassword === input.currentPassword) throw new BadRequestException('Choose a new password that is different from your current one.');
    const passwordHash = await hash(input.newPassword, passwordOptions);
    await db.$transaction([
      db.user.update({ where: { id: user.id }, data: { passwordHash } }),
      db.refreshSession.updateMany({ where: { userId: user.id, revokedAt: null, id: { not: principal.sessionId } }, data: { revokedAt: new Date() } }),
    ]);
  }

  // Forgot password: the mobile number on the account is proven with an SMS OTP (Firebase), then the password is replaced
  // and every signed-in device is signed out. Without FIREBASE_PROJECT_ID there is no way to prove ownership, so reset is off.
  async resetPassword(input: ResetPasswordDto): Promise<void> {
    const projectId = this.config.get<string>('firebase.projectId');
    if (!projectId) throw new ServiceUnavailableException('Password reset is not available yet. Contact support.');
    const db = this.database();
    const verified = await verifyPhoneProof(input.phoneProof, projectId);
    const user = await db.user.findUnique({ where: { phone: verified.phone }, select: { id: true } });
    if (!user) throw new NotFoundException('No iSmart Realty account uses this mobile number. Create an account instead.');
    const passwordHash = await hash(input.newPassword, passwordOptions);
    await db.$transaction([
      db.user.update({ where: { id: user.id }, data: { passwordHash } }),
      db.refreshSession.updateMany({ where: { userId: user.id, revokedAt: null }, data: { revokedAt: new Date() } }),
    ]);
  }

  // Ends the session behind an access token or a refresh token. False when neither names a session that is still open.
  async logout(accessToken: string | undefined, refreshToken: string | undefined): Promise<boolean> {
    const db = this.database(), sessions = new Set<string>();
    if (accessToken) {
      const claims = await this.jwt.verifyAsync<Record<string, unknown>>(accessToken, { secret: this.config.getOrThrow<string>('auth.accessSecret'), algorithms: ['HS256'], issuer, audience, ignoreExpiration: true }).catch(() => null);
      if (claims?.type === 'access' && typeof claims.sid === 'string' && uuidPattern.test(claims.sid)) sessions.add(claims.sid);
    }
    if (refreshToken && refreshPattern.test(refreshToken)) {
      const id = refreshToken.split('.')[0], stored = await db.refreshSession.findUnique({ where: { id }, select: { tokenHash: true } });
      if (stored && [this.refreshHash(refreshToken), this.refreshHash(this.nextRefreshToken(id, refreshToken))].includes(stored.tokenHash)) sessions.add(id);
    }
    if (!sessions.size) return false;
    return (await db.refreshSession.updateMany({ where: { id: { in: [...sessions] }, revokedAt: null }, data: { revokedAt: new Date() } })).count > 0;
  }
}
