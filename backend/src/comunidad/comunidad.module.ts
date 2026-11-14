import { Module } from '@nestjs/common';
import { ComunidadService } from './comunidad.service';

/**
 * La red de docentes independientes (fase 6). Se importa donde hace falta:
 * registro, panel, materias y solicitudes dirigidas.
 */
@Module({
  providers: [ComunidadService],
  exports: [ComunidadService],
})
export class ComunidadModule {}
