import {
  BadRequestException,
  ConflictException,
  GoneException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import type { Request } from 'express';
import { PrismaService } from '../prisma/prisma.service';
import { MailService } from '../mail/mail.service';
import { DocenteSolitarioService } from '../docente-solitario/docente-solitario.service';
import { resolverUrlPublica } from '../common/url-publica';
import { hashTokenRecuperacion } from '../common/token-recuperacion';
import {
  ESTADO_PROYECTO_INICIAL,
  ESTADO_SESION_INICIAL,
  ESTADO_SOLICITUD_APROBADA,
} from '../common/estados';
import {
  ESTADO_INVITACION_ACTIVA,
  ESTADO_INVITACION_BORRADOR,
  ESTADO_INVITACION_CANCELADA,
  ESTADO_INVITACION_REVOCADA,
  ESTADO_INVITACION_USADA,
  ESTADO_INVITACION_VENCIDA,
  ETIQUETA_DOCENTE_INDEPENDIENTE,
  estaVencida,
  sesionesGuardadas,
} from '../common/docente-solitario';

/** Plataforma del proyecto recién creado (se completa dentro de la clase). */
const PLATAFORMA_POR_DEFINIR = 'Por definir';
const ROL_ORIGEN = 'ORIGEN';
const ROL_DESTINO = 'DESTINO';

/**
 * Invitaciones privadas de una clase espejo de la ruta del docente sin
 * institución.
 *
 * El enlace de la invitación es la única llave: no hay directorio de pares ni
 * búsqueda pública. El token viaja en claro solo en la URL y en la base queda su
 * hash, así que una copia de la base no permite entrar a ninguna clase.
 */
@Injectable()
export class InvitacionesClaseService {
  private readonly logger = new Logger(InvitacionesClaseService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
    private readonly solitario: DocenteSolitarioService,
  ) {}

  /** Resumen de la clase que verá el docente invitado, sin aceptar nada. */
  async resumen(usuarioId: number, token: string) {
    const fila = await this.buscarVigente(token);

    const creador = await this.prisma.usuario.findUnique({
      where: { id: fila.creadorUsuarioId },
      select: {
        nombres: true,
        apellidoPaterno: true,
        apellidoMaterno: true,
        docente: {
          select: {
            gradoAcademico: true,
            especialidad: true,
            materiaPrincipal: true,
            presentacion: true,
            instituciones: {
              where: { activo: true },
              select: {
                institucionId: true,
                institucion: { select: { nombre: true, esTemporal: true } },
              },
            },
          },
        },
      },
    });

    const vinculo = creador?.docente?.instituciones[0];
    const esIndependiente = vinculo?.institucion.esTemporal === true;

    return {
      titulo: fila.titulo,
      materia: fila.materia,
      objetivo: fila.objetivo,
      pais: fila.pais,
      nivelEducativo: fila.nivelEducativo,
      fechaInicio: fila.fechaInicio,
      fechaFin: fila.fechaFin,
      enlaceVirtual: fila.enlaceVirtual,
      requisitos: fila.requisitos,
      alumnosAproximados: fila.alumnosAproximados,
      sesiones: sesionesGuardadas(fila.sesionesJson),
      expiraEn: fila.expiraEn,
      docenteCreador: {
        nombre: [
          creador?.nombres,
          creador?.apellidoPaterno,
          creador?.apellidoMaterno,
        ]
          .filter(Boolean)
          .join(' '),
        gradoAcademico: creador?.docente?.gradoAcademico ?? '',
        especialidad: creador?.docente?.especialidad ?? '',
        presentacion: creador?.docente?.presentacion ?? '',
        // El nombre de la institución técnica no se muestra nunca: se dice lo
        // que de verdad es, un docente sin institución.
        institucion: esIndependiente
          ? ETIQUETA_DOCENTE_INDEPENDIENTE
          : (vinculo?.institucion.nombre ?? ''),
      },
      soyElCreador: fila.creadorUsuarioId === usuarioId,
      yaParticipo: fila.invitadoUsuarioId === usuarioId,
    };
  }

  /**
   * Acepta la invitación y crea la clase espejo formal con los dos docentes.
   *
   * Todo ocurre en una transacción, y la fila de la invitación se reclama con
   * una actualización condicional (`estado = ACTIVA`): si dos personas abren el
   * mismo enlace a la vez, solo una lo consigue.
   */
  async aceptar(usuarioId: number, token: string, peticion?: Request) {
    const fila = await this.buscarVigente(token);
    const contexto = await this.solitario.contextoDeDocente(usuarioId);

    if (fila.creadorUsuarioId === usuarioId) {
      throw new BadRequestException(
        'No puedes aceptar tu propia clase: comparte el enlace con otro docente.',
      );
    }
    if (fila.invitadoUsuarioId === usuarioId) {
      throw new ConflictException(
        'Ya formas parte de esta clase: ábrela desde tu panel.',
      );
    }
    if (fila.asignacionCreadorId == null) {
      throw new ConflictException(
        'La clase todavía no está lista para recibir al segundo docente: pide a quien la creó que la vuelva a publicar.',
      );
    }

    const asignacionCreadorId = fila.asignacionCreadorId;
    const sesiones = sesionesGuardadas(fila.sesionesJson);
    const ahora = new Date();

    // La institución del creador se necesita para el participante de ORIGEN.
    const creador = await this.prisma.asignacionDocente.findUniqueOrThrow({
      where: { id: asignacionCreadorId },
      select: {
        docenteInstitucionId: true,
        docenteInstitucion: { select: { institucionId: true } },
      },
    });

    const proyecto = await this.prisma.$transaction(async (tx) => {
      // Reclamo atómico del enlace: de un solo uso.
      const reclamada = await tx.invitacionClase.updateMany({
        where: { id: fila.id, estado: ESTADO_INVITACION_ACTIVA },
        data: {
          estado: ESTADO_INVITACION_USADA,
          usadaEn: ahora,
          invitadoUsuarioId: usuarioId,
        },
      });
      if (reclamada.count === 0) {
        throw new GoneException(
          'Esa invitación ya se usó: la clase ya tiene sus dos docentes.',
        );
      }

      const { materia, asignacion } = await this.solitario.materiaYAsignacion(
        tx,
        contexto,
        fila.materia,
      );

      const solicitud = await tx.solicitudClaseEspejo.create({
        data: {
          asignacionOrigenId: asignacionCreadorId,
          asignacionDestinoId: asignacion.id,
          institucionDestinoId: contexto.institucionId,
          materiaDestinoId: materia.id,
          titulo: fila.titulo,
          objetivo: fila.objetivo,
          fechaPropuesta: fila.fechaInicio,
          // La ruta solitaria no ejecuta las aprobaciones de agente: la
          // solicitud nace aprobada porque las dos partes ya se entendieron por
          // la URL privada.
          estado: ESTADO_SOLICITUD_APROBADA,
        },
      });

      const proyecto = await tx.proyectoClaseEspejo.create({
        data: {
          solicitudId: solicitud.id,
          estado: ESTADO_PROYECTO_INICIAL,
          fechaInicio: fila.fechaInicio,
          fechaFin: fila.fechaFin,
          plataforma: PLATAFORMA_POR_DEFINIR,
        },
      });

      await tx.proyectoDocente.createMany({
        data: [
          {
            proyectoId: proyecto.id,
            asignacionDocenteId: asignacionCreadorId,
            rol: ROL_ORIGEN,
          },
          {
            proyectoId: proyecto.id,
            asignacionDocenteId: asignacion.id,
            rol: ROL_DESTINO,
          },
        ],
      });

      // Los participantes son la fuente de verdad para la lista de alumnos y
      // para los certificados: nacen aprobados, igual que en una clase
      // institucional (aquí no hay agente que los apruebe).
      await tx.proyectoParticipante.createMany({
        data: [
          {
            proyectoId: proyecto.id,
            institucionId: creador.docenteInstitucion.institucionId,
            docenteInstitucionId: creador.docenteInstitucionId,
            rol: ROL_ORIGEN,
            estado: 'APROBADA',
          },
          {
            proyectoId: proyecto.id,
            institucionId: contexto.institucionId,
            docenteInstitucionId: contexto.docenteInstitucionId,
            rol: ROL_DESTINO,
            estado: 'APROBADA',
          },
        ],
        skipDuplicates: true,
      });

      if (sesiones.length > 0) {
        await tx.sesion.createMany({
          data: sesiones.map((sesion) => ({
            proyectoId: proyecto.id,
            titulo: sesion.titulo,
            fechaHora: new Date(sesion.fechaHora),
            duracionMinutos: sesion.duracionMinutos,
            enlaceVirtual: sesion.enlaceVirtual || fila.enlaceVirtual,
            estado: ESTADO_SESION_INICIAL,
          })),
        });
      }

      await tx.invitacionClase.update({
        where: { id: fila.id },
        data: { solicitudId: solicitud.id, proyectoId: proyecto.id },
      });

      return proyecto;
    });

    await this.avisarALosDos(
      { titulo: fila.titulo, creadorUsuarioId: fila.creadorUsuarioId },
      usuarioId,
      contexto.nombreCompleto,
      proyecto.id,
      peticion,
    );

    return {
      proyectoId: proyecto.id,
      mensaje:
        'Ya formas parte de la clase: quedó creada con los dos docentes. Sube tu lista de alumnos desde la clase.',
    };
  }

  /**
   * Rechazar la invitación **no la quema**: el creador puede volver a compartir
   * el mismo enlace, y eso es lo que se le dice al docente que rechaza.
   */
  async rechazar(usuarioId: number, token: string) {
    const fila = await this.buscarVigente(token);
    if (fila.creadorUsuarioId === usuarioId) {
      throw new BadRequestException(
        'Ese enlace es de una clase tuya: no hay nada que rechazar.',
      );
    }
    return {
      mensaje:
        'Rechazaste la invitación. El enlace sigue siendo válido, por si cambias de idea.',
    };
  }

  // --- Apoyo ---

  /** Busca la invitación por el hash del token y comprueba que se pueda usar. */
  private async buscarVigente(token: string) {
    const limpio = (token ?? '').trim();
    if (limpio.length < 20 || limpio.length > 200) {
      throw new NotFoundException(
        'La invitación no existe: revisa que el enlace esté completo.',
      );
    }

    const fila = await this.prisma.invitacionClase.findUnique({
      where: { tokenHash: hashTokenRecuperacion(limpio) },
    });
    if (!fila) {
      throw new NotFoundException(
        'La invitación no existe: revisa que el enlace esté completo.',
      );
    }
    if (fila.estado === ESTADO_INVITACION_BORRADOR) {
      throw new NotFoundException('Esa invitación todavía no está publicada.');
    }
    if (fila.estado === ESTADO_INVITACION_CANCELADA) {
      throw new ConflictException('La clase fue cancelada por quien la creó.');
    }
    if (fila.estado === ESTADO_INVITACION_USADA) {
      throw new GoneException(
        'Esa invitación ya se usó: la clase ya tiene sus dos docentes.',
      );
    }
    if (fila.estado === ESTADO_INVITACION_REVOCADA) {
      throw new GoneException('Esa invitación fue revocada.');
    }
    if (fila.estado === ESTADO_INVITACION_VENCIDA || estaVencida(fila)) {
      throw new GoneException(
        'Esa invitación venció: los enlaces duran 7 días. Pide uno nuevo a quien organiza la clase.',
      );
    }
    return fila;
  }

  /** Los dos correos. Un fallo de correo no deshace la clase ya creada. */
  private async avisarALosDos(
    fila: { titulo: string; creadorUsuarioId: number },
    invitadoUsuarioId: number,
    nombreInvitado: string,
    proyectoId: number,
    peticion?: Request,
  ): Promise<void> {
    const urlPublica = resolverUrlPublica(peticion);
    const [creador, invitado] = await Promise.all([
      this.prisma.usuario.findUnique({
        where: { id: fila.creadorUsuarioId },
        select: { correo: true },
      }),
      this.prisma.usuario.findUnique({
        where: { id: invitadoUsuarioId },
        select: { correo: true },
      }),
    ]);

    if (creador) {
      try {
        await this.mail.sendClaseAceptadaAlCreador(creador.correo, {
          nombreInvitado,
          titulo: fila.titulo,
          proyectoId,
          urlPublica,
        });
      } catch (error) {
        this.logger.warn(
          `No se pudo avisar al creador de la clase ${proyectoId}: ${this.mensajeDe(error)}`,
        );
      }
    }
    if (invitado) {
      try {
        await this.mail.sendClaseAceptadaAlInvitado(invitado.correo, {
          titulo: fila.titulo,
          proyectoId,
          urlPublica,
        });
      } catch (error) {
        this.logger.warn(
          `No se pudo avisar al invitado de la clase ${proyectoId}: ${this.mensajeDe(error)}`,
        );
      }
    }
  }

  private mensajeDe(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
  }
}
