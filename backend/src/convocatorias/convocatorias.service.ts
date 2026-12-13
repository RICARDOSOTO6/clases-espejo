import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import type { Request } from 'express';
import { PrismaService } from '../prisma/prisma.service';
import { MailService } from '../mail/mail.service';
import type { Prisma } from '../../generated/prisma/client';
import {
  DocenteSolitarioService,
  type ContextoIndependiente,
} from '../docente-solitario/docente-solitario.service';
import { ClaseFormalService } from '../docente-solitario/clase-formal.service';
import { resolverUrlPublica } from '../common/url-publica';
import { esInstitucionReal, esInstitucionTemporal } from '../common/comunidad';
import { cupoAcotado, faltantes, textoDeCupo } from '../common/cupo';
import {
  normalizarSesiones,
  problemaDeSesiones,
  sesionesGuardadas,
  type SesionBorrador,
} from '../common/docente-solitario';
import {
  ESTADO_CONVOCATORIA_BORRADOR,
  ESTADO_CONVOCATORIA_CANCELADA,
  ESTADO_CONVOCATORIA_CERRADA,
  ESTADO_CONVOCATORIA_CON_POSTULACIONES,
  ESTADO_CONVOCATORIA_EMPAREJADA,
  ESTADO_CONVOCATORIA_PUBLICADA,
  ESTADO_CONVOCATORIA_VENCIDA,
  ESTADO_POSTULACION_ACEPTADA,
  ESTADO_POSTULACION_ENVIADA,
  ESTADO_POSTULACION_RECHAZADA,
  ESTADO_POSTULACION_RETIRADA,
  ESTADO_POSTULACION_VENCIDA,
  ESTADOS_ACTIVOS,
  ESTADOS_EN_TABLERO,
  MAXIMO_PUBLICACIONES_ACTIVAS,
  diasParaVencer,
  estadoVisible,
  fechaDeVencimiento,
  normalizarFiltros,
  ordenDePrisma,
  problemaDeTextoPublico,
  puedePublicarse,
  vigenciaAcotada,
} from '../common/convocatorias';
import {
  ActualizarConvocatoriaDto,
  CrearConvocatoriaDto,
  PostularDto,
} from './dto/convocatoria.dto';

/** Cómo se ve una publicación en la API. */
export interface PublicacionVista {
  id: number;
  estado: string;
  /** Cupo de docentes de la clase (fase 4). */
  docentesMaximo: number;
  /** Docentes que ya tiene: el creador y los aceptados. */
  docentesActuales: number;
  /** Lugares que quedan (0 = clase completa). */
  lugaresDisponibles: number;
  /** «Falta 1 docente», «Clase completa»… */
  textoCupo: string;
  titulo: string;
  materia: string;
  nivelEducativo: string;
  objetivo: string;
  pais: string;
  idioma: string;
  modalidad: string;
  fechaInicio: Date;
  fechaFin: Date;
  sesiones: SesionBorrador[];
  alumnosAproximados: number;
  requisitos: string;
  publicadaEn: Date | null;
  expiraEn: Date | null;
  diasParaVencer: number | null;
  cerradaEn: Date | null;
  motivoCierre: string;
  docente: {
    nombre: string;
    pais: string;
    /** Institución **real**; nula para un docente sin institución. */
    institucion: string | null;
    gradoAcademico: string;
    especialidad: string;
    presentacion: string;
  };
  postulacionesPendientes: number;
  soyElCreador: boolean;
  miPostulacion: {
    id: number;
    estado: string;
    mensaje: string;
    creadoEn: Date;
  } | null;
  /** Datos de moderación: solo se envían al creador. */
  oculta?: boolean;
  motivoOculta?: string;
  solicitudId: number | null;
  proyectoId: number | null;
  creadoEn: Date;
  actualizadoEn: Date;
  /** Postulaciones recibidas: solo en «mis publicaciones». */
  postulaciones?: PostulacionVista[];
}

export interface PostulacionVista {
  id: number;
  estado: string;
  mensaje: string;
  motivo: string;
  creadoEn: Date;
  resueltaEn: Date | null;
  docente: {
    nombre: string;
    pais: string;
    institucion: string | null;
    gradoAcademico: string;
    especialidad: string;
  };
}

/** Lo que se lee siempre de la institución del docente. */
const selectInstitucionVisible = {
  instituciones: {
    where: { activo: true },
    orderBy: { id: 'asc' },
    select: {
      institucion: { select: { nombre: true, pais: true, esTemporal: true } },
    },
  },
} satisfies Prisma.DocenteSelect;

const selectDocentePublico = {
  gradoAcademico: true,
  especialidad: true,
  presentacion: true,
  ...selectInstitucionVisible,
} satisfies Prisma.DocenteSelect;

/** Para el tablero y el detalle: las postulaciones que ve quien mira son las suyas. */
const includeTablero = (usuarioId: number) =>
  ({
    creador: {
      select: { nombres: true, apellidoPaterno: true, apellidoMaterno: true },
    },
    institucion: { select: { nombre: true, pais: true } },
    docenteCreador: { select: selectDocentePublico },
    _count: {
      select: {
        postulaciones: { where: { estado: ESTADO_POSTULACION_ENVIADA } },
      },
    },
    postulaciones: {
      where: { solicitanteUsuarioId: usuarioId },
      select: { id: true, estado: true, mensaje: true, creadoEn: true },
    },
  }) satisfies Prisma.ConvocatoriaClaseInclude;

/** Para «mis publicaciones»: todas las postulaciones recibidas. */
const includeCreador = {
  creador: {
    select: { nombres: true, apellidoPaterno: true, apellidoMaterno: true },
  },
  institucion: { select: { nombre: true, pais: true } },
  docenteCreador: { select: selectDocentePublico },
  _count: {
    select: {
      postulaciones: { where: { estado: ESTADO_POSTULACION_ENVIADA } },
    },
  },
  postulaciones: {
    orderBy: { creadoEn: 'asc' },
    select: {
      id: true,
      estado: true,
      mensaje: true,
      motivo: true,
      creadoEn: true,
      resueltaEn: true,
      solicitante: {
        select: { nombres: true, apellidoPaterno: true, apellidoMaterno: true },
      },
      docenteSolicitante: {
        select: {
          gradoAcademico: true,
          especialidad: true,
          ...selectInstitucionVisible,
        },
      },
    },
  },
} satisfies Prisma.ConvocatoriaClaseInclude;

type FilaTablero = Prisma.ConvocatoriaClaseGetPayload<{
  include: ReturnType<typeof includeTablero>;
}>;
type FilaCreador = Prisma.ConvocatoriaClaseGetPayload<{
  include: typeof includeCreador;
}>;

