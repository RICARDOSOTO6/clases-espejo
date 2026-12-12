import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  DocenteSolitarioService,
  type ContextoIndependiente,
} from '../docente-solitario/docente-solitario.service';
import { ClaseFormalService } from '../docente-solitario/clase-formal.service';
import { esInstitucionReal } from '../common/comunidad';
import {
  DESTINO_DOCENTE,
  DESTINO_INSTITUCION,
  ESTADO_SOLICITUD_ASIGNADA,
  ESTADO_SOLICITUD_CLASE_CREADA,
  ESTADO_SOLICITUD_EN_REVISION,
  ESTADO_SOLICITUD_ENVIADA,
  ESTADO_SOLICITUD_RECHAZADA,
  ESTADO_SOLICITUD_RETIRADA,
  ESTADO_SOLICITUD_VENCIDA,
  ESTADOS_ABIERTOS,
  HORAS_SIN_DUPLICADOS,
  MAXIMO_SOLICITUDES_PENDIENTES,
  MOTIVO_MAXIMO,
  accionPendiente,
  estadoVisible,
  fechaDeVencimiento,
  puedeResolverse,
  puedeRetirarse,
  textoDeEstado,
} from '../common/solicitudes-colaboracion';

/** Cómo se ve una solicitud en la API. */
export interface SolicitudVista {
  id: number;
  estado: string;
  textoEstado: string;
  accionPendiente: string;
  destinoTipo: string;
  titulo: string;
  materia: string;
  nivelEducativo: string;
  objetivo: string;
  fechaInicio: Date | null;
  fechaFin: Date | null;
  mensaje: string;
  motivoRechazo: string;
  creadoEn: Date;
  enviadaEn: Date | null;
  resueltaEn: Date | null;
  expiraEn: Date | null;
  proyectoId: number | null;
  soyElSolicitante: boolean;
  /** A quién va: nombre de la institución o del docente. Sin datos de contacto. */
  destino: {
    tipo: string;
    nombre: string;
    institucion: string | null;
  };
  solicitante: {
    nombre: string;
    institucion: string | null;
    pais: string;
  };
  /** Quién la tiene asignada (flujo por institución). */
  asignadaA: string | null;
  /** Si ya se puede aceptar/confirmar (según quién mire). */
  puedoResponder: boolean;
  puedoRetirar: boolean;
}

/**
 * Solicitudes directas de colaboración (fase 5).
 *
 * La tercera vía para encontrar con quién dar una clase. Cuando se acepta, la
 * clase la crea `ClaseFormalService`, igual que la URL privada y «Buscar par»:
 * un solo camino para crear clases, con sus participantes, su cupo y sus
 * certificados.
 */
@Injectable()
export class SolicitudesColaboracionService {
  private readonly logger = new Logger(SolicitudesColaboracionService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly solitario: DocenteSolitarioService,
    private readonly formal: ClaseFormalService,
  ) {}

  // --- Bandeja ---

  /** Todo lo de la bandeja de una persona, ya separado como lo enseña la pantalla. */
  async bandeja(usuarioId: number) {
    await this.solitaroDe(usuarioId);

    const [enviadas, recibidas, asignadas] = await Promise.all([
      this.prisma.solicitudColaboracion.findMany({
        where: { solicitanteUsuarioId: usuarioId },
        orderBy: { creadoEn: 'desc' },
        include: this.include(),
      }),
      this.prisma.solicitudColaboracion.findMany({
        where: {
          destinoTipo: DESTINO_DOCENTE,
          docenteDestino: { usuarioId },
        },
        orderBy: { creadoEn: 'desc' },
        include: this.include(),
      }),
      this.prisma.solicitudColaboracion.findMany({
        where: { asignadaAUsuarioId: usuarioId },
        orderBy: { creadoEn: 'desc' },
        include: this.include(),
      }),
    ]);

    const vistas = (filas: unknown[]) =>
      filas.map((fila) => this.aVista(fila as never, usuarioId));

    const enviadasVistas = vistas(enviadas);
    const recibidasVistas = vistas(recibidas);
    const asignadasVistas = vistas(asignadas);
    const abiertas = (lista: SolicitudVista[]) =>
      lista.filter((fila) => ESTADOS_ABIERTOS.includes(fila.estado)).length;

    return {
      enviadas: enviadasVistas,
      recibidas: recibidasVistas,
      asignadas: asignadasVistas,
      contadores: {
        enviadasPendientes: abiertas(enviadasVistas),
        recibidasPendientes: abiertas(recibidasVistas),
        asignadasPorConfirmar: asignadasVistas.filter(
          (fila) => fila.estado === ESTADO_SOLICITUD_ASIGNADA,
        ).length,
      },
    };
  }

