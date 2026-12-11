import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import {
  LimiteIntentos,
  RateLimitGuard,
} from '../common/guards/rate-limit.guard';
import { SolicitudesColaboracionService } from './solicitudes-colaboracion.service';
import {
  AceptarSolicitudDto,
  AsignarSolicitudDto,
  CrearSolicitudDto,
  RechazarSolicitudDto,
} from './dto/solicitud.dto';

/**
 * Solicitudes directas de colaboración (fase 5).
 *
 * La bandeja propia: lo que envié, lo que me llegó y lo que una institución me
 * asignó. Cualquier docente entra, con institución o sin ella; lo que cambia es
 * qué puede responder.
 */
@Controller('solicitudes-colaboracion')
@UseGuards(JwtAuthGuard)
export class SolicitudesColaboracionController {
  constructor(private readonly service: SolicitudesColaboracionService) {}

  /** Bandeja completa con sus contadores. */
  @Get()
  async bandeja(@CurrentUser('sub') usuarioId: number) {
    await this.service.marcarVencidas(usuarioId);
    return this.service.bandeja(usuarioId);
  }

  @Post()
  @UseGuards(RateLimitGuard)
  // Un docente puede mandar pocas solicitudes al día; el tope real lo pone el
  // servicio (3 pendientes). Esto solo frena el abuso automático.
  @LimiteIntentos(30, 60_000)
  crear(@CurrentUser('sub') usuarioId: number, @Body() dto: CrearSolicitudDto) {
    return this.service.crear(usuarioId, dto);
  }

  @Get(':id')
  detalle(
    @CurrentUser('sub') usuarioId: number,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.service.detalle(usuarioId, id);
  }

  @Post(':id/retirar')
  retirar(
    @CurrentUser('sub') usuarioId: number,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.service.retirar(usuarioId, id);
  }

  /** El docente destino acepta (solicitud dirigida a él). */
  @Post(':id/aceptar')
  aceptar(
    @CurrentUser('sub') usuarioId: number,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: AceptarSolicitudDto,
  ) {
    return this.service.aceptar(usuarioId, id, dto?.docenteInstitucionId);
  }

  /** El docente asignado confirma (flujo por institución). */
  @Post(':id/confirmar')
  confirmar(
    @CurrentUser('sub') usuarioId: number,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: AceptarSolicitudDto,
  ) {
    return this.service.confirmar(usuarioId, id, dto?.docenteInstitucionId);
  }

  @Post(':id/rechazar')
  rechazar(
    @CurrentUser('sub') usuarioId: number,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: RechazarSolicitudDto,
  ) {
    return this.service.rechazar(usuarioId, id, dto.motivo ?? '');
  }
}

/**
 * Bandeja de una institución (agente o secretaría, y también sus docentes).
 *
 * Cuelga de `/instituciones/:id/solicitudes`, que es la ruta que pide la guía;
 * el servicio comprueba en cada llamada que quien mira pertenece a esa
 * institución.
 */
@Controller('instituciones/:institucionId/solicitudes')
@UseGuards(JwtAuthGuard)
export class SolicitudesInstitucionController {
  constructor(private readonly service: SolicitudesColaboracionService) {}

  @Get()
  bandeja(
    @CurrentUser('sub') usuarioId: number,
    @Param('institucionId', ParseIntPipe) institucionId: number,
  ) {
    return this.service.bandejaDeLaInstitucion(usuarioId, institucionId);
  }

  /**
   * **Avisos de solo lectura** (fase 6.4): las solicitudes dirigidas a sus
   * docentes. La institución queda informada, pero no puede aprobarlas,
   * rechazarlas ni asignarlas: por eso no hay rutas de decisión para ellas.
   */
  @Get('directas')
  solicitudesDirectas(
    @CurrentUser('sub') usuarioId: number,
    @Param('institucionId', ParseIntPipe) institucionId: number,
  ) {
    return this.service.solicitudesDirectasDe(usuarioId, institucionId);
  }

  /** La institución la abre: pasa a «en revisión». */
  @Post(':solicitudId/revisar')
  revisar(
    @CurrentUser('sub') usuarioId: number,
    @Param('institucionId', ParseIntPipe) institucionId: number,
    @Param('solicitudId', ParseIntPipe) solicitudId: number,
  ) {
    return this.service.abrirEnRevision(usuarioId, solicitudId, institucionId);
  }

  /** La institución la asigna a uno de sus docentes. */
  @Post(':solicitudId/asignar')
  asignar(
    @CurrentUser('sub') usuarioId: number,
    @Param('institucionId', ParseIntPipe) institucionId: number,
    @Param('solicitudId', ParseIntPipe) solicitudId: number,
    @Body() dto: AsignarSolicitudDto,
  ) {
    return this.service.asignar(
      usuarioId,
      solicitudId,
      dto.docenteUsuarioId,
      institucionId,
    );
  }
}
