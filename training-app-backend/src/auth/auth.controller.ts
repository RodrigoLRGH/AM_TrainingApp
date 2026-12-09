import {
  Body,
  Controller,
  ForbiddenException,
  Headers,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { CookieOptions, Request, Response } from 'express';
import { AuthService, type AuthResponse, type SessionUser } from './auth.service';
import { RegisterInstructorDto } from './dto/register-instructor.dto';
import { LoginInstructorDto } from './dto/login-instructor.dto';
import { LoginClientDto } from './dto/login-client.dto';

const REFRESH_COOKIE = 'refresh_token';

/**
 * La web se identifica con `X-Client: web` (SDD 7.4): recibe un JWT corto y la cookie
 * de refresco. Sin el encabezado, la respuesta es la de siempre para la app móvil.
 */
@Controller('auth')
export class AuthController {
  constructor(
    private authService: AuthService,
    private config: ConfigService,
  ) { }

  @Post('instructor/register')
  async registerInstructor(
    @Body() dto: RegisterInstructorDto,
    @Headers('x-client') client: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.startSession(await this.authService.registerInstructor(dto), client, res);
  }

  @Post('instructor/login')
  @HttpCode(HttpStatus.OK)
  async loginInstructor(
    @Body() dto: LoginInstructorDto,
    @Headers('x-client') client: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.startSession(await this.authService.loginInstructor(dto), client, res);
  }

  @Post('client/login')
  @HttpCode(HttpStatus.OK)
  async loginClient(
    @Body() dto: LoginClientDto,
    @Headers('x-client') client: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.startSession(await this.authService.loginClient(dto), client, res);
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  async refresh(
    @Headers('x-client') client: string | undefined,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthResponse> {
    this.requireWeb(client);
    try {
      const session = await this.authService.rotate(this.readCookie(req));
      res.cookie(REFRESH_COOKIE, session.refreshToken, this.cookieOptions());
      return session.body;
    } catch (error) {
      // Una cookie inválida no sirve de nada en el navegador: se borra.
      res.clearCookie(REFRESH_COOKIE, this.cookieOptions(false));
      throw error;
    }
  }

  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  async logout(
    @Headers('x-client') client: string | undefined,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    this.requireWeb(client);
    await this.authService.revoke(this.readCookie(req));
    res.clearCookie(REFRESH_COOKIE, this.cookieOptions(false));
  }

  private async startSession(
    user: SessionUser,
    client: string | undefined,
    res: Response,
  ): Promise<AuthResponse> {
    if (!isWeb(client)) return this.authService.mobileSession(user);
    const session = await this.authService.webSession(user);
    res.cookie(REFRESH_COOKIE, session.refreshToken, this.cookieOptions());
    return session.body;
  }

  /** Protección CSRF: un formulario de otro sitio no puede enviar este encabezado. */
  private requireWeb(client: string | undefined) {
    if (!isWeb(client)) {
      throw new ForbiddenException('Esta ruta solo está disponible para la web.');
    }
  }

  private readCookie(req: Request): string | undefined {
    const cookies: Record<string, unknown> | undefined = req.cookies;
    const value = cookies?.[REFRESH_COOKIE];
    return typeof value === 'string' && value.length > 0 ? value : undefined;
  }

  private cookieOptions(withMaxAge = true): CookieOptions {
    return {
      httpOnly: true,
      secure: this.config.get<string>('COOKIE_SECURE', 'false') === 'true',
      sameSite: 'lax',
      path: this.config.get<string>('COOKIE_PATH', '/api/auth'),
      ...(withMaxAge && { maxAge: this.authService.refreshTtlDays * 24 * 60 * 60 * 1000 }),
    };
  }
}

function isWeb(client: string | undefined): boolean {
  return client?.trim().toLowerCase() === 'web';
}