  /** Bandeja de una institución (agente o secretaría de esa institución). */
  async bandejaDeLaInstitucion(usuarioId: number, institucionId: number) {
    await this.exigirMiembroDeLaInstitucion(usuarioId, institucionId);

    const filas = await this.prisma.solicitudColaboracion.findMany({
      where: {
        destinoTipo: DESTINO_INSTITUCION,
        institucionDestinoId: institucionId,
      },
      orderBy: { creadoEn: 'desc' },
      include: this.include(),
    });
    return filas.map((fila) => this.aVista(fila, usuarioId));
  }

  async detalle(usuarioId: number, id: number): Promise<SolicitudVista> {
    const fila = await this.prisma.solicitudColaboracion.findUnique({
      where: { id },
      include: this.include(),
    });
    if (!fila) throw new NotFoundException('Esa solicitud no existe.');
    await this.exigirAcceso(usuarioId, fila);
    return this.aVista(fila, usuarioId);
  }

  // --- Crear y retirar ---

  /** Crea y envía una solicitud directa. */
  async crear(
    usuarioId: number,
    dto: {
      destinoTipo: string;
      institucionDestinoId?: number;
      docenteDestinoUsuarioId?: number;
      docenteInstitucionOrigenId?: number;
      titulo: string;
      materia: string;
      nivelEducativo: string;
      objetivo: string;
      fechaInicio?: string;
      fechaFin?: string;
      mensaje: string;
    },
  ): Promise<SolicitudVista> {
    const contexto = await this.contextoDeAfiliacion(
      usuarioId,
      dto.docenteInstitucionOrigenId,
    );
    const ahora = new Date();

    // Tope de solicitudes propias sin resolver.
    const pendientes = await this.prisma.solicitudColaboracion.count({
      where: {
        solicitanteUsuarioId: usuarioId,
        estado: { in: ESTADOS_ABIERTOS },
        expiraEn: { gt: ahora },
      },
    });
    if (pendientes >= MAXIMO_SOLICITUDES_PENDIENTES) {
      throw new ConflictException(
        `Ya tienes ${MAXIMO_SOLICITUDES_PENDIENTES} solicitudes esperando respuesta. Retira alguna o espera a que te contesten.`,
      );
    }

    let institucionDestinoId: number | null = null;
    let docenteDestinoId: number | null = null;

    if (dto.destinoTipo === DESTINO_INSTITUCION) {
      if (!dto.institucionDestinoId) {
        throw new BadRequestException(
          'Para pedirle colaboración a una institución hay que decir cuál.',
        );
      }
      // Fase 6: solo una institución **real** es destino institucional. La red
      // no se pide como bloque, y una institución archivada o sin aprobar tampoco
      // puede recibir solicitudes.
      const institucion = await this.prisma.institucion.findFirst({
        where: {
          id: dto.institucionDestinoId,
          tipo: 'INSTITUCION',
          esTemporal: false,
          activa: true,
          archivadaEn: null,
          estadoCace: 'APROBADA',
        },
        select: { id: true },
      });
      if (!institucion) {
        throw new BadRequestException(
          'Esa institución no existe, no está activa o no recibe solicitudes.',
        );
      }
      // Sin docentes activos no hay a quién asignarle la clase.
      const docentesActivos = await this.prisma.docenteInstitucion.count({
        where: { institucionId: institucion.id, activo: true },
      });
      if (docentesActivos === 0) {
        throw new BadRequestException(
          'Esa institución todavía no tiene docentes activos: pídesela a un docente concreto.',
        );
      }
      institucionDestinoId = institucion.id;
    } else if (dto.destinoTipo === DESTINO_DOCENTE) {
      if (!dto.docenteDestinoUsuarioId) {
        throw new BadRequestException(
          'Para pedirle colaboración a un docente hay que decir a cuál.',
        );
      }
      // Fase 6: el docente destino tiene que estar disponible de verdad: cuenta
      // activa, correo confirmado y un vínculo activo (su institución o la red).
      const docente = await this.prisma.docente.findFirst({
        where: {
          usuarioId: dto.docenteDestinoUsuarioId,
          usuario: { activo: true, correoVerificado: true },
          instituciones: { some: { activo: true } },
        },
        select: { id: true, usuarioId: true },
      });
      if (!docente) {
        throw new BadRequestException(
          'Ese docente no está disponible para recibir solicitudes: puede estar inactivo, con el correo sin confirmar o sin institución activa.',
        );
      }
      if (docente.id === contexto.docenteId) {
        throw new BadRequestException(
          'No puedes enviarte una solicitud a ti mismo.',
        );
      }
      docenteDestinoId = docente.id;
    } else {
      throw new BadRequestException(
        'La solicitud va a una institución o a un docente.',
      );
    }

    // No se repite la misma solicitud a la misma persona en 24 horas.
    const desde = new Date(ahora.getTime() - HORAS_SIN_DUPLICADOS * 3600_000);
    const repetida = await this.prisma.solicitudColaboracion.findFirst({
      where: {
        solicitanteUsuarioId: usuarioId,
        creadoEn: { gte: desde },
        ...(institucionDestinoId
          ? { institucionDestinoId }
          : { docenteDestinoId }),
      },
      select: { id: true },
    });
    if (repetida) {
      throw new ConflictException(
        `Ya enviaste una solicitud a ese destino en las últimas ${HORAS_SIN_DUPLICADOS} horas. Espera un poco o escríbele desde la clase.`,
      );
    }

    const creada = await this.prisma.solicitudColaboracion.create({
      data: {
        solicitanteUsuarioId: usuarioId,
        docenteSolicitanteId: contexto.docenteId,
        docenteInstitucionOrigenId: contexto.docenteInstitucionId,
        destinoTipo: dto.destinoTipo,
        institucionDestinoId,
        docenteDestinoId,
        titulo: dto.titulo.trim(),
        materia: dto.materia.trim(),
        nivelEducativo: dto.nivelEducativo.trim(),
        objetivo: dto.objetivo.trim(),
        fechaInicio: dto.fechaInicio ? this.dia(dto.fechaInicio) : null,
        fechaFin: dto.fechaFin ? this.dia(dto.fechaFin) : null,
        mensaje: dto.mensaje.trim(),
        estado: ESTADO_SOLICITUD_ENVIADA,
        enviadaEn: ahora,
        expiraEn: fechaDeVencimiento(ahora),
      },
      include: this.include(),
    });

    // A un docente con institución se le avisa a su institución: es obligatorio,
    // pero no bloquea la respuesta del docente.
    if (docenteDestinoId) {
      const institucion =
        await this.institucionRealDelDocente(docenteDestinoId);
      if (institucion) {
        await this.prisma.solicitudColaboracion.update({
          where: { id: creada.id },
          data: { institucionNotificadaEn: ahora },
        });
      }
    }

    return this.detalle(usuarioId, creada.id);
  }

