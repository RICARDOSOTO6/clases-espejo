import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { ComunidadModule } from '../comunidad/comunidad.module';
import { DocenteSolitarioService } from './docente-solitario.service';
import { ClaseFormalService } from './clase-formal.service';
import {
  DocenteSolitarioController,
  RegistroDocenteSolitarioController,
} from './docente-solitario.controller';

/**
 * Ruta del docente sin institución (Fase 1) y la creación de la clase formal
 * que comparten las dos vías de emparejamiento.
 *
 * El registro y la confirmación de correo reutilizan `AuthModule`; el alta crea
 * además la institución técnica temporal que necesita el resto del modelo.
 * `ClaseFormalService` se exporta porque lo usa también «Buscar par» (fase 2).
 */
@Module({
  imports: [AuthModule, ComunidadModule],
  controllers: [RegistroDocenteSolitarioController, DocenteSolitarioController],
  providers: [DocenteSolitarioService, ClaseFormalService],
  exports: [DocenteSolitarioService, ClaseFormalService],
})
export class DocenteSolitarioModule {}
