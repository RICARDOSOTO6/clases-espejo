import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { DocenteSolitarioModule } from '../docente-solitario/docente-solitario.module';
import { ConvocatoriasService } from './convocatorias.service';
import { ConvocatoriasController } from './convocatorias.controller';
import { ConvocatoriasCaceController } from './convocatorias-cace.controller';

/**
 * «Buscar par» (fase 2): publicar una clase y encontrar pareja sin la CACE.
 *
 * Reutiliza `DocenteSolitarioModule` para saber quién es docente (y con qué
 * institución) y `ClaseFormalService` para crear la clase cuando se acepta una
 * postulación: la clase pública y la de la URL privada son la misma.
 */
@Module({
  imports: [AuthModule, DocenteSolitarioModule],
  controllers: [ConvocatoriasController, ConvocatoriasCaceController],
  providers: [ConvocatoriasService],
  exports: [ConvocatoriasService],
})
export class ConvocatoriasModule {}