  /**
   * **Avisos de solo lectura** para una institución (fase 6.4).
   *
   * Devuelve las solicitudes **dirigidas a sus docentes**: la institución queda
   * informada, pero no puede aprobarlas, rechazarlas ni asignarlas. Es una
   * bandeja informativa, sin botones de decisión.
   */
  async solicitudesDirectasDe(usuarioId: number, institucionId: number) {
    await this.exigirMiembroDeLaInstitucion(usuarioId, institucionId);

    const filas = await this.prisma.solicitudColaboracion.findMany({
      where: {
        destinoTipo: DESTINO_DOCENTE,
        docenteDestino: {
          instituciones: { some: { institucionId, activo: true } },
        },
      },
      include: this.include(),
      orderBy: { creadoEn: 'desc' },
      take: 100,
    });

    return filas.map((fila) => ({
      id: fila.id,
      estado: estadoVisible(fila),
      titulo: fila.titulo,
      materia: fila.materia,
      nivelEducativo: fila.nivelEducativo,
      creadoEn: fila.creadoEn,
      expiraEn: fila.expiraEn,
      // Cuándo se avisó a la institución; si es una solicitud a un miembro de la
      // red no hay aviso y queda nulo.
      institucionNotificadaEn: fila.institucionNotificadaEn,
      solicitante: {
        nombre: [
          fila.solicitante.nombres,
          fila.solicitante.apellidoPaterno,
          fila.solicitante.apellidoMaterno,
        ]
          .filter(Boolean)
          .join(' '),
      },
      docente: {
        usuarioId: fila.docenteDestino?.usuario.id ?? null,
        nombre: [
          fila.docenteDestino?.usuario.nombres,
          fila.docenteDestino?.usuario.apellidoPaterno,
          fila.docenteDestino?.usuario.apellidoMaterno,
        ]
          .filter(Boolean)
          .join(' '),
      },
    }));
  }

