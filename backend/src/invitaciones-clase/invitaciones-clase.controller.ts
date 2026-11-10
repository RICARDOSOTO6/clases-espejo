import { Controller, Get, Param, Post, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import {
  LimiteIntentos,
  RateLimitGuard,
} from '../common/guards/rate-limit.guard';
import { InvitacionesClaseService } from './invitaciones-clase.service';

/**
 * Invitaciones privadas de clase espejo (`/unirse/<token>` en el frontend).
 *
 * Las tres rutas exigen sesión: el enlace se puede abrir sin cuenta, pero para
 * **ver el resumen y aceptar** hay que entrar (o registrarse, conservando el
 * token). El token no da acceso a la clase hasta que se acepta.
 *
 * Van con límite de intentos por IP, más holgado que el del login: un enlace se
 * abre varias veces y en una institución muchas personas comparten dirección.
 */
@Controller('invitaciones-clase')
@UseGuards(JwtAuthGuard, RateLimitGuard)
@LimiteIntentos(30, 60_000)
export class InvitacionesClaseController {
  constructor(private readonly service: InvitacionesClaseService) {}

  @Get(':token')
  resumen(
    @CurrentUser('sub') usuarioId: number,
    @Param('token') token: string,
  ) {
    return this.service.resumen(usuarioId, token);
  }

  @Post(':token/aceptar')
  aceptar(
    @CurrentUser('sub') usuarioId: number,
    @Param('token') token: string,
    @Req() peticion: Request,
  ) {
    return this.service.aceptar(usuarioId, token, peticion);
  }

  @Post(':token/rechazar')
  rechazar(
    @CurrentUser('sub') usuarioId: number,
    @Param('token') token: string,
  ) {
    return this.service.rechazar(usuarioId, token);
  }
}
