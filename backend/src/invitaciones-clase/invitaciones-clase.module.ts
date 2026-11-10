import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { DocenteSolitarioModule } from '../docente-solitario/docente-solitario.module';
import { InvitacionesClaseService } from './invitaciones-clase.service';
import { InvitacionesClaseController } from './invitaciones-clase.controller';

/**
 * Invitaciones por URL de la ruta del docente sin institución.
 *
 * Al aceptar se crea la clase espejo formal reutilizando el flujo actual
 * (solicitud aprobada + proyecto + docentes + participantes + sesiones), pero
 * sin pasar por las aprobaciones de agente.
 */
@Module({
  imports: [AuthModule, DocenteSolitarioModule],
  controllers: [InvitacionesClaseController],
  providers: [InvitacionesClaseService],
})
export class InvitacionesClaseModule {}