  /** El solicitante retira su solicitud mientras nadie la resolvió. */
  async retirar(usuarioId: number, id: number) {
    const fila = await this.exigirPropia(usuarioId, id);
    if (!puedeRetirarse(estadoVisible(fila))) {
      throw new ConflictException(
        'Esa solicitud ya está resuelta: no se puede retirar.',
      );
    }
    await this.prisma.solicitudColaboracion.update({
      where: { id },
      data: {
        estado: ESTADO_SOLICITUD_RETIRADA,
        resueltaEn: new Date(),
        motivoRechazo: 'La retiró quien la envió.',
      },
    });
    return { mensaje: 'Solicitud retirada.' };
  }

  // --- Destino docente ---

  /** El docente destino acepta: se crea la clase. */
  async aceptar(
    usuarioId: number,
    id: number,
    docenteInstitucionDestinoId?: number,
  ) {
    const fila = await this.exigirDestinoDocente(usuarioId, id);
    if (fila.destinoTipo !== DESTINO_DOCENTE) {
      throw new ConflictException(
        'Esta solicitud va a una institución: la institución la asigna a un docente y ese docente confirma.',
      );
    }
    return this.crearLaClase(fila, usuarioId, docenteInstitucionDestinoId);
  }

  /** El docente destino (o el asignado) rechaza, con motivo. */
  async rechazar(usuarioId: number, id: number, motivo = '') {
    const fila = await this.prisma.solicitudColaboracion.findUnique({
      where: { id },
    });
    if (!fila) throw new NotFoundException('Esa solicitud no existe.');
    if (!puedeResolverse(estadoVisible(fila))) {
      throw new ConflictException('Esa solicitud ya está resuelta.');
    }

    const esDestino =
      fila.destinoTipo === DESTINO_DOCENTE &&
      (await this.esDocenteDestino(usuarioId, fila.docenteDestinoId));
    const esAsignado = fila.asignadaAUsuarioId === usuarioId;
    const esInstitucion =
      fila.destinoTipo === DESTINO_INSTITUCION &&
      fila.institucionDestinoId != null &&
      (await this.esMiembroDeLaInstitucion(
        usuarioId,
        fila.institucionDestinoId,
      ));
    if (!esDestino && !esAsignado && !esInstitucion) {
      throw new ForbiddenException(
        'Solo quien recibe la solicitud puede rechazarla.',
      );
    }

    await this.prisma.solicitudColaboracion.update({
      where: { id },
      data: {
        estado: ESTADO_SOLICITUD_RECHAZADA,
        resueltaEn: new Date(),
        motivoRechazo: motivo.trim().slice(0, MOTIVO_MAXIMO),
      },
    });
    return { mensaje: 'Solicitud rechazada.' };
  }

  // --- Destino institución ---

  /** La institución la toma: pasa a revisión. */
  async abrirEnRevision(usuarioId: number, id: number, institucionId?: number) {
    const fila = await this.exigirDeLaInstitucion(usuarioId, id, institucionId);
    if (estadoVisible(fila) !== ESTADO_SOLICITUD_ENVIADA) {
      throw new ConflictException(
        'Solo se abre una solicitud que acaba de llegar.',
      );
    }
    await this.prisma.solicitudColaboracion.update({
      where: { id },
      data: { estado: ESTADO_SOLICITUD_EN_REVISION },
    });
    return { mensaje: 'Solicitud en revisión.' };
  }