/**
 * «Buscar par» (fase 2): publicaciones y postulaciones.
 *
 * La publicación se ve **solo con sesión de docente** y nunca lleva datos de
 * contacto: el emparejamiento se habla con el mensaje de la postulación. La
 * clase que sale de una postulación aceptada es la misma de la fase 1, creada
 * por `ClaseFormalService`.
 */
@Injectable()
export class ConvocatoriasService {
  private readonly logger = new Logger(ConvocatoriasService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly solitario: DocenteSolitarioService,
    private readonly formal: ClaseFormalService,
    private readonly mail: MailService,
  ) {}

  // --- Tablero e historial ---

  /** El tablero: solo publicaciones vigentes, sin ocultar y sin datos privados. */
  async tablero(
    usuarioId: number,
    consulta: Record<string, unknown>,
  ): Promise<PublicacionVista[]> {
    await this.solitario.contextoDeDocente(usuarioId);
    const filtros = normalizarFiltros(consulta);
    const ahora = new Date();

    const condiciones: Prisma.ConvocatoriaClaseWhereInput[] = [];
    if (filtros.texto) {
      condiciones.push({
        OR: [
          { titulo: { contains: filtros.texto, mode: 'insensitive' } },
          { materia: { contains: filtros.texto, mode: 'insensitive' } },
          { objetivo: { contains: filtros.texto, mode: 'insensitive' } },
        ],
      });
    }
    if (filtros.pais) {
      condiciones.push({ pais: { equals: filtros.pais, mode: 'insensitive' } });
    }
    if (filtros.idioma) {
      condiciones.push({
        idioma: { equals: filtros.idioma, mode: 'insensitive' },
      });
    }
    if (filtros.nivelEducativo) {
      condiciones.push({
        nivelEducativo: {
          equals: filtros.nivelEducativo,
          mode: 'insensitive',
        },
      });
    }
    if (filtros.modalidad) {
      condiciones.push({
        modalidad: { equals: filtros.modalidad, mode: 'insensitive' },
      });
    }
    if (filtros.desde) {
      condiciones.push({ fechaInicio: { gte: this.dia(filtros.desde) } });
    }
    if (filtros.hasta) {
      condiciones.push({ fechaInicio: { lte: this.dia(filtros.hasta) } });
    }
    if (filtros.quien) {
      condiciones.push({
        OR: [
          {
            creador: {
              nombres: { contains: filtros.quien, mode: 'insensitive' },
            },
          },
          {
            creador: {
              apellidoPaterno: { contains: filtros.quien, mode: 'insensitive' },
            },
          },
          {
            institucion: {
              nombre: { contains: filtros.quien, mode: 'insensitive' },
            },
          },
        ],
      });
    }

    const filas = await this.prisma.convocatoriaClase.findMany({
      where: {
        oculta: false,
        estado: { in: ESTADOS_EN_TABLERO },
        expiraEn: { gt: ahora },
        ...(condiciones.length > 0 ? { AND: condiciones } : {}),
      },
      orderBy: ordenDePrisma(filtros.orden),
      take: 100,
      include: includeTablero(usuarioId),
    });

    const docentes = await this.docentesPorProyecto(
      filas.map((fila) => fila.proyectoId),
    );
    return filas.map((fila) => this.aVistaPublica(fila, usuarioId, docentes));
  }

  /** Las publicaciones propias, con todo su historial de postulaciones. */
  async mias(usuarioId: number): Promise<PublicacionVista[]> {
    await this.solitario.contextoDeDocente(usuarioId);

    const filas = await this.prisma.convocatoriaClase.findMany({
      where: { creadorUsuarioId: usuarioId },
      orderBy: { creadoEn: 'desc' },
      include: includeCreador,
    });

    const docentes = await this.docentesPorProyecto(
      filas.map((fila) => fila.proyectoId),
    );
    return filas.map((fila) =>
      this.aVistaDelCreador(fila, usuarioId, docentes),
    );
  }

  async obtener(usuarioId: number, id: number): Promise<PublicacionVista> {
    await this.solitario.contextoDeDocente(usuarioId);
    const fila = await this.prisma.convocatoriaClase.findUnique({
      where: { id },
      include: includeTablero(usuarioId),
    });
    if (!fila) throw new NotFoundException('Esa publicación no existe.');

    const esSuya = fila.creadorUsuarioId === usuarioId;
    // Un borrador solo lo ve quien lo escribió; una oculta, tampoco el resto.
    if (
      !esSuya &&
      (fila.estado === ESTADO_CONVOCATORIA_BORRADOR || fila.oculta)
    ) {
      throw new NotFoundException('Esa publicación no existe.');
    }

    const docentes = await this.docentesPorProyecto([fila.proyectoId]);
    return this.aVistaPublica(fila, usuarioId, docentes);
  }

  // --- Publicaciones: ciclo de vida ---

  async crear(
    usuarioId: number,
    dto: CrearConvocatoriaDto,
  ): Promise<PublicacionVista> {
    const identidad = await this.identidadDePublicacion(
      usuarioId,
      dto.docenteInstitucionId,
    );
    this.exigirDatosValidos(dto);

    const activas = await this.prisma.convocatoriaClase.count({
      where: {
        docenteCreadorId: identidad.contexto.docenteId,
        estado: { in: ESTADOS_ACTIVOS },
        oculta: false,
        expiraEn: { gt: new Date() },
      },
    });
    if (activas >= MAXIMO_PUBLICACIONES_ACTIVAS) {
      throw new ConflictException(
        `Ya tienes ${MAXIMO_PUBLICACIONES_ACTIVAS} publicaciones activas. Cierra una antes de publicar otra.`,
      );
    }

    const fila = await this.prisma.convocatoriaClase.create({
      data: {
        docenteCreadorId: identidad.contexto.docenteId,
        creadorUsuarioId: usuarioId,
        // La institución técnica nunca se publica: sin institución real, nula.
        institucionId: identidad.institucionId,
        titulo: dto.titulo.trim(),
        materia: dto.materia.trim(),
        nivelEducativo: dto.nivelEducativo.trim(),
        objetivo: dto.objetivo.trim(),
        pais: dto.pais.trim(),
        idioma: (dto.idioma ?? '').trim(),
        modalidad: (dto.modalidad ?? '').trim(),
        fechaInicio: this.dia(this.textoDeDia(dto.fechaInicio)),
        fechaFin: this.dia(this.textoDeDia(dto.fechaFin)),
        sesionesJson: this.sesionesJson(dto.sesiones),
        alumnosAproximados: dto.alumnosAproximados ?? 0,
        requisitos: (dto.requisitos ?? '').trim(),
        estado: ESTADO_CONVOCATORIA_BORRADOR,
        // Cupo de la fase 4: sin dato, la clase es de dos como siempre.
        docentesMaximo: cupoAcotado(dto.docentesMaximo),
      },
      include: includeCreador,
    });

    return this.aVistaDelCreador(fila, usuarioId);
  }

