import { Module } from '@nestjs/common';
import { ComunidadModule } from '../comunidad/comunidad.module';
import { DocenteMateriasService } from './docente-materias.service';
import { DocenteMateriasController } from './docente-materias.controller';

/** Materias de autoservicio de un miembro de la Comunidad (fase 6.5). */
@Module({
  imports: [ComunidadModule],
  controllers: [DocenteMateriasController],
  providers: [DocenteMateriasService],
  exports: [DocenteMateriasService],
})
export class DocenteMateriasModule {}
