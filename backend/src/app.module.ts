import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { PrismaModule } from './prisma/prisma.module';
import { SeguridadCabecerasMiddleware } from './common/seguridad-cabeceras.middleware';
import { RequestIdMiddleware } from './common/request-id.middleware';
import { MailModule } from './mail/mail.module';
import { AuthModule } from './auth/auth.module';
import { AgentesModule } from './agentes/agentes.module';
import { SecretariasModule } from './secretarias/secretarias.module';
import { InvitacionesAgenteModule } from './invitaciones-agente/invitaciones-agente.module';
import { UsuariosModule } from './usuarios/usuarios.module';
import { MateriasModule } from './materias/materias.module';
import { AsignacionesModule } from './asignaciones/asignaciones.module';
import { InstitucionesModule } from './instituciones/instituciones.module';
import { SolicitudesModule } from './solicitudes/solicitudes.module';
import { ProyectosModule } from './proyectos/proyectos.module';
import { RecordatoriosModule } from './recordatorios/recordatorios.module';
import { CaceModule } from './cace/cace.module';
import { ComunidadModule } from './comunidad/comunidad.module';
import { DirectorioModule } from './directorio/directorio.module';
import { DocenteMateriasModule } from './docente-materias/docente-materias.module';
import { CertificadosModule } from './certificados/certificados.module';
import { EnviosModule } from './envios/envios.module';
import { MetricasModule } from './metricas/metricas.module';
import { MetricasMiddleware } from './metricas/metricas.middleware';
import { DocenteSolitarioModule } from './docente-solitario/docente-solitario.module';
import { InvitacionesClaseModule } from './invitaciones-clase/invitaciones-clase.module';
import { AnunciosModule } from './anuncios/anuncios.module';
import { ConvocatoriasModule } from './convocatorias/convocatorias.module';
import { SolicitudesColaboracionModule } from './solicitudes-colaboracion/solicitudes-colaboracion.module';
import { AsistenteReglasModule } from './asistente-reglas/asistente-reglas.module';

@Module({
  imports: [
    PrismaModule,
    MailModule,
    EnviosModule,
    CaceModule,
    ComunidadModule,
    DirectorioModule,
    DocenteMateriasModule,
    CertificadosModule,
    AuthModule,
    AgentesModule,
    SecretariasModule,
    InvitacionesAgenteModule,
    UsuariosModule,
    MateriasModule,
    AsignacionesModule,
    InstitucionesModule,
    SolicitudesModule,
    ProyectosModule,
    RecordatoriosModule,
    MetricasModule,
    // Ruta del docente sin institución (Fase 1 del docente solitario).
    DocenteSolitarioModule,
    InvitacionesClaseModule,
    // Tablón de anuncios de la CACE (fase 3).
    AnunciosModule,
    // Publicar clase y buscar par (fase 2).
    ConvocatoriasModule,
    // Solicitudes directas de colaboración (fase 5).
    SolicitudesColaboracionModule,
    // Reglas del asistente de formularios.
    AsistenteReglasModule,
  ],
  controllers: [AppController],
  providers: [AppService, MetricasMiddleware],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer
      .apply(
        RequestIdMiddleware,
        SeguridadCabecerasMiddleware,
        MetricasMiddleware,
      )
      .forRoutes('*');
  }
}
