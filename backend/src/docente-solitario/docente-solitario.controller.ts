import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { RateLimitGuard } from '../common/guards/rate-limit.guard';
import { DocenteSolitarioService } from './docente-solitario.service';
import { RegistroDocenteSolitarioDto } from './dto/registro-docente-solitario.dto';
import { ActualizarPerfilSolitarioDto } from './dto/perfil-solitario.dto';
import {
  ActualizarClaseSolitariaDto,
  CrearClaseSolitariaDto,
} from './dto/clase-solitaria.dto';

/**
 * Alta pública del docente sin institución.
 *
 * Vive en `/auth` porque es un registro más —con su confirmación de correo y su
 * política de contraseñas—, pero la lógica está en su propio servicio: la ruta
 * institucional no se toca.
 */
@Controller('auth')
export class RegistroDocenteSolitarioController {
  constructor(private readonly service: DocenteSolitarioService) {}

  @Post('registro-docente-solitario')
  @UseGuards(RateLimitGuard)
  registrar(
    @Body() dto: RegistroDocenteSolitarioDto,
    @Req() peticion: Request,
  ) {
    return this.service.registrar(dto, peticion);
  }
}

/**
 * Ruta del docente sin institución: perfil y clases propias.
 *
 * Todas las rutas exigen sesión y comprueban en el servicio que la cuenta sea
 * de un docente con institución **técnica temporal**. Un docente institucional
 * o un agente entran por otro camino y aquí reciben 403.
 */
@Controller('docente-solitario')
@UseGuards(JwtAuthGuard)
export class DocenteSolitarioController {
  constructor(private readonly service: DocenteSolitarioService) {}

  @Get('perfil')
  perfil(@CurrentUser('sub') usuarioId: number) {
    return this.service.perfil(usuarioId);
  }

  @Patch('perfil')
  actualizarPerfil(
    @CurrentUser('sub') usuarioId: number,
    @Body() dto: ActualizarPerfilSolitarioDto,
  ) {
    return this.service.actualizarPerfil(usuarioId, dto);
  }

  @Get('clases')
  clases(@CurrentUser('sub') usuarioId: number) {
    return this.service.clases(usuarioId);
  }

  @Post('clases')
  crear(
    @CurrentUser('sub') usuarioId: number,
    @Body() dto: CrearClaseSolitariaDto,
  ) {
    return this.service.crearClase(usuarioId, dto);
  }

  @Get('clases/:id')
  obtener(
    @CurrentUser('sub') usuarioId: number,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.service.obtenerClase(usuarioId, id);
  }

  @Patch('clases/:id')
  actualizar(
    @CurrentUser('sub') usuarioId: number,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ActualizarClaseSolitariaDto,
  ) {
    return this.service.actualizarClase(usuarioId, id, dto);
  }

  @Post('clases/:id/publicar')
  publicar(
    @CurrentUser('sub') usuarioId: number,
    @Param('id', ParseIntPipe) id: number,
    @Req() peticion: Request,
  ) {
    return this.service.publicar(usuarioId, id, peticion);
  }

  @Post('clases/:id/revocar')
  revocar(
    @CurrentUser('sub') usuarioId: number,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.service.revocar(usuarioId, id);
  }

  @Delete('clases/:id')
  cancelar(
    @CurrentUser('sub') usuarioId: number,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.service.cancelar(usuarioId, id);
  }
}
