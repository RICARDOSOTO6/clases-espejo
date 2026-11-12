import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CapacidadesGuard, Requiere } from '../auth/capacidades.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { ConvocatoriasService } from './convocatorias.service';
import { MotivoDto } from './dto/convocatoria.dto';

/**
 * Moderación de «Buscar par» (fase 2) para la CACE.
 *
 * La CACE **no** publica ni acepta por los docentes: revisa, oculta por abuso y
 * cierra con motivo. Las dos acciones dejan quién lo hizo y por qué, para que la
 * auditoría exista de verdad.
 *
 * Exige la capacidad `moderarConvocatorias` (la tienen presidencia y secretaría
 * de la CACE), no el nombre del rol.
 */
@Controller('cace/convocatorias')
@UseGuards(JwtAuthGuard, CapacidadesGuard)
@Requiere('moderarConvocatorias')
export class ConvocatoriasCaceController {
  constructor(private readonly service: ConvocatoriasService) {}

  @Get()
  listar(@Query() consulta: Record<string, unknown>) {
    return this.service.listarParaLaCace(consulta);
  }

  @Post(':id/ocultar')
  ocultar(
    @CurrentUser('sub') usuarioId: number,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: MotivoDto,
  ) {
    return this.service.ocultar(usuarioId, id, dto.motivo ?? '');
  }

  @Post(':id/cerrar')
  cerrar(
    @CurrentUser('sub') usuarioId: number,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: MotivoDto,
  ) {
    return this.service.cerrarDesdeLaCace(usuarioId, id, dto.motivo ?? '');
  }
}