  async actualizar(
    usuarioId: number,
    id: number,
    dto: ActualizarConvocatoriaDto,
  ): Promise<PublicacionVista> {
    const fila = await this.exigirPropia(usuarioId, id);
    if (fila.estado !== ESTADO_CONVOCATORIA_BORRADOR) {
      throw new ConflictException(
        'Solo se puede editar mientras está en borrador. Ciérrala y vuelve a publicar si necesitas cambiar algo.',
      );
    }

    const sesiones =
      dto.sesiones === undefined
        ? sesionesGuardadas(fila.sesionesJson)
        : normalizarSesiones(dto.sesiones);
    this.exigirDatosValidos({
      objetivo: dto.objetivo ?? fila.objetivo,
      requisitos: dto.requisitos ?? fila.requisitos,
      fechaInicio: dto.fechaInicio ?? this.textoDeDia(fila.fechaInicio),
      fechaFin: dto.fechaFin ?? this.textoDeDia(fila.fechaFin),
      sesiones,
    });

    const fechaInicio =
      dto.fechaInicio !== undefined
        ? this.dia(this.textoDeDia(dto.fechaInicio))
        : fila.fechaInicio;
    const fechaFin =
      dto.fechaFin !== undefined
        ? this.dia(this.textoDeDia(dto.fechaFin))
        : fila.fechaFin;

    const actualizada = await this.prisma.convocatoriaClase.update({
      where: { id },
      data: {
        ...(dto.titulo != null ? { titulo: dto.titulo.trim() } : {}),
        ...(dto.materia != null ? { materia: dto.materia.trim() } : {}),
        ...(dto.nivelEducativo != null
          ? { nivelEducativo: dto.nivelEducativo.trim() }
          : {}),
        ...(dto.objetivo != null ? { objetivo: dto.objetivo.trim() } : {}),
        ...(dto.pais != null ? { pais: dto.pais.trim() } : {}),
        ...(dto.idioma != null ? { idioma: dto.idioma.trim() } : {}),
        ...(dto.modalidad != null ? { modalidad: dto.modalidad.trim() } : {}),
        fechaInicio,
        fechaFin,
        ...(dto.alumnosAproximados != null
          ? { alumnosAproximados: dto.alumnosAproximados }
          : {}),
        ...(dto.requisitos != null
          ? { requisitos: dto.requisitos.trim() }
          : {}),
        ...(dto.sesiones !== undefined
          ? { sesionesJson: this.sesionesJson(dto.sesiones) }
          : {}),
        ...(dto.docentesMaximo !== undefined
          ? { docentesMaximo: cupoAcotado(dto.docentesMaximo) }
          : {}),
      },
      include: includeCreador,
    });

    return this.aVistaDelCreador(actualizada, usuarioId);
  }

  /** Publica (o vuelve a publicar) y calcula la fecha de vencimiento. */
  async publicar(
    usuarioId: number,
    id: number,
    vigenciaDias?: number,
  ): Promise<PublicacionVista> {
    const fila = await this.exigirPropia(usuarioId, id);
    if (!puedePublicarse(fila)) {
      throw new ConflictException(
        'Esa publicación ya está en el tablero o ya tiene clase. Ciérrala antes de publicar otra cosa.',
      );
    }

    const sesiones = sesionesGuardadas(fila.sesionesJson);
    const problema = problemaDeSesiones(sesiones);
    if (problema) {
      throw new BadRequestException(
        `${problema} Corrige las sesiones antes de publicar.`,
      );
    }

    const ahora = new Date();
    const publicada = await this.prisma.convocatoriaClase.update({
      where: { id },
      data: {
        estado: ESTADO_CONVOCATORIA_PUBLICADA,
        publicadaEn: ahora,
        expiraEn: fechaDeVencimiento(vigenciaAcotada(vigenciaDias), ahora),
        // Republicar es empezar de nuevo: se limpia el cierre anterior y la
        // ocultación que hubiera puesto la CACE (vuelve a pasar por moderación).
        cerradaEn: null,
        motivoCierre: '',
        oculta: false,
        ocultaEn: null,
        ocultaPorUsuarioId: null,
        motivoOculta: '',
      },
      include: includeCreador,
    });

    const docentes = await this.docentesPorProyecto([publicada.proyectoId]);
    return this.aVistaDelCreador(publicada, usuarioId, docentes);
  }

  /** Cierra la publicación sin aceptar a nadie. */
  async cerrar(
    usuarioId: number,
    id: number,
    motivo = '',
  ): Promise<PublicacionVista> {
    const fila = await this.exigirPropia(usuarioId, id);
    if (!ESTADOS_EN_TABLERO.includes(estadoVisible(fila))) {
      throw new ConflictException('Esa publicación ya no está abierta.');
    }

    const ahora = new Date();
    await this.prisma.$transaction(async (tx) => {
      await tx.convocatoriaClase.update({
        where: { id },
        data: {
          estado: ESTADO_CONVOCATORIA_CERRADA,
          cerradaEn: ahora,
          motivoCierre: motivo.trim(),
        },
      });
      // Las postulaciones que esperaban decisión quedan sin efecto, pero no se
      // borran: son historial y la CACE las audita.
      await tx.postulacionConvocatoria.updateMany({
        where: { convocatoriaId: id, estado: ESTADO_POSTULACION_ENVIADA },
        data: {
          estado: ESTADO_POSTULACION_VENCIDA,
          resueltaEn: ahora,
          motivo: 'La publicación se cerró sin elegir a nadie.',
        },
      });
    });

    const actualizada = await this.prisma.convocatoriaClase.findUniqueOrThrow({
      where: { id },
      include: includeCreador,
    });
    const docentes = await this.docentesPorProyecto([actualizada.proyectoId]);
    return this.aVistaDelCreador(actualizada, usuarioId, docentes);
  }

