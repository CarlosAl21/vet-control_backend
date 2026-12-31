import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Post,
  Request,
  Res,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { Request as ExpressRequest, Response } from 'express';
import { ConfigService } from '@nestjs/config';
import { ThrottlerGuard } from '@nestjs/throttler';
import { AuthService } from './auth.service';
import { JwtAuthGuard } from './jwt-auth.guard';
import { UsuariosService } from 'src/usuarios/usuarios.service';
import { RegisterDto } from './dto/register.dto';
import { ApiTags, ApiOperation, ApiBody } from '@nestjs/swagger';
import { MailService } from 'src/mail/mail.service';
import { v4 as uuidv4 } from 'uuid';
import { durationToMs, getJwtExpiresIn } from './jwt.config';

/** Request once JwtStrategy.validate has attached the authenticated user. */
type AuthenticatedRequest = ExpressRequest & {
  user: { userId: string; username: string; rol: string; empresaId: number | null };
};

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  private readonly cookieMaxAgeMs: number;

  constructor(
    private readonly authService: AuthService,
    private readonly usuarioService: UsuariosService,
    private readonly mailService: MailService,
    configService: ConfigService,
  ) {
    // Cookie lifetime matches the JWT expiry (single JWT_EXPIRES_IN source)
    this.cookieMaxAgeMs = durationToMs(getJwtExpiresIn(configService));
  }

  @Post('register')
  @ApiOperation({ summary: 'Registrar un nuevo usuario — el rol siempre se asigna como "usuario"' })
  async register(@Body() body: RegisterDto) {
    return this.usuarioService.create(body);
  }

  @Post('login')
  @UseGuards(ThrottlerGuard)
  @ApiOperation({ summary: 'Iniciar sesión' })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        email: { type: 'string', example: 'usuario@mail.com' },
        password: { type: 'string', example: '123456' },
      },
      required: ['email', 'password'],
    },
  })
  async login(
    @Body() body: { email: string; password: string },
    @Res({ passthrough: true }) res: Response,
  ) {
    const user = await this.usuarioService.validateUser(
      body.email,
      body.password,
    );
    if (!user) {
      throw new UnauthorizedException('Usuario o contraseña incorrectos');
    }
    const loginResult = await this.authService.login(user);
    res.cookie('access_token', loginResult.access_token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge: this.cookieMaxAgeMs,
    });
    return { user: loginResult.user };
  }

  @Post('Logout')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Cerrar sesión' })
  async logout(
    @Request() req: AuthenticatedRequest,
    @Res({ passthrough: true }) res: Response,
  ) {
    await this.authService.logout(req.user.userId);
    res.clearCookie('access_token');
    return { message: 'Sesión cerrada correctamente' };
  }

  @Get('Profile')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Obtener perfil del usuario autenticado' })
  getProfile(@Request() req: AuthenticatedRequest) {
    return req.user;
  }

  @Post('forgot-password')
  @UseGuards(ThrottlerGuard)
  @ApiOperation({ summary: 'Solicitar restablecimiento de contraseña' })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        email: { type: 'string', example: 'usuario@mail.com' },
      },
      required: ['email'],
    },
  })
  async forgotPassword(@Body('email') email: string) {
    const token = uuidv4();
    const saved = await this.usuarioService.saveResetToken(email, token);
    if (saved) {
      await this.mailService.sendPasswordReset(email, { token });
    }
    // Siempre responde igual para no revelar si el email existe
    return { message: 'Si el usuario existe, se envió un correo de reseteo.' };
  }

  @Post('reset-password')
  @ApiOperation({ summary: 'Restablecer contraseña con token' })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        token: { type: 'string', example: 'uuid-token-de-reseteo' },
        newPassword: { type: 'string', example: 'NuevaContraseña123' },
      },
      required: ['token', 'newPassword'],
    },
  })
  async resetPassword(@Body() body: { token: string; newPassword: string }) {
    const result = await this.usuarioService.resetPasswordWithToken(
      body.token,
      body.newPassword,
    );
    if (!result) throw new BadRequestException('Token inválido o expirado');
    return { message: 'Contraseña actualizada correctamente.' };
  }
}
