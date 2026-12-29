import { Body, Controller, Delete, ForbiddenException, Get, Headers, HttpCode, Patch, Post, Req, Res, UnauthorizedException, UseGuards } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiBearerAuth, ApiCreatedResponse, ApiHeader, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { CookieOptions, Request, Response } from 'express';
import type { AuthenticatedRequest, AuthTokens } from '../../common/interfaces/auth.interface.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { AuthService } from './auth.service.js';
import { ChangePasswordDto, CurrentUserResponseDto, GoogleLoginDto, LoginDto, LogoutResponseDto, RefreshDto, RegisterDto, ResetPasswordDto, SessionResponseDto, SessionStatusDto, SessionStatusResponseDto, SwitchRoleDto, UpdatePhoneDto } from './dto/auth.dto.js';

const cookieName = 'agentmart_refresh';

@ApiTags('authentication')
@ApiHeader({ name: 'X-Auth-Client', required: false, description: 'Use web for HttpOnly refresh cookies; native clients receive the refresh token in JSON.' })
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService, private readonly config: ConfigService) {}

  private cookieOptions(): CookieOptions {
    return { httpOnly: true, secure: this.config.get<string>('app.environment') === 'production', sameSite: 'strict', path: `/${this.config.getOrThrow<string>('app.prefix')}/auth` };
  }

  private output(tokens: AuthTokens, client: string | undefined, response: Response) {
    const { refreshToken, refreshExpiresAt, ...session } = tokens;
    if (client === 'web') {
      response.cookie(cookieName, refreshToken, { ...this.cookieOptions(), maxAge: Math.max(0, refreshExpiresAt - Date.now()) });
      return session;
    }
    return { ...session, refreshToken };
  }

  @Post('register')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @ApiOperation({ summary: 'Create a Buyer or Seller account' })
  @ApiCreatedResponse({ type: SessionResponseDto })
  async register(@Body() input: RegisterDto, @Headers('x-auth-client') client: string | undefined, @Res({ passthrough: true }) response: Response) {
    return this.output(await this.auth.register(input), client, response);
  }

  @Post('login')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @ApiOperation({ summary: 'Sign in with email and password' })
  @ApiOkResponse({ type: SessionResponseDto })
  async login(@Body() input: LoginDto, @Headers('x-auth-client') client: string | undefined, @Res({ passthrough: true }) response: Response) {
    return this.output(await this.auth.login(input), client, response);
  }

  @Post('google')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @ApiOperation({ summary: 'Sign in or sign up with a Google ID token' })
  @ApiOkResponse({ type: SessionResponseDto })
  async google(@Body() input: GoogleLoginDto, @Headers('x-auth-client') client: string | undefined, @Res({ passthrough: true }) response: Response) {
    return this.output(await this.auth.google(input), client, response);
  }

  @Post('refresh')
  @HttpCode(200)
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  @ApiOperation({ summary: 'Rotate a refresh token and issue a new access token' })
  @ApiOkResponse({ type: SessionResponseDto })
  async refresh(@Body() input: RefreshDto, @Headers('x-auth-client') client: string | undefined, @Req() request: Request, @Res({ passthrough: true }) response: Response) {
    if (client === 'web' && !request.get('origin')) throw new ForbiddenException('Browser refresh requires an Origin header.');
    const cookies = request.cookies as Record<string, unknown> | undefined;
    const token = client === 'web' ? cookies?.[cookieName] : input.refreshToken;
    try { return this.output(await this.auth.refresh(typeof token === 'string' ? token : undefined), client, response); }
    catch (error) { if (client === 'web' && error instanceof UnauthorizedException) response.clearCookie(cookieName, this.cookieOptions()); throw error; }
  }

  // Seller Studio keeps its own cookie. Its server asks here whether the sign-in behind that cookie has ended since
  // (signed out, password changed or reset, account deleted). Both ids are random, and the answer is only yes or no.
  @Post('session-status')
  @HttpCode(200)
  @Throttle({ default: { limit: 600, ttl: 60000 } })
  @ApiOperation({ summary: 'Whether a sign-in session is still active' })
  @ApiOkResponse({ type: SessionStatusResponseDto })
  async sessionStatus(@Body() input: SessionStatusDto) { return { active: await this.auth.sessionActive(input.userId, input.sessionId) }; }

  @Get('me')
  @ApiBearerAuth()
  @ApiOkResponse({ type: CurrentUserResponseDto })
  @UseGuards(JwtAuthGuard)
  me(@Req() request: AuthenticatedRequest) { return { user: request.user.user }; }

  @Patch('me')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Add or change your own mobile number' })
  @ApiOkResponse({ type: CurrentUserResponseDto })
  @UseGuards(JwtAuthGuard)
  async updateMe(@Req() request: AuthenticatedRequest, @Body() input: UpdatePhoneDto) { return { user: await this.auth.updatePhone(request.user, input.phone, input.phoneProof) }; }

  @Post('switch-role')
  @HttpCode(200)
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Switch this account between its Buyer and Seller workspaces' })
  @ApiOkResponse({ type: CurrentUserResponseDto })
  @UseGuards(JwtAuthGuard)
  async switchRole(@Req() request: AuthenticatedRequest, @Body() input: SwitchRoleDto) { return { user: await this.auth.switchRole(request.user, input.role) }; }

  @Delete('me')
  @HttpCode(200)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Delete your own account' })
  @ApiOkResponse({ type: LogoutResponseDto })
  @UseGuards(JwtAuthGuard)
  async deleteMe(@Req() request: AuthenticatedRequest, @Res({ passthrough: true }) response: Response) {
    await this.auth.deleteAccount(request.user);
    response.clearCookie(cookieName, this.cookieOptions());
    return { ok: true };
  }

  @Post('password')
  @HttpCode(200)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Change your own password. Other signed-in devices are signed out.' })
  @ApiOkResponse({ type: LogoutResponseDto })
  @UseGuards(JwtAuthGuard)
  async changePassword(@Req() request: AuthenticatedRequest, @Body() input: ChangePasswordDto) {
    await this.auth.changePassword(request.user, input);
    return { ok: true };
  }

  @Post('password/reset')
  @HttpCode(200)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @ApiOperation({ summary: 'Forgot password: set a new password after verifying the account\'s mobile number with an SMS OTP. All devices are signed out.' })
  @ApiOkResponse({ type: LogoutResponseDto })
  async resetPassword(@Body() input: ResetPasswordDto) {
    await this.auth.resetPassword(input);
    return { ok: true };
  }

  // Works with an access token (even one that has just expired), the refresh token, or the browser's refresh cookie,
  // so signing out always ends the session. The cookie is cleared whatever happens.
  @Post('logout')
  @HttpCode(200)
  @ApiBearerAuth()
  @ApiOkResponse({ type: LogoutResponseDto })
  async logout(@Body() input: RefreshDto, @Req() request: Request, @Res({ passthrough: true }) response: Response) {
    const cookies = request.cookies as Record<string, unknown> | undefined, cookie = cookies?.[cookieName];
    response.clearCookie(cookieName, this.cookieOptions());
    const ended = await this.auth.logout(/^Bearer (.+)$/i.exec(request.get('authorization') || '')?.[1], input.refreshToken ?? (typeof cookie === 'string' ? cookie : undefined));
    if (!ended) throw new UnauthorizedException('This session has already ended.');
    return { ok: true };
  }
}