  /**
   * Cancelar: un borrador se borra; una publicación abierta queda CANCELADA (no
   * se borra, para no perder el historial) y sus postulaciones, sin efecto.
   */
  async cancelar(usuarioId: number, id: number): Promise<{ mensaje: string }> {
    const fila = await this.exigirPropia(usuarioId, id);

    if (fila.estado === ESTADO_CONVOCATORIA_BORRADOR) {
      await this.prisma.convocatoriaClase.delete({ where: { id } });
      return { mensaje: 'Borrador eliminado.' };
    }
    if (!ESTADOS_EN_TABLERO.includes(estadoVisible(fila))) {
      throw new ConflictException(
        'Esa publicación ya está cerrada o tiene clase: no se puede cancelar.',
      );
    }

    const ahora = new Date();
    await this.prisma.$transaction(async (tx) => {
      await tx.convocatoriaClase.update({
        where: { id },
        data: {
          estado: ESTADO_CONVOCATORIA_CANCELADA,
          cerradaEn: ahora,
          motivoCierre: 'Cancelada por quien la publicó.',
        },
      });
      await tx.postulacionConvocatoria.updateMany({
        where: { convocatoriaId: id, estado: ESTADO_POSTULACION_ENVIADA },
        data: {
          estado: ESTADO_POSTULACION_VENCIDA,
          resueltaEn: ahora,
          motivo: 'La publicación se canceló.',
        },
      });
    });

    return { mensaje: 'Publicación cancelada: ya no aparece en el tablero.' };
  }

  // --- Postulaciones ---

  async postular(
    usuarioId: number,
    id: number,
    dto: PostularDto,
    peticion?: Request,
  ): Promise<PublicacionVista> {
    const contexto = await this.contextoDeAfiliacion(
      usuarioId,
      dto.docenteInstitucionId,
    );
    const fila = await this.prisma.convocatoriaClase.findUnique({
      where: { id },
    });
    if (!fila) throw new NotFoundException('Esa publicación no existe.');

    if (fila.creadorUsuarioId === usuarioId) {
      throw new BadRequestException(
        'No puedes postularte a tu propia publicación: comparte el enlace o espera a que alguien se interese.',
      );
    }
    if (!ESTADOS_EN_TABLERO.includes(estadoVisible(fila)) || fila.oculta) {
      throw new ConflictException(
        'Esa publicación ya no recibe postulaciones.',
      );
    }

    const mensaje = (dto.mensaje ?? '').trim();
    const problema = problemaDeTextoPublico(mensaje);
    if (problema) throw new BadRequestException(problema);

    const yaPostulado = await this.prisma.postulacionConvocatoria.findUnique({
      where: {
        convocatoriaId_docenteSolicitanteId: {
          convocatoriaId: id,
          docenteSolicitanteId: contexto.docenteId,
        },
      },
      select: { id: true },
    });
    if (yaPostulado) {
      throw new ConflictException(
        'Ya te postulaste a esta publicación: espera la respuesta.',
      );
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.postulacionConvocatoria.create({
        data: {
          convocatoriaId: id,
          docenteSolicitanteId: contexto.docenteId,
          solicitanteUsuarioId: usuarioId,
          docenteInstitucionId: contexto.docenteInstitucionId,
          mensaje,
          estado: ESTADO_POSTULACION_ENVIADA,
        },
      });
      // La publicación pasa a «con postulaciones» en cuanto recibe la primera.
      await tx.convocatoriaClase.updateMany({
        where: { id, estado: ESTADO_CONVOCATORIA_PUBLICADA },
        data: { estado: ESTADO_CONVOCATORIA_CON_POSTULACIONES },
      });
    });

