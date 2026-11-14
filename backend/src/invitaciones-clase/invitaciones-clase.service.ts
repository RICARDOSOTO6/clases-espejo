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
import {
  DocenteSolitarioService,
  type ContextoIndependiente,
} from '../docente-solitario/docente-solitario.service';
import { ClaseFormalService } from '../docente-solitario/clase-formal.service';
import { resolverUrlPublica } from '../common/url-publica';
import { hashTokenRecuperacion } from '../common/token-recuperacion';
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
import { faltantes, textoDeCupo, totalDeInvitados } from '../common/cupo';
import { esPertenenciaIndependiente } from '../common/comunidad';

/**
 * Invitaciones privadas de una clase espejo de la ruta del docente sin
 * institución.
 *
 * El enlace de la invitación es la única llave: no hay directorio de pares ni
 * búsqueda pública. El token viaja en claro solo en la URL y en la base queda su
 * hash, así que una copia de la base no permite entrar a ninguna clase.
 *
 * La clase que se crea al aceptar la pone `ClaseFormalService`, que es el mismo
 * sitio que usa «Buscar par» (fase 2): las dos vías producen clases idénticas.
 */
@Injectable()
export class InvitacionesClaseService {
  private readonly logger = new Logger(InvitacionesClaseService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
    private readonly solitario: DocenteSolitarioService,
    private readonly formal: ClaseFormalService,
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
                institucion: {
                  select: { nombre: true, esTemporal: true, tipo: true },
                },
              },
            },
          },
        },
      },
    });

    const vinculo = creador?.docente?.instituciones[0];
    const esIndependiente = esPertenenciaIndependiente(vinculo?.institucion);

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
      yaParticipo: fila.aceptaciones.some(
        (aceptacion) => aceptacion.usuarioId === usuarioId,
      ),
      // --- Cupo (fase 4) ---
      docentesMaximo: totalDeInvitados(fila.cupoMaximo),
      aceptados: fila.aceptados,
      faltan: faltantes(totalDeInvitados(fila.cupoMaximo), 1 + fila.aceptados),
      hayCupo: fila.aceptados < fila.cupoMaximo,
      textoCupo: textoDeCupo(
        totalDeInvitados(fila.cupoMaximo),
        1 + fila.aceptados,
      ),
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
    const invitado = await this.solitario.contextoDeDocente(usuarioId);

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
    if (fila.aceptados >= fila.cupoMaximo) {
      throw new ConflictException(
        'Esa invitación ya está completa: la clase tiene todos los docentes de su cupo.',
      );
    }
    // Si la clase ya existe, el docente no puede entrar dos veces por el mismo
    // enlace (o por enlaces distintos de la misma clase).
    if (fila.proyectoId != null) {
      const yaDentro = await this.prisma.proyectoDocente.findFirst({
        where: {
          proyectoId: fila.proyectoId,
          asignacionDocente: {
            docenteInstitucion: { docenteId: invitado.docenteId },
          },
        },
        select: { id: true },
      });
      if (yaDentro) {
        throw new ConflictException(
          'Ya formas parte de esta clase: ábrela desde tu panel.',
        );
      }
    }

    const ahora = new Date();
    // El creador se resuelve con **su** asignación (la del borrador): si la
    // persona tiene además una institución real, la clase tiene que nacer con la
    // que se usó al crear el borrador, no con la que toque según el orden.
    const creador = await this.contextoDelCreador(fila);
    const sesiones = sesionesGuardadas(fila.sesionesJson);
    const cupo = totalDeInvitados(fila.cupoMaximo);
    const llenaElCupo = fila.aceptados + 1 >= fila.cupoMaximo;

    const proyectoId = await this.prisma.$transaction(async (tx) => {
      // Reclamo atómico del lugar: se exige que el contador siga donde lo leímos
      // (comparar y cambiar). Con un cupo de 1 esto es exactamente el «de un solo
      // uso» de la fase 1; con cupo mayor, cada aceptación ocupa su lugar y dos
      // personas a la vez nunca ocupan el mismo.
      const reclamada = await tx.invitacionClase.updateMany({
        where: {
          id: fila.id,
          estado: ESTADO_INVITACION_ACTIVA,
          aceptados: fila.aceptados,
        },
        data: {
          aceptados: fila.aceptados + 1,
          invitadoUsuarioId: usuarioId,
          ...(llenaElCupo
            ? { estado: ESTADO_INVITACION_USADA, usadaEn: ahora }
            : {}),
        },
      });
      if (reclamada.count === 0) {
        throw new ConflictException(
          'Alguien acaba de ocupar ese lugar: vuelve a abrir el enlace para ver cómo quedó la clase.',
        );
      }

      if (fila.proyectoId != null) {
        // La clase ya existe: este docente se suma a ella (fase 4).
        await this.formal.sumarDocente(tx, {
          proyectoId: fila.proyectoId,
          docente: invitado,
          materia: fila.materia,
          cupo,
        });
      } else {
        // La clase es la de siempre: el mismo servicio que usa «Buscar par».
        const clase = await this.formal.crearClaseFormal(tx, {
          creador,
          invitado,
          materia: fila.materia,
          titulo: fila.titulo,
          objetivo: fila.objetivo,
          fechaInicio: fila.fechaInicio,
          fechaFin: fila.fechaFin,
          enlaceVirtual: fila.enlaceVirtual,
          sesiones,
        });

        await tx.invitacionClase.update({
          where: { id: fila.id },
          data: {
            solicitudId: clase.solicitudId,
            proyectoId: clase.proyectoId,
          },
        });
      }

      // Queda constancia de quién entró y cuándo (auditoría de la fase 4).
      await tx.invitacionClaseAceptacion.create({
        data: {
          invitacionId: fila.id,
          usuarioId,
          docenteId: invitado.docenteId,
        },
      });

      return (
        fila.proyectoId ??
        (
          await tx.invitacionClase.findUniqueOrThrow({
            where: { id: fila.id },
            select: { proyectoId: true },
          })
        ).proyectoId!
      );
    });

    await this.avisarALosDos(
      { titulo: fila.titulo, creadorUsuarioId: fila.creadorUsuarioId },
      usuarioId,
      invitado.nombreCompleto,
      proyectoId,
      peticion,
    );

    const tras = await this.prisma.invitacionClase.findUniqueOrThrow({
      where: { id: fila.id },
      select: { aceptados: true, cupoMaximo: true },
    });

    return {
      proyectoId,
      docentesMaximo: cupo,
      aceptados: tras.aceptados,
      faltan: faltantes(cupo, 1 + tras.aceptados),
      mensaje:
        tras.aceptados >= tras.cupoMaximo
          ? 'Ya formas parte de la clase: con tu lugar, la clase tiene todos sus docentes. Sube tu lista de alumnos desde la clase.'
          : `Ya formas parte de la clase. Todavía falta${faltantes(cupo, 1 + tras.aceptados) === 1 ? ' 1 docente' : 'n ' + faltantes(cupo, 1 + tras.aceptados) + ' docentes'}: comparte el enlace con quien quieras sumar.`,
    };
  }

  /**
   * El contexto del creador, tal como quedó en el borrador: se usa **su**
   * asignación (y por tanto la institución con la que se publicó), no «la
   * primera» de la cuenta.
   */
  private async contextoDelCreador(fila: {
    creadorUsuarioId: number;
    asignacionCreadorId: number | null;
  }): Promise<ContextoIndependiente> {
    const asignacion = await this.prisma.asignacionDocente.findUniqueOrThrow({
      where: { id: fila.asignacionCreadorId! },
      select: {
        docenteInstitucionId: true,
        docenteInstitucion: {
          select: {
            institucionId: true,
            docente: {
              select: {
                id: true,
                usuario: {
                  select: {
                    nombres: true,
                    apellidoPaterno: true,
                    apellidoMaterno: true,
                  },
                },
              },
            },
          },
        },
      },
    });

    const docente = asignacion.docenteInstitucion.docente;
    return {
      usuarioId: fila.creadorUsuarioId,
      docenteId: docente.id,
      docenteInstitucionId: asignacion.docenteInstitucionId,
      institucionId: asignacion.docenteInstitucion.institucionId,
      nombreCompleto: [
        docente.usuario.nombres,
        docente.usuario.apellidoPaterno,
        docente.usuario.apellidoMaterno,
      ]
        .filter(Boolean)
        .join(' '),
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
      include: { aceptaciones: { select: { usuarioId: true } } },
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
    if (
      fila.estado === ESTADO_INVITACION_USADA ||
      fila.aceptados >= fila.cupoMaximo
    ) {
      throw new GoneException(
        'Esa invitación ya está completa: la clase tiene todos los docentes de su cupo.',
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