  /** La institución la asigna a uno de sus docentes; falta que la confirme. */
  async asignar(
    usuarioId: number,
    id: number,
    docenteUsuarioId: number,
    institucionId: number,
  ) {
    const fila = await this.exigirDeLaInstitucion(usuarioId, id, institucionId);
    const estado = estadoVisible(fila);
    if (
      !puedeResolverse(estado) ||
      !(
        estado === ESTADO_SOLICITUD_ENVIADA ||
        estado === ESTADO_SOLICITUD_EN_REVISION
      )
    ) {
      throw new ConflictException(
        'Esa solicitud ya no se puede asignar: está asignada o resuelta.',
      );
    }

    // El docente tiene que ser de la institución y estar disponible.
    const vinculo = await this.prisma.docenteInstitucion.findFirst({
      where: {
        institucionId,
        activo: true,
        docente: { usuarioId: docenteUsuarioId, usuario: { activo: true } },
      },
      select: { docente: { select: { id: true } } },
    });
    if (!vinculo) {
      throw new BadRequestException(
        'Ese docente no pertenece a la institución o no está activo.',
      );
    }

    await this.prisma.solicitudColaboracion.update({
      where: { id },
      data: {
        estado: ESTADO_SOLICITUD_ASIGNADA,
        asignadaAUsuarioId: docenteUsuarioId,
      },
    });
    return { mensaje: 'Solicitud asignada: falta que el docente la confirme.' };
  }

  /** El docente asignado confirma: se crea la clase. */
  async confirmar(
    usuarioId: number,
    id: number,
    docenteInstitucionDestinoId?: number,
  ) {
    const fila = await this.prisma.solicitudColaboracion.findUnique({
      where: { id },
    });
    if (!fila) throw new NotFoundException('Esa solicitud no existe.');
    if (fila.asignadaAUsuarioId !== usuarioId) {
      throw new ForbiddenException(
        'Solo el docente asignado puede confirmar esta solicitud.',
      );
    }
    if (estadoVisible(fila) !== ESTADO_SOLICITUD_ASIGNADA) {
      throw new ConflictException(
        'Esa solicitud no está esperando tu confirmación.',
      );
    }
    return this.crearLaClase(fila, usuarioId, docenteInstitucionDestinoId);
  }

  // --- La clase ---

  /**
   * Crea la clase con los dos docentes usando el mismo servicio que la URL
   * privada y «Buscar par», y marca la solicitud como cumplida.
   */
  private async crearLaClase(
    fila: Prisma.SolicitudColaboracionGetPayload<object>,
    usuarioQueConfirma: number,
    docenteInstitucionDestinoId?: number,
  ) {
    const creador = await this.contextoDeAfiliacion(
      fila.solicitanteUsuarioId,
      fila.docenteInstitucionOrigenId ?? undefined,
    );
    const invitado = await this.contextoDestino(
      fila,
      usuarioQueConfirma,
      docenteInstitucionDestinoId,
    );
    if (creador.docenteId === invitado.docenteId) {
      throw new ConflictException('La clase necesita dos docentes distintos.');
    }

    const ahora = new Date();
    const proyectoId = await this.prisma.$transaction(async (tx) => {
      // Reclamo atómico: la solicitud se resuelve una sola vez.
      const reclamada = await tx.solicitudColaboracion.updateMany({
        where: {
          id: fila.id,
          estado: { in: [ESTADO_SOLICITUD_ENVIADA, ESTADO_SOLICITUD_ASIGNADA] },
          proyectoId: null,
        },
        data: { estado: ESTADO_SOLICITUD_CLASE_CREADA, resueltaEn: ahora },
      });
      if (reclamada.count === 0) {
        throw new ConflictException(
          'Esa solicitud ya se había resuelto: abre la clase o mira tu bandeja.',
        );
      }

      const clase = await this.formal.crearClaseFormal(tx, {
        creador,
        invitado,
        materia: fila.materia,
        titulo: fila.titulo,
        objetivo: fila.objetivo,
        fechaInicio: fila.fechaInicio ?? ahora,
        fechaFin: fila.fechaFin ?? fila.fechaInicio ?? ahora,
        enlaceVirtual: '',
        // Las sesiones se arman dentro de la clase: la solicitud solo propone.
        sesiones: [],
      });

      await tx.solicitudColaboracion.update({
        where: { id: fila.id },
        data: { proyectoId: clase.proyectoId },
      });

      return clase.proyectoId;
    });

    return {
      proyectoId,
      mensaje:
        'Solicitud aceptada: la clase quedó creada. Ábrela para armar las sesiones y la lista de alumnos.',
    };
  }

  // --- Apoyo ---

