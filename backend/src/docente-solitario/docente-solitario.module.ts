import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { DocenteSolitarioService } from './docente-solitario.service';
import {
  DocenteSolitarioController,
  RegistroDocenteSolitarioController,
} from './docente-solitario.controller';

/**
 * Ruta del docente sin institución (Fase 1).
 *
 * El registro y la confirmación de correo reutilizan `AuthModule`; el alta crea
 * además la institución técnica temporal que necesita el resto del modelo.
 */
@Module({
  imports: [AuthModule],
  controllers: [RegistroDocenteSolitarioController, DocenteSolitarioController],
  providers: [DocenteSolitarioService],
  exports: [DocenteSolitarioService],
})
export class DocenteSolitarioModule {}
