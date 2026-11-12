import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import {
  LimiteIntentos,
  RateLimitGuard,
} from '../common/guards/rate-limit.guard';
import { ConvocatoriasService } from './convocatorias.service';
import {
  ActualizarConvocatoriaDto,
  CrearConvocatoriaDto,
  MotivoDto,
  PostularDto,
  PublicarDto,
} from './dto/convocatoria.dto';

/**
 * «Buscar par» (fase 2): tablero, publicaciones y postulaciones.
 *
 * La ruta es de **docentes** (institucionales o sin institución), y el servicio
 * comprueba en cada llamada que la cuenta esté activa y con el correo
 * confirmado. No hay datos de contacto en ninguna respuesta.
 */
@Controller('convocatorias')
@UseGuards(JwtAuthGuard)
export class ConvocatoriasController {
  constructor(private readonly service: ConvocatoriasService) {}

  // --- Tablero e historial ---

  /** Tablero con filtros. `mias` va antes de `:id` para no capturarlo. */
  @Get()
  tablero(
    @CurrentUser('sub') usuarioId: number,
    @Query() consulta: Record<string, unknown>,
  ) {
    return this.service.tablero(usuarioId, consulta);
  }

  @Get('mias')
  mias(@CurrentUser('sub') usuarioId: number) {
    return this.service.mias(usuarioId);
  }

  // --- Publicaciones ---

  @Post()
  crear(
    @CurrentUser('sub') usuarioId: number,
    @Body() dto: CrearConvocatoriaDto,
  ) {
    return this.service.crear(usuarioId, dto);
  }

  @Get(':id')
  detalle(
    @CurrentUser('sub') usuarioId: number,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.service.obtener(usuarioId, id);
  }

  @Patch(':id')
  actualizar(
    @CurrentUser('sub') usuarioId: number,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ActualizarConvocatoriaDto,
  ) {
    return this.service.actualizar(usuarioId, id, dto);
  }

  @Post(':id/publicar')
  publicar(
    @CurrentUser('sub') usuarioId: number,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: PublicarDto,
  ) {
    return this.service.publicar(usuarioId, id, dto.vigenciaDias);
  }

  @Post(':id/cerrar')
  cerrar(
    @CurrentUser('sub') usuarioId: number,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: MotivoDto,
  ) {
    return this.service.cerrar(usuarioId, id, dto.motivo ?? '');
  }

  @Delete(':id')
  cancelar(
    @CurrentUser('sub') usuarioId: number,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.service.cancelar(usuarioId, id);
  }

  // --- Postulaciones ---

  @Post(':id/postulaciones')
  @UseGuards(RateLimitGuard)
  @LimiteIntentos(20, 60_000)
  postular(
    @CurrentUser('sub') usuarioId: number,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: PostularDto,
    @Req() peticion: Request,
  ) {
    return this.service.postular(usuarioId, id, dto, peticion);
  }

  @Get(':id/postulaciones')
  postulaciones(
    @CurrentUser('sub') usuarioId: number,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.service.postulaciones(usuarioId, id);
  }

  @Post(':id/postulaciones/:pid/aceptar')
  aceptar(
    @CurrentUser('sub') usuarioId: number,
    @Param('id', ParseIntPipe) id: number,
    @Param('pid', ParseIntPipe) pid: number,
    @Req() peticion: Request,
  ) {
    return this.service.aceptar(usuarioId, id, pid, peticion);
  }

  @Post(':id/postulaciones/:pid/rechazar')
  rechazar(
    @CurrentUser('sub') usuarioId: number,
    @Param('id', ParseIntPipe) id: number,
    @Param('pid', ParseIntPipe) pid: number,
    @Body() dto: MotivoDto,
    @Req() peticion: Request,
  ) {
    return this.service.rechazar(
      usuarioId,
      id,
      pid,
      dto.motivo ?? '',
      peticion,
    );
  }

  @Delete(':id/postulaciones/:pid')
  retirar(
    @CurrentUser('sub') usuarioId: number,
    @Param('id', ParseIntPipe) id: number,
    @Param('pid', ParseIntPipe) pid: number,
  ) {
    return this.service.retirar(usuarioId, id, pid);
  }
}
