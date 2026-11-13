import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { DocenteSolitarioModule } from '../docente-solitario/docente-solitario.module';
import { SolicitudesColaboracionService } from './solicitudes-colaboracion.service';
import {
  SolicitudesColaboracionController,
  SolicitudesInstitucionController,
} from './solicitudes-colaboracion.controller';

/**
 * Solicitudes directas de colaboración (fase 5).
 *
 * Reutiliza `DocenteSolitarioModule` para saber quién es docente y
 * `ClaseFormalService` para crear la clase: la misma que las otras dos vías.
 */
@Module({
  imports: [AuthModule, DocenteSolitarioModule],
  controllers: [
    SolicitudesColaboracionController,
    SolicitudesInstitucionController,
  ],
  providers: [SolicitudesColaboracionService],
  exports: [SolicitudesColaboracionService],
})
export class SolicitudesColaboracionModule {}