  private include() {
    return {
      solicitante: {
        select: { nombres: true, apellidoPaterno: true, apellidoMaterno: true },
      },
      docenteSolicitante: {
        select: {
          instituciones: {
            where: { activo: true },
            orderBy: { id: 'asc' },
            select: {
              institucion: {
                select: {
                  nombre: true,
                  pais: true,
                  esTemporal: true,
                  tipo: true,
                },
              },
            },
          },
        },
      },
      docenteInstitucionOrigen: {
        select: {
          id: true,
          institucion: {
            select: {
              nombre: true,
              pais: true,
              esTemporal: true,
              tipo: true,
            },
          },
        },
      },
      institucionDestino: { select: { id: true, nombre: true, pais: true } },
      docenteDestino: {
        select: {
          id: true,
          usuario: {
            select: {
              id: true,
              nombres: true,
              apellidoPaterno: true,
              apellidoMaterno: true,
            },
          },
          instituciones: {
            where: { activo: true },
            orderBy: { id: 'asc' },
            select: {
              institucion: {
                select: {
                  nombre: true,
                  pais: true,
                  esTemporal: true,
                  tipo: true,
                },
              },
            },
          },
        },
      },
      asignadaA: {
        select: { id: true, nombres: true, apellidoPaterno: true },
      },
    } satisfies Prisma.SolicitudColaboracionInclude;
  }

  private aVista(
    fila: Prisma.SolicitudColaboracionGetPayload<{
      include: ReturnType<SolicitudesColaboracionService['include']>;
    }>,
    usuarioId: number,
  ): SolicitudVista {
    const estado = estadoVisible(fila);
    const soyElSolicitante = fila.solicitanteUsuarioId === usuarioId;
    const destinoDocente = fila.docenteDestino;
    const institucionesDestino = destinoDocente?.instituciones ?? [];
    const real = institucionesDestino.find((v) =>
      esInstitucionReal(v.institucion),
    );
    const institucionesSolicitante =
      fila.docenteSolicitante.instituciones ?? [];
    const realSolicitante = institucionesSolicitante.find(
      (v) => !v.institucion.esTemporal,
    );
    // La solicitud muestra la afiliación con la que se envió, aunque el docente
    // tenga otras. Si es histórica y no la tiene, se conserva el criterio anterior.
    const origenSolicitante =
      fila.docenteInstitucionOrigen?.institucion ??
      realSolicitante?.institucion ??
      null;

    const puedoResponder =
      !soyElSolicitante &&
      puedeResolverse(estado) &&
      ((fila.destinoTipo === DESTINO_DOCENTE &&
        destinoDocente?.usuario.id === usuarioId) ||
        fila.asignadaAUsuarioId === usuarioId);

    return {
      id: fila.id,
      estado,
      textoEstado: textoDeEstado(estado),
      accionPendiente: accionPendiente(fila),
      destinoTipo: fila.destinoTipo,
      titulo: fila.titulo,
      materia: fila.materia,
      nivelEducativo: fila.nivelEducativo,
      objetivo: fila.objetivo,
      fechaInicio: fila.fechaInicio,
      fechaFin: fila.fechaFin,
      mensaje: fila.mensaje,
      motivoRechazo: fila.motivoRechazo,
      creadoEn: fila.creadoEn,
      enviadaEn: fila.enviadaEn,
      resueltaEn: fila.resueltaEn,
      expiraEn: fila.expiraEn,
      proyectoId: fila.proyectoId,
      soyElSolicitante,
      destino: {
        tipo: fila.destinoTipo,
        nombre:
          fila.institucionDestino?.nombre ??
          [
            destinoDocente?.usuario.nombres,
            destinoDocente?.usuario.apellidoPaterno,
          ]
            .filter(Boolean)
            .join(' ') ??
          '',
        institucion: real?.institucion.nombre ?? null,
      },
      solicitante: {
        nombre: [
          fila.solicitante.nombres,
          fila.solicitante.apellidoPaterno,
          fila.solicitante.apellidoMaterno,
        ]
          .filter(Boolean)
          .join(' '),
        institucion: origenSolicitante?.nombre ?? null,
        pais: origenSolicitante?.pais ?? '',
      },
      asignadaA: fila.asignadaA
        ? [fila.asignadaA.nombres, fila.asignadaA.apellidoPaterno]
            .filter(Boolean)
            .join(' ')
        : null,
      puedoResponder,
      puedoRetirar: soyElSolicitante && puedeRetirarse(estado),
    };
  }

