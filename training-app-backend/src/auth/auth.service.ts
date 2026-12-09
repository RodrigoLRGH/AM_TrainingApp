import {
  Injectable,
  ConflictException,
  UnauthorizedException,
  NotFoundException,
  Logger,
  OnModuleInit,
  OnModuleDestroy,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { createHash, randomBytes } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { RegisterInstructorDto } from './dto/register-instructor.dto';
import { LoginInstructorDto } from './dto/login-instructor.dto';
import { LoginClientDto } from './dto/login-client.dto';

type Role = 'INSTRUCTOR' | 'CLIENTE';
type JwtExpiresIn = `${number}${'s' | 'm' | 'h' | 'd'}`;

export interface SessionUser {
  id: string;
  role: Role;
  name: string;
}

export interface AuthResponse {
  accessToken: string;
  user: SessionUser;
}

/** Respuesta para la web: el cuerpo va al JSON y refreshToken a la cookie. */
export interface WebSession {
  body: AuthResponse;
  refreshToken: string;
}

const DEACTIVATED_MESSAGE = 'Tu cuenta está desactivada. Contacta a tu instructor.';
const INVALID_SESSION_MESSAGE = 'Tu sesión ya no es válida. Inicia sesión de nuevo.';
// Dos pestañas que refrescan casi a la vez no deben revocar todas las sesiones (SDD 7.4).
const REUSE_GRACE_MS = 10_000;
// Los tokens vencidos hace más de 30 días se borran una vez al día (SDD 7.5).
const CLEANUP_INTERVAL_MS = 24 * 60 * 60 * 1000;
const CLEANUP_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;

@Injectable()
export class AuthService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(AuthService.name);
  private cleanupTimer?: NodeJS.Timeout;

  constructor(
    private prisma: PrismaService,
    private jwt: JwtService,
    private config: ConfigService,
  ) { }

  onModuleInit() {
    void this.cleanupExpired();
    this.cleanupTimer = setInterval(() => void this.cleanupExpired(), CLEANUP_INTERVAL_MS);
    this.cleanupTimer.unref();
  }

  onModuleDestroy() {
    if (this.cleanupTimer) clearInterval(this.cleanupTimer);
  }

  get refreshTtlDays(): number {
    const days = Number(this.config.get<string>('REFRESH_TTL_DAYS', '7'));
    return Number.isFinite(days) && days > 0 ? days : 7;
  }

  // ---- Identidad -----------------------------------------------------------

  async registerInstructor(dto: RegisterInstructorDto): Promise<SessionUser> {
    const existing = await this.prisma.user.findUnique({ where: { email: dto.email } });
    if (existing) {
      throw new ConflictException('Ya existe una cuenta con ese correo electrónico.');
    }

    const hashedPassword = await bcrypt.hash(dto.password, 10);

    const instructor = await this.prisma.user.create({
      data: {
        role: 'INSTRUCTOR',
        name: dto.name,
        email: dto.email,
        password: hashedPassword,
      },
    });

    return { id: instructor.id, role: 'INSTRUCTOR', name: instructor.name };
  }

  async loginInstructor(dto: LoginInstructorDto): Promise<SessionUser> {
    const instructor = await this.prisma.user.findUnique({
      where: { email: dto.email, role: 'INSTRUCTOR' },
    });

    if (!instructor || !instructor.password) {
      throw new UnauthorizedException('Correo o contraseña incorrectos.');
    }

    const passwordMatches = await bcrypt.compare(dto.password, instructor.password);
    if (!passwordMatches) {
      throw new UnauthorizedException('Correo o contraseña incorrectos.');
    }

    return { id: instructor.id, role: 'INSTRUCTOR', name: instructor.name };
  }

  async loginClient(dto: LoginClientDto): Promise<SessionUser> {
    const client = await this.prisma.user.findUnique({
      where: { clientCode: dto.clientCode, role: 'CLIENTE' },
    });

    if (!client) {
      throw new NotFoundException('Código de cliente no encontrado.');
    }

    if (!client.active) {
      throw new UnauthorizedException(DEACTIVATED_MESSAGE);
    }

    return { id: client.id, role: 'CLIENTE', name: client.name };
  }

  // ---- Sesiones ------------------------------------------------------------

  /** App móvil: un solo JWT con JWT_EXPIRES_IN (7 días), sin cookie. Igual que antes. */
  mobileSession(user: SessionUser): AuthResponse {
    return { accessToken: this.jwt.sign({ sub: user.id, role: user.role }), user };
  }

  /** Web: JWT corto (JWT_ACCESS_EXPIRES_IN) y token de refresco para la cookie. */
  async webSession(user: SessionUser): Promise<WebSession> {
    const refreshToken = await this.issueRefresh(user.id);
    return { body: this.webAccess(user), refreshToken };
  }

  async issueRefresh(userId: string): Promise<string> {
    const { token, data } = this.newRefreshRecord(userId);
    await this.prisma.refreshToken.create({ data });
    return token;
  }

  /**
   * Comprueba el token de la cookie, lo revoca y entrega uno nuevo (rotación de un solo uso).
   * Un token ya revocado fuera del periodo de gracia revoca todas las sesiones del usuario.
   */
  async rotate(rawToken: string | undefined): Promise<WebSession> {
    if (!rawToken) throw new UnauthorizedException(INVALID_SESSION_MESSAGE);

    const record = await this.prisma.refreshToken.findUnique({
      where: { tokenHash: hashToken(rawToken) },
      include: { user: { select: { id: true, role: true, name: true, active: true } } },
    });
    if (!record) throw new UnauthorizedException(INVALID_SESSION_MESSAGE);

    const { user } = record;
    // Antes que la revocación: al desactivar a un cliente se revocan sus tokens,
    // y debe ver este mensaje, no el de sesión inválida.
    if (user.role === 'CLIENTE' && !user.active) {
      throw new UnauthorizedException(DEACTIVATED_MESSAGE);
    }

    const now = new Date();
    if (record.revokedAt) {
      await this.handleReuse(record.userId, record.revokedAt, now);
    }
    if (record.expiresAt <= now) {
      throw new UnauthorizedException(INVALID_SESSION_MESSAGE);
    }

    const { token, data } = this.newRefreshRecord(user.id);
    const rotated = await this.prisma.$transaction(async (tx) => {
      // Solo una petición puede revocar este token; la otra cae en el periodo de gracia.
      const { count } = await tx.refreshToken.updateMany({
        where: { id: record.id, revokedAt: null },
        data: { revokedAt: now },
      });
      if (count === 0) return false;
      const created = await tx.refreshToken.create({ data });
      await tx.refreshToken.update({
        where: { id: record.id },
        data: { replacedBy: created.id },
      });
      return true;
    });
    if (!rotated) throw new UnauthorizedException(INVALID_SESSION_MESSAGE);

    const sessionUser: SessionUser = { id: user.id, role: user.role, name: user.name };
    return { body: this.webAccess(sessionUser), refreshToken: token };
  }

  /** Cierre de sesión: revoca el token de la cookie si existe. Nunca falla. */
  async revoke(rawToken: string | undefined): Promise<void> {
    if (!rawToken) return;
    await this.prisma.refreshToken.updateMany({
      where: { tokenHash: hashToken(rawToken), revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  async revokeAll(userId: string): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  async cleanupExpired(): Promise<void> {
    try {
      const { count } = await this.prisma.refreshToken.deleteMany({
        where: { expiresAt: { lt: new Date(Date.now() - CLEANUP_RETENTION_MS) } },
      });
      if (count > 0) this.logger.log(`Tokens de refresco vencidos borrados: ${count}`);
    } catch (error) {
      this.logger.warn(`No se pudo limpiar los tokens de refresco: ${String(error)}`);
    }
  }

  // ---- Privados ------------------------------------------------------------

  private async handleReuse(userId: string, revokedAt: Date, now: Date): Promise<never> {
    if (now.getTime() - revokedAt.getTime() > REUSE_GRACE_MS) {
      this.logger.warn(`Reuso de token de refresco detectado para el usuario ${userId}`);
      await this.revokeAll(userId);
    }
    throw new UnauthorizedException(INVALID_SESSION_MESSAGE);
  }

  private webAccess(user: SessionUser): AuthResponse {
    const expiresIn = this.config.get<string>('JWT_ACCESS_EXPIRES_IN', '15m') as JwtExpiresIn;
    return {
      accessToken: this.jwt.sign({ sub: user.id, role: user.role }, { expiresIn }),
      user,
    };
  }

  private newRefreshRecord(userId: string) {
    const token = randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + this.refreshTtlDays * 24 * 60 * 60 * 1000);
    return { token, data: { tokenHash: hashToken(token), userId, expiresAt } };
  }
}

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}
