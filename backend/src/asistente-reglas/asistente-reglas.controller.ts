import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CapacidadesGuard, Requiere } from '../auth/capacidades.guard';
import { AsistenteReglasService } from './asistente-reglas.service';
import { EvaluarReglasDto } from './dto/evaluar-reglas.dto';
import { EntrevistaReglasDto } from './dto/entrevista-reglas.dto';
import { ActualizarReglaDto } from './dto/actualizar-regla.dto';

/**
 * El estudiante formula una evaluación por ámbito y el backend devuelve las
 * reglas aplicables. La administración de reglas exige una capacidad de la CACE.
 */
@Controller('asistente-reglas')
@UseGuards(JwtAuthGuard, CapacidadesGuard)
export class AsistenteReglasController {
  constructor(private readonly service: AsistenteReglasService) {}

  @Post('evaluar')
  evaluar(@Body() dto: EvaluarReglasDto) {
    return this.service.evaluar(dto.ambito, dto.contexto);
  }

  @Post('entrevista')
  entrevista(@Body() dto: EntrevistaReglasDto) {
    return this.service.entrevista(dto.contexto);
  }

  @Get()
  @Requiere('gestionarAsistenteReglas')
  listar() {
    return this.service.listar();
  }

  @Patch(':codigo')
  @Requiere('gestionarAsistenteReglas')
  actualizar(@Param('codigo') codigo: string, @Body() dto: ActualizarReglaDto) {
    return this.service.actualizar(codigo, dto);
  }
}