  /** El contexto de docente de la ruta solitaria (sirve para cualquier docente). */
  private async solitaroDe(
    usuarioId: number,
    opciones?: { institucionId?: number | null },
  ): Promise<ContextoIndependiente> {
    return this.solitario.contextoDeDocente(usuarioId, opciones);
  }

  /**
   * Resuelve la afiliación concreta con la que actúa el docente. Si no se
   * indica, mantiene el comportamiento anterior y usa la primera activa.
   */
  private async contextoDeAfiliacion(
    usuarioId: number,
    docenteInstitucionId?: number,
  ): Promise<ContextoIndependiente> {
    if (docenteInstitucionId == null) return this.solitaroDe(usuarioId);

    const afiliacion = await this.prisma.docenteInstitucion.findFirst({
      where: {
        id: docenteInstitucionId,
        activo: true,
        docente: { usuarioId },
      },
      select: { institucionId: true },
    });
    if (!afiliacion) {
      throw new BadRequestException(
        'La afiliación elegida no existe, no está activa o no pertenece a tu cuenta.',
      );
    }
    return this.solitaroDe(usuarioId, {
      institucionId: afiliacion.institucionId,
    });
  }

  /**
   * Resuelve la afiliación del docente que recibe la solicitud. En una
   * institución se usa la institución destino; en una solicitud directa, el
   * docente debe elegir si tiene más de una afiliación.
   */
  private async contextoDestino(
    fila: Prisma.SolicitudColaboracionGetPayload<object>,
    usuarioId: number,
    docenteInstitucionDestinoId?: number,
  ): Promise<ContextoIndependiente> {
    if (
      fila.destinoTipo === DESTINO_INSTITUCION &&
      fila.institucionDestinoId != null
    ) {
      const pertenece = await this.prisma.docenteInstitucion.findFirst({
        where: {
          institucionId: fila.institucionDestinoId,
          activo: true,
          docente: { usuarioId },
        },
        select: { institucionId: true },
      });
      if (!pertenece) {
        throw new BadRequestException(
          'Quien confirma no pertenece a la institución de destino.',
        );
      }
      return this.solitaroDe(usuarioId, {
        institucionId: fila.institucionDestinoId,
      });
    }

    if (docenteInstitucionDestinoId != null) {
      return this.contextoDeAfiliacion(usuarioId, docenteInstitucionDestinoId);
    }

    const afiliaciones = await this.prisma.docenteInstitucion.count({
      where: { activo: true, docente: { usuarioId } },
    });
    if (afiliaciones > 1) {
      throw new BadRequestException(
        'Tienes más de una afiliación activa: elige con cuál vas a dar esta clase.',
      );
    }
    return this.solitaroDe(usuarioId);
  }

  private async exigirPropia(usuarioId: number, id: number) {
    const fila = await this.prisma.solicitudColaboracion.findUnique({
      where: { id },
    });
    if (!fila) throw new NotFoundException('Esa solicitud no existe.');
    if (fila.solicitanteUsuarioId !== usuarioId) {
      throw new ForbiddenException('Esa solicitud no es tuya.');
    }
    return fila;
  }

  private async exigirDestinoDocente(usuarioId: number, id: number) {
    const fila = await this.prisma.solicitudColaboracion.findUnique({
      where: { id },
    });
    if (!fila) throw new NotFoundException('Esa solicitud no existe.');
    if (!(await this.esDocenteDestino(usuarioId, fila.docenteDestinoId))) {
      throw new ForbiddenException(
        'Solo el docente al que va dirigida puede aceptarla.',
      );
    }
    if (!puedeResolverse(estadoVisible(fila))) {
      throw new ConflictException('Esa solicitud ya está resuelta o vencida.');
    }
    return fila;
  }

  private async esDocenteDestino(
    usuarioId: number,
    docenteDestinoId: number | null,
  ): Promise<boolean> {
    if (docenteDestinoId == null) return false;
    const docente = await this.prisma.docente.findFirst({
      where: { id: docenteDestinoId, usuarioId },
      select: { id: true },
    });
    return docente != null;
  }