    await this.avisarAlPublicador(fila, contexto, mensaje, peticion);
    return this.obtener(usuarioId, id);
  }

  /** Las postulaciones recibidas: solo el publicador las ve. */
  async postulaciones(
    usuarioId: number,
    id: number,
  ): Promise<PostulacionVista[]> {
    await this.exigirPropia(usuarioId, id);
    return this.postulacionesDe(id);
  }

  /**
   * Acepta una postulación: crea la clase con los dos docentes y cierra la
   * publicación. Las demás postulaciones pendientes quedan rechazadas.
   */
  async aceptar(
    usuarioId: number,
    id: number,
    postulacionId: number,
    peticion?: Request,
  ): Promise<{
    proyectoId: number;
    docentes: number;
    docentesMaximo: number;
    faltan: number;
    publicacionAbierta: boolean;
    mensaje: string;
  }> {
    const fila = await this.exigirPropia(usuarioId, id);
    if (!ESTADOS_EN_TABLERO.includes(estadoVisible(fila)) || fila.oculta) {
      throw new ConflictException(
        'Esa publicación ya no admite postulaciones: no se puede aceptar a nadie.',
      );
    }

    const postulacion = await this.prisma.postulacionConvocatoria.findFirst({
      where: { id: postulacionId, convocatoriaId: id },
      include: {
        solicitante: { select: { correo: true } },
        docenteInstitucion: { select: { id: true, institucionId: true } },
      },
    });
    if (!postulacion) {
      throw new NotFoundException('Esa postulación no existe.');
    }
    if (postulacion.estado !== ESTADO_POSTULACION_ENVIADA) {
      throw new ConflictException(
        'Esa postulación ya está resuelta: solo se puede aceptar una que esté esperando.',
      );
    }

    // La institución con la que se publicó manda (nula = docente sin
    // institución, que trabaja con la técnica temporal).
    const creador = await this.solitario.contextoDeDocente(
      fila.creadorUsuarioId,
      { institucionId: fila.institucionId },
    );
    let solicitante: ContextoIndependiente;
    try {
      solicitante = await this.contextoDeAfiliacion(
        postulacion.solicitanteUsuarioId,
        postulacion.docenteInstitucionId ?? undefined,
      );
    } catch {
      throw new ConflictException(
        'La cuenta de esa persona ya no está activa o no tiene el correo confirmado: no se puede crear la clase.',
      );
    }

    const ahora = new Date();
    const cupo = fila.docentesMaximo;
    const proyectoId = await this.prisma.$transaction(async (tx) => {
      // Reclamo atómico: ni dos aceptaciones ni una aceptación sobre una
      // publicación que se venció mientras se leía.
      const reclamada = await tx.postulacionConvocatoria.updateMany({
        where: { id: postulacionId, estado: ESTADO_POSTULACION_ENVIADA },
        data: {
          estado: ESTADO_POSTULACION_ACEPTADA,
          resueltaEn: ahora,
          motivo: '',
        },
      });
      if (reclamada.count === 0) {
        throw new ConflictException(
          'Esa postulación ya se había resuelto: vuelve a abrir la publicación.',
        );
      }

      // La publicación tiene que seguir admitiendo docentes.
      const abierta = await tx.convocatoriaClase.findFirst({
        where: {
          id,
          estado: { in: ESTADOS_EN_TABLERO },
          oculta: false,
          expiraEn: { gt: ahora },
        },
        select: { id: true },
      });
      if (!abierta) {
        throw new ConflictException(
          'La publicación ya no está abierta: no se puede aceptar a nadie.',
        );
      }

      let proyecto: number;
      if (fila.proyectoId != null) {
        // La clase ya existe: el docente aceptado se suma a ella (fase 4).
        await this.formal.sumarDocente(tx, {
          proyectoId: fila.proyectoId,
          docente: solicitante,
          materia: fila.materia,
          cupo,
        });
        proyecto = fila.proyectoId;
      } else {
        const clase = await this.formal.crearClaseFormal(tx, {
          creador,
          invitado: solicitante,
          materia: fila.materia,
          titulo: fila.titulo,
          objetivo: fila.objetivo,
          fechaInicio: fila.fechaInicio,
          fechaFin: fila.fechaFin,
          // El enlace va por sesión en las sesiones del borrador; la publicación
          // no guarda uno aparte.
          enlaceVirtual: '',
          sesiones: sesionesGuardadas(fila.sesionesJson),
        });
        proyecto = clase.proyectoId;

        await tx.convocatoriaClase.update({
          where: { id },
          data: {
            solicitudId: clase.solicitudId,
            proyectoId: clase.proyectoId,
          },
        });
      }

      // ¿Se llenó el cupo con esta aceptación?
      const docentes = await tx.proyectoDocente.count({
        where: { proyectoId: proyecto },
      });
      if (docentes >= cupo) {
        // Cupo completo: la publicación se cierra y las que esperaban quedan
        // sin efecto (no se borran: son historial).
        await tx.convocatoriaClase.update({
          where: { id },
          data: {
            estado: ESTADO_CONVOCATORIA_EMPAREJADA,
            cerradaEn: ahora,
            motivoCierre: 'Se completó el cupo de docentes.',
          },
        });
        await tx.postulacionConvocatoria.updateMany({
          where: { convocatoriaId: id, estado: ESTADO_POSTULACION_ENVIADA },
          data: {
            estado: ESTADO_POSTULACION_RECHAZADA,
            resueltaEn: ahora,
            motivo: 'Se completó el cupo de docentes.',
          },
        });
      } else {
        // Todavía quedan lugares: la publicación sigue abierta y las
        // postulaciones que esperan siguen esperando.
        await tx.convocatoriaClase.update({
          where: { id },
          data: {
            estado: ESTADO_CONVOCATORIA_PUBLICADA,
            motivoCierre: '',
          },
        });
      }

      return proyecto;
    });

    await this.avisarAceptacion(fila, postulacion, proyectoId, peticion);

    const docentes = await this.prisma.proyectoDocente.count({
      where: { proyectoId },
    });

    return {
      proyectoId,
      docentes,
      docentesMaximo: cupo,
      faltan: faltantes(cupo, docentes),
      // Con cupo completo la publicación se cerró; si no, sigue abierta y el
      // creador puede aceptar a más gente.
      publicacionAbierta: docentes < cupo,
      mensaje:
        docentes >= cupo
          ? 'Aceptaste la postulación: la clase tiene ya todos sus docentes y la publicación se cerró.'
          : `Aceptaste la postulación. A la clase le ${faltantes(cupo, docentes) === 1 ? 'falta 1 docente' : `faltan ${faltantes(cupo, docentes)} docentes`}: puedes aceptar más postulaciones.`,
    };
  }

  async rechazar(
    usuarioId: number,
    id: number,
    postulacionId: number,
    motivo = '',
    peticion?: Request,
  ): Promise<{ mensaje: string }> {
    const fila = await this.exigirPropia(usuarioId, id);
    const postulacion = await this.prisma.postulacionConvocatoria.findFirst({
      where: { id: postulacionId, convocatoriaId: id },
      include: {
        solicitante: { select: { correo: true } },
        docenteInstitucion: { select: { id: true, institucionId: true } },
      },
    });
    if (!postulacion) {
      throw new NotFoundException('Esa postulación no existe.');
    }
    if (postulacion.estado !== ESTADO_POSTULACION_ENVIADA) {
      throw new ConflictException('Esa postulación ya está resuelta.');
    }

    const ahora = new Date();
    await this.prisma.$transaction(async (tx) => {
      await tx.postulacionConvocatoria.update({
        where: { id: postulacionId },
        data: {
          estado: ESTADO_POSTULACION_RECHAZADA,
          resueltaEn: ahora,
          motivo: motivo.trim(),
        },
      });
      await this.recalcularEstado(tx, id, ahora);
    });

    if (postulacion.solicitante?.correo) {
      try {
        await this.mail.sendPostulacionRechazada(
          postulacion.solicitante.correo,
          {
            titulo: fila.titulo,
            motivo: motivo.trim(),
            urlPublica: resolverUrlPublica(peticion),
          },
        );
      } catch (error) {
        this.logger.warn(
          `No se pudo avisar del rechazo de la postulación ${postulacionId}: ${this.mensajeDe(error)}`,
        );
      }
    }

    return { mensaje: 'Postulación rechazada: la persona recibió el aviso.' };
  }

  /** El interesado retira su postulación mientras espera. */
  async retirar(
    usuarioId: number,
    id: number,
    postulacionId: number,
  ): Promise<{ mensaje: string }> {
    const postulacion = await this.prisma.postulacionConvocatoria.findFirst({
      where: {
        id: postulacionId,
        convocatoriaId: id,
        solicitanteUsuarioId: usuarioId,
      },
    });
    if (!postulacion) {
      throw new NotFoundException('Esa postulación no existe.');
    }
    if (postulacion.estado !== ESTADO_POSTULACION_ENVIADA) {
      throw new ConflictException(
        'Solo se puede retirar una postulación que siga esperando respuesta.',
      );
    }

    const ahora = new Date();
    await this.prisma.$transaction(async (tx) => {
      await tx.postulacionConvocatoria.update({
        where: { id: postulacionId },
        data: {
          estado: ESTADO_POSTULACION_RETIRADA,
          resueltaEn: ahora,
          motivo: 'La retiró quien se postuló.',
        },
      });
      await this.recalcularEstado(tx, id, ahora);
    });

    return { mensaje: 'Postulación retirada.' };
  }

  // --- Moderación (CACE) ---

  /** Todas las publicaciones, también las ocultas y las vencidas. */
  async listarParaLaCace(consulta: Record<string, unknown>) {
    const estado =
      typeof consulta['estado'] === 'string' ? consulta['estado'].trim() : '';
    const texto =
      typeof consulta['texto'] === 'string' ? consulta['texto'].trim() : '';

    const filas = await this.prisma.convocatoriaClase.findMany({
      where: {
        ...(estado ? { estado } : {}),
        ...(texto
          ? {
              OR: [
                { titulo: { contains: texto, mode: 'insensitive' } },
                { materia: { contains: texto, mode: 'insensitive' } },
                {
                  creador: { correo: { contains: texto, mode: 'insensitive' } },
                },
              ],
            }
          : {}),
      },
      orderBy: { creadoEn: 'desc' },
      take: 200,
      include: {
        creador: {
          select: {
            id: true,
            nombres: true,
            apellidoPaterno: true,
            apellidoMaterno: true,
            correo: true,
            activo: true,
          },
        },
        institucion: { select: { id: true, nombre: true } },
        _count: { select: { postulaciones: true } },
        postulaciones: {
          orderBy: { creadoEn: 'asc' },
          select: {
            id: true,
            estado: true,
            mensaje: true,
            motivo: true,
            creadoEn: true,
            resueltaEn: true,
            solicitante: {
              select: {
                id: true,
                nombres: true,
                apellidoPaterno: true,
                correo: true,
              },
            },
          },
        },
      },
    });

    return filas.map((fila) => ({
      id: fila.id,
      estado: estadoVisible(fila),
      titulo: fila.titulo,
      materia: fila.materia,
      pais: fila.pais,
      publicadaEn: fila.publicadaEn,
      expiraEn: fila.expiraEn,
      cerradaEn: fila.cerradaEn,
      motivoCierre: fila.motivoCierre,
      oculta: fila.oculta,
      motivoOculta: fila.motivoOculta,
      ocultaEn: fila.ocultaEn,
      proyectoId: fila.proyectoId,
      creadoEn: fila.creadoEn,
      docente: {
        id: fila.creador.id,
        nombre: [
          fila.creador.nombres,
          fila.creador.apellidoPaterno,
          fila.creador.apellidoMaterno,
        ]
          .filter(Boolean)
          .join(' '),
        correo: fila.creador.correo,
        activo: fila.creador.activo,
        institucion: fila.institucion?.nombre ?? null,
      },
      postulaciones: fila.postulaciones.map((p) => ({
        id: p.id,
        estado: p.estado,
        mensaje: p.mensaje,
        motivo: p.motivo,
        creadoEn: p.creadoEn,
        resueltaEn: p.resueltaEn,
        docente: {
          id: p.solicitante.id,
          nombre: [p.solicitante.nombres, p.solicitante.apellidoPaterno]
            .filter(Boolean)
            .join(' '),
          correo: p.solicitante.correo,
        },
      })),
      totalPostulaciones: fila._count.postulaciones,
    }));
  }

  /** Oculta una publicación por abuso: sale del tablero y queda el motivo. */
  async ocultar(caceUsuarioId: number, id: number, motivo: string) {
    const fila = await this.prisma.convocatoriaClase.findUnique({
      where: { id },
    });
    if (!fila) throw new NotFoundException('Esa publicación no existe.');
    if (!ESTADOS_EN_TABLERO.includes(estadoVisible(fila))) {
      throw new ConflictException(
        'Solo se pueden ocultar publicaciones abiertas (publicadas o con postulaciones).',
      );
    }
    if (!motivo.trim()) {
      throw new BadRequestException(
        'Para ocultar una publicación hace falta el motivo: queda en la auditoría.',
      );
    }

    await this.prisma.convocatoriaClase.update({
      where: { id },
      data: {
        oculta: true,
        ocultaEn: new Date(),
        ocultaPorUsuarioId: caceUsuarioId,
        motivoOculta: motivo.trim(),
      },
    });

    return { mensaje: 'Publicación oculta: ya no aparece en el tablero.' };
  }

  /** Cierra una publicación desde la CACE, con motivo y rastro de quién. */
  async cerrarDesdeLaCace(caceUsuarioId: number, id: number, motivo: string) {
    const fila = await this.prisma.convocatoriaClase.findUnique({
      where: { id },
    });
    if (!fila) throw new NotFoundException('Esa publicación no existe.');
    if (!ESTADOS_EN_TABLERO.includes(estadoVisible(fila))) {
      throw new ConflictException('Esa publicación ya no está abierta.');
    }
    if (!motivo.trim()) {
      throw new BadRequestException(
        'Para cerrar una publicación hace falta el motivo: queda en la auditoría.',
      );
    }

    const ahora = new Date();
    await this.prisma.$transaction(async (tx) => {
      await tx.convocatoriaClase.update({
        where: { id },
        data: {
          estado: ESTADO_CONVOCATORIA_CERRADA,
          cerradaEn: ahora,
          // Queda quién lo hizo y por qué: la moderación también se audita.
          motivoCierre: `CACE: ${motivo.trim()}`,
          ocultaPorUsuarioId: caceUsuarioId,
        },
      });
      await tx.postulacionConvocatoria.updateMany({
        where: { convocatoriaId: id, estado: ESTADO_POSTULACION_ENVIADA },
        data: {
          estado: ESTADO_POSTULACION_VENCIDA,
          resueltaEn: ahora,
          motivo: 'La CACE cerró la publicación.',
        },
      });
    });

    return { mensaje: 'Publicación cerrada por la CACE.' };
  }

  // --- Apoyo ---

  /**
   * Identidad con la que se publica: la institución **real** si la persona
   * tiene una; si no, nula (su institución técnica se resuelve al crear la
   * clase y no se publica nunca).
   */
  /**
   * Resuelve la afiliación con la que actúa el docente. Sin elección mantiene
   * el comportamiento histórico (la primera activa).
   */
  private async contextoDeAfiliacion(
    usuarioId: number,
    docenteInstitucionId?: number,
  ): Promise<ContextoIndependiente> {
    if (docenteInstitucionId == null) {
      return this.solitario.contextoDeDocente(usuarioId);
    }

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
    return this.solitario.contextoDeDocente(usuarioId, {
      institucionId: afiliacion.institucionId,
    });
  }

  private async identidadDePublicacion(
    usuarioId: number,
    docenteInstitucionId?: number,
  ) {
    let institucionElegida: number | undefined;
    if (docenteInstitucionId != null) {
      const elegida = await this.prisma.docenteInstitucion.findFirst({
        where: {
          id: docenteInstitucionId,
          activo: true,
          docente: { usuarioId },
        },
        select: { institucionId: true },
      });
      if (!elegida) {
        throw new BadRequestException(
          'La afiliación elegida no existe, no está activa o no pertenece a tu cuenta.',
        );
      }
      institucionElegida = elegida.institucionId;
    }

    const contexto = await this.solitario.contextoDeDocente(
      usuarioId,
      institucionElegida !== undefined
        ? { institucionId: institucionElegida }
        : undefined,
    );
    const vinculos = await this.prisma.docenteInstitucion.findMany({
      where: { docenteId: contexto.docenteId, activo: true },
      orderBy: { id: 'asc' },
      select: {
        institucionId: true,
        institucion: {
          select: { nombre: true, pais: true, esTemporal: true, tipo: true },
        },
      },
    });

    const seleccionada =
      institucionElegida !== undefined
        ? vinculos.find((v) => v.institucionId === institucionElegida)
        : undefined;
    const real =
      (seleccionada && esInstitucionReal(seleccionada.institucion)
        ? seleccionada
        : null) ??
      vinculos.find((v) => esInstitucionReal(v.institucion)) ??
      null;
    const temporal =
      vinculos.find((v) => esInstitucionTemporal(v.institucion)) ?? null;

    return {
      contexto,
      real,
      temporal,
      institucionId: real?.institucionId ?? null,
      pais: real?.institucion.pais ?? temporal?.institucion.pais ?? '',
    };
  }

  private async exigirPropia(usuarioId: number, id: number) {
    await this.solitario.contextoDeDocente(usuarioId);
    const fila = await this.prisma.convocatoriaClase.findUnique({
      where: { id },
    });
    if (!fila) throw new NotFoundException('Esa publicación no existe.');
    if (fila.creadorUsuarioId !== usuarioId) {
      throw new ForbiddenException(
        'Solo quien publicó la clase puede hacer esto.',
      );
    }
    return fila;
  }

  private async postulacionesDe(id: number): Promise<PostulacionVista[]> {
    const filas = await this.prisma.postulacionConvocatoria.findMany({
      where: { convocatoriaId: id },
      orderBy: { creadoEn: 'asc' },
      include: {
        docenteSolicitante: {
          select: {
            gradoAcademico: true,
            especialidad: true,
            ...selectInstitucionVisible,
          },
        },
        solicitante: {
          select: {
            nombres: true,
            apellidoPaterno: true,
            apellidoMaterno: true,
          },
        },
      },
    });

    return filas.map((fila) => {
      const docente = fila.docenteSolicitante;
      const real = docente.instituciones.find((v) =>
        esInstitucionReal(v.institucion),
      );
      const temporal = docente.instituciones.find((v) =>
        esInstitucionTemporal(v.institucion),
      );
      return {
        id: fila.id,
        estado: fila.estado,
        mensaje: fila.mensaje,
        motivo: fila.motivo,
        creadoEn: fila.creadoEn,
        resueltaEn: fila.resueltaEn,
        docente: {
          nombre: [
            fila.solicitante.nombres,
            fila.solicitante.apellidoPaterno,
            fila.solicitante.apellidoMaterno,
          ]
            .filter(Boolean)
            .join(' '),
          // Solo la institución real es pública; el nombre de la técnica no.
          pais: real?.institucion.pais ?? temporal?.institucion.pais ?? '',
          institucion: real?.institucion.nombre ?? null,
          gradoAcademico: docente.gradoAcademico,
          especialidad: docente.especialidad,
        },
      };
    });
  }

  /** Si no quedan postulaciones esperando, la publicación vuelve a PUBLICADA. */
  private async recalcularEstado(
    tx: Prisma.TransactionClient,
    id: number,
    ahora: Date,
  ) {
    const pendientes = await tx.postulacionConvocatoria.count({
      where: { convocatoriaId: id, estado: ESTADO_POSTULACION_ENVIADA },
    });
    const fila = await tx.convocatoriaClase.findUnique({
      where: { id },
      select: { estado: true, expiraEn: true },
    });
    if (!fila) return;
    if (
      pendientes === 0 &&
      fila.estado === ESTADO_CONVOCATORIA_CON_POSTULACIONES
    ) {
      // Si mientras tanto venció, se queda vencida: no se resucita sola.
      const vencida = fila.expiraEn != null && fila.expiraEn <= ahora;
      await tx.convocatoriaClase.update({
        where: { id },
        data: {
          estado: vencida
            ? ESTADO_CONVOCATORIA_VENCIDA
            : ESTADO_CONVOCATORIA_PUBLICADA,
        },
      });
    }
  }

  /**
   * Cuántos docentes tiene cada proyecto, en una sola consulta.
   *
   * El cupo no se guarda como estado: se cuenta de los docentes de la clase
   * cada vez que se lee (fase 4).
   */
  private async docentesPorProyecto(
    ids: (number | null)[],
  ): Promise<Map<number, number>> {
    const limpios = [...new Set(ids.filter((id): id is number => id != null))];
    if (limpios.length === 0) return new Map();
    const filas = await this.prisma.proyectoDocente.findMany({
      where: { proyectoId: { in: limpios } },
      select: { proyectoId: true },
    });
    const mapa = new Map<number, number>();
    for (const fila of filas) {
      mapa.set(fila.proyectoId, (mapa.get(fila.proyectoId) ?? 0) + 1);
    }
    return mapa;
  }

  /** La vista de una publicación para el tablero y el detalle. */
  private aVistaPublica(
    fila: FilaTablero,
    usuarioId: number,
    docentes: Map<number, number> = new Map(),
  ): PublicacionVista {
    const base = this.base(fila, usuarioId, docentes);
    const propia = fila.postulaciones[0];
    return {
      ...base,
      miPostulacion: propia
        ? {
            id: propia.id,
            estado: propia.estado,
            mensaje: propia.mensaje,
            creadoEn: propia.creadoEn,
          }
        : null,
    };
  }

  /** La vista de una publicación propia, con sus postulaciones y la moderación. */
  private aVistaDelCreador(
    fila: FilaCreador,
    usuarioId: number,
    docentes: Map<number, number> = new Map(),
  ): PublicacionVista {
    const base = this.base(fila, usuarioId, docentes);
    return {
      ...base,
      miPostulacion: null,
      oculta: fila.oculta,
      motivoOculta: fila.motivoOculta,
      postulaciones: fila.postulaciones.map((p) => {
        const docente = p.docenteSolicitante;
        const real = docente.instituciones.find((v) =>
          esInstitucionReal(v.institucion),
        );
        const temporal = docente.instituciones.find((v) =>
          esInstitucionTemporal(v.institucion),
        );
        return {
          id: p.id,
          estado: p.estado,
          mensaje: p.mensaje,
          motivo: p.motivo,
          creadoEn: p.creadoEn,
          resueltaEn: p.resueltaEn,
          docente: {
            nombre: [
              p.solicitante.nombres,
              p.solicitante.apellidoPaterno,
              p.solicitante.apellidoMaterno,
            ]
              .filter(Boolean)
              .join(' '),
            pais: real?.institucion.pais ?? temporal?.institucion.pais ?? '',
            institucion: real?.institucion.nombre ?? null,
            gradoAcademico: docente.gradoAcademico,
            especialidad: docente.especialidad,
          },
        };
      }),
    };
  }

  private base(
    fila: FilaTablero | FilaCreador,
    usuarioId: number,
    docentes: Map<number, number> = new Map(),
  ): PublicacionVista {
    const docente = fila.docenteCreador;
    const real = fila.institucion;
    const temporal = docente.instituciones.find((v) =>
      esInstitucionTemporal(v.institucion),
    );
    // Docentes de la clase: el creador siempre cuenta; los aceptados se cuentan
    // por los docentes del proyecto (fase 4).
    const cupo = cupoAcotado(fila.docentesMaximo);
    const aceptados = fila.proyectoId
      ? (docentes.get(fila.proyectoId) ?? 1)
      : 1;
    const docentesActuales = Math.max(1, aceptados);

    return {
      id: fila.id,
      estado: estadoVisible(fila),
      // --- Cupo (fase 4) ---
      docentesMaximo: cupo,
      docentesActuales,
      lugaresDisponibles: faltantes(cupo, docentesActuales),
      textoCupo: textoDeCupo(cupo, docentesActuales),
      titulo: fila.titulo,
      materia: fila.materia,
      nivelEducativo: fila.nivelEducativo,
      objetivo: fila.objetivo,
      pais: fila.pais,
      idioma: fila.idioma,
      modalidad: fila.modalidad,
      fechaInicio: fila.fechaInicio,
      fechaFin: fila.fechaFin,
      sesiones: sesionesGuardadas(fila.sesionesJson),
      alumnosAproximados: fila.alumnosAproximados,
      requisitos: fila.requisitos,
      publicadaEn: fila.publicadaEn,
      expiraEn: fila.expiraEn,
      diasParaVencer: diasParaVencer(fila.expiraEn),
      cerradaEn: fila.cerradaEn,
      motivoCierre: fila.motivoCierre,
      docente: {
        nombre: [
          fila.creador.nombres,
          fila.creador.apellidoPaterno,
          fila.creador.apellidoMaterno,
        ]
          .filter(Boolean)
          .join(' '),
        // País del docente: el de su institución real o, sin ella, el de la
        // técnica (cuyo nombre no se publica nunca).
        pais: real?.pais ?? temporal?.institucion.pais ?? '',
        institucion: real?.nombre ?? null,
        gradoAcademico: docente.gradoAcademico,
        especialidad: docente.especialidad,
        presentacion: docente.presentacion,
      },
      postulacionesPendientes: fila._count.postulaciones,
      soyElCreador: fila.creadorUsuarioId === usuarioId,
      miPostulacion: null,
      solicitudId: fila.solicitudId,
      proyectoId: fila.proyectoId,
      creadoEn: fila.creadoEn,
      actualizadoEn: fila.actualizadoEn,
    };
  }

  /** Reglas de los textos y las fechas de la publicación. */
  private exigirDatosValidos(dto: {
    objetivo?: string;
    requisitos?: string;
    fechaInicio?: string;
    fechaFin?: string;
    sesiones?: unknown;
  }) {
    for (const texto of [dto.objetivo, dto.requisitos]) {
      if (!texto) continue;
      const problema = problemaDeTextoPublico(texto);
      if (problema) throw new BadRequestException(problema);
    }

    if (dto.fechaInicio && dto.fechaFin) {
      const inicio = this.textoDeDia(dto.fechaInicio);
      const fin = this.textoDeDia(dto.fechaFin);
      if (fin < inicio) {
        throw new BadRequestException(
          'La fecha de fin no puede ser anterior a la de inicio.',
        );
      }
    }

    if (dto.sesiones !== undefined) {
      const problema = problemaDeSesiones(normalizarSesiones(dto.sesiones));
      if (problema) throw new BadRequestException(problema);
    }
  }

  private sesionesJson(sesiones: unknown): Prisma.InputJsonValue {
    return normalizarSesiones(sesiones) as unknown as Prisma.InputJsonValue;
  }

  /** Día de calendario a medianoche UTC (convención de las columnas DATE). */
  private dia(texto: string): Date {
    const dia = (texto ?? '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dia)) {
      throw new BadRequestException('La fecha no tiene el formato esperado.');
    }
    return new Date(`${dia}T00:00:00.000Z`);
  }

  private textoDeDia(fecha: string | Date): string {
    if (fecha instanceof Date) return fecha.toISOString().slice(0, 10);
    return (fecha ?? '').slice(0, 10);
  }

  private async avisarAlPublicador(
    fila: { creadorUsuarioId: number; titulo: string },
    contexto: ContextoIndependiente,
    mensaje: string,
    peticion?: Request,
  ): Promise<void> {
    const publicador = await this.prisma.usuario.findUnique({
      where: { id: fila.creadorUsuarioId },
      select: { correo: true },
    });
    if (!publicador?.correo) return;

    try {
      await this.mail.sendPostulacionRecibida(publicador.correo, {
        titulo: fila.titulo,
        nombreInteresado: contexto.nombreCompleto,
        institucionInteresado: '',
        mensaje,
        urlPublica: resolverUrlPublica(peticion),
      });
    } catch (error) {
      this.logger.warn(
        `No se pudo avisar de la postulación a ${fila.titulo}: ${this.mensajeDe(error)}`,
      );
    }
  }

  private async avisarAceptacion(
    fila: { creadorUsuarioId: number; titulo: string },
    postulacion: { solicitante: { correo: string } | null },
    proyectoId: number,
    peticion?: Request,
  ): Promise<void> {
    const publicador = await this.prisma.usuario.findUnique({
      where: { id: fila.creadorUsuarioId },
      select: { nombres: true, apellidoPaterno: true },
    });
    const nombrePublicador = [publicador?.nombres, publicador?.apellidoPaterno]
      .filter(Boolean)
      .join(' ');

    if (!postulacion.solicitante?.correo) return;
    try {
      await this.mail.sendPostulacionAceptada(postulacion.solicitante.correo, {
        titulo: fila.titulo,
        nombrePublicador,
        proyectoId,
        urlPublica: resolverUrlPublica(peticion),
      });
    } catch (error) {
      this.logger.warn(
        `No se pudo avisar de la aceptación en ${fila.titulo}: ${this.mensajeDe(error)}`,
      );
    }
  }

  private mensajeDe(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
  }
}