  /** Solo quien participa de la solicitud puede verla. */
  private async exigirAcceso(
    usuarioId: number,
    fila: {
      solicitanteUsuarioId: number;
      destinoTipo: string;
      docenteDestinoId: number | null;
      institucionDestinoId: number | null;
      asignadaAUsuarioId: number | null;
    },
  ) {
    if (fila.solicitanteUsuarioId === usuarioId) return;
    if (fila.asignadaAUsuarioId === usuarioId) return;
    if (await this.esDocenteDestino(usuarioId, fila.docenteDestinoId)) return;
    if (
      fila.destinoTipo === DESTINO_INSTITUCION &&
      fila.institucionDestinoId != null &&
      (await this.esMiembroDeLaInstitucion(
        usuarioId,
        fila.institucionDestinoId,
      ))
    ) {
      return;
    }
    throw new ForbiddenException('Esa solicitud no es tuya.');
  }

  private async exigirDeLaInstitucion(
    usuarioId: number,
    id: number,
    institucionId?: number,
  ) {
    const fila = await this.prisma.solicitudColaboracion.findUnique({
      where: { id },
    });
    if (!fila) throw new NotFoundException('Esa solicitud no existe.');
    if (
      fila.destinoTipo !== DESTINO_INSTITUCION ||
      fila.institucionDestinoId == null
    ) {
      throw new ForbiddenException(
        'Esa solicitud va a un docente, no a una institución.',
      );
    }
    if (institucionId != null && fila.institucionDestinoId !== institucionId) {
      throw new ForbiddenException('Esa solicitud es de otra institución.');
    }
    await this.exigirMiembroDeLaInstitucion(
      usuarioId,
      fila.institucionDestinoId,
    );
    return fila;
  }

  /** Agente, secretaría o docente con vínculo activo en esa institución. */
  private async esMiembroDeLaInstitucion(
    usuarioId: number,
    institucionId: number,
  ): Promise<boolean> {
    const [agente, secretaria, docente] = await Promise.all([
      this.prisma.agenteInternacionalizacion.findFirst({
        where: { usuarioId, institucionId },
        select: { id: true },
      }),
      this.prisma.secretariaInstitucion.findFirst({
        where: { usuarioId, institucionId, activo: true },
        select: { id: true },
      }),
      this.prisma.docenteInstitucion.findFirst({
        where: {
          institucionId,
          activo: true,
          docente: { usuarioId },
        },
        select: { id: true },
      }),
    ]);
    return Boolean(agente || secretaria || docente);
  }

  private async exigirMiembroDeLaInstitucion(
    usuarioId: number,
    institucionId: number,
  ): Promise<void> {
    if (!(await this.esMiembroDeLaInstitucion(usuarioId, institucionId))) {
      throw new ForbiddenException(
        'Esa bandeja es de una institución a la que no perteneces.',
      );
    }
  }

  /** La institución **real** del docente, si tiene una. */
  private async institucionRealDelDocente(docenteId: number) {
    const vinculo = await this.prisma.docenteInstitucion.findFirst({
      where: {
        docenteId,
        activo: true,
        institucion: { tipo: 'INSTITUCION', esTemporal: false },
      },
      select: { institucionId: true },
    });
    return vinculo?.institucionId ?? null;
  }

  private dia(texto: string): Date {
    const dia = (texto ?? '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dia)) {
      throw new BadRequestException('La fecha no tiene el formato esperado.');
    }
    return new Date(`${dia}T00:00:00.000Z`);
  }

  /** Cierra las solicitudes vencidas; se llama al leer la bandeja. */
  async marcarVencidas(usuarioId: number): Promise<void> {
    const ahora = new Date();
    const vencidas = await this.prisma.solicitudColaboracion.findMany({
      where: {
        estado: { in: ESTADOS_ABIERTOS },
        expiraEn: { lte: ahora },
        OR: [
          { solicitanteUsuarioId: usuarioId },
          { asignadaAUsuarioId: usuarioId },
        ],
      },
      select: { id: true, solicitanteUsuarioId: true },
    });
    if (vencidas.length === 0) return;
    await this.prisma.solicitudColaboracion.updateMany({
      where: { id: { in: vencidas.map((fila) => fila.id) } },
      data: {
        estado: ESTADO_SOLICITUD_VENCIDA,
        resueltaEn: ahora,
        motivoRechazo: 'Nadie la respondió a tiempo.',
      },
    });
    this.logger.log(
      `Solicitudes vencidas marcadas para ${usuarioId}: ${vencidas.length}`,
    );
  }
}
