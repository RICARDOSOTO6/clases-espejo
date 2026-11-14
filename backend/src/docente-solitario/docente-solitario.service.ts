import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Request } from 'express';
import { randomBytes } from 'node:crypto';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../prisma/prisma.service';
import { AuthService } from '../auth/auth.service';
import type { Prisma } from '../../generated/prisma/client';
import { ESTADO_CACE_APROBADA } from '../common/estados';
import { esPertenenciaIndependiente } from '../common/comunidad';
import { VERSION_AVISO_PRIVACIDAD } from '../common/privacidad';
import { exigirPoliticaPassword } from '../common/politica-password';
import { resolverUrlPublica } from '../common/url-publica';
import {
  generarTokenRecuperacion,
  hashTokenRecuperacion,
} from '../common/token-recuperacion';
import {
  AVISO_IDENTIFICADOR_INTERNO,
  ESTADO_INVITACION_ACTIVA,
  ESTADO_INVITACION_BORRADOR,
  ESTADO_INVITACION_CANCELADA,
  ESTADO_INVITACION_REVOCADA,
  ESTADO_INVITACION_USADA,
  ESTADO_INVITACION_VENCIDA,
  ETIQUETA_DOCENTE_INDEPENDIENTE,
  OBJETIVO_MINIMO,
  TIPO_DOCUMENTO_INTERNO,
  TITULO_MINIMO,
  VIGENCIA_INVITACION_MS,
  claveDeMateria,
  estaVencida,
  normalizarSesiones,
  nombreInstitucionTemporal,
  periodoEscolarActual,
  problemaDeSesiones,
  sesionesGuardadas,
  type SesionBorrador,
} from '../common/docente-solitario';
import { RegistroDocenteSolitarioDto } from './dto/registro-docente-solitario.dto';
import { LOGO_CACE_POR_DEFECTO } from '../certificados/rutas-certificado';
import {
  cupoAcotado,
  faltantes,
  invitadosDelCupo,
  textoDeCupo,
  totalDeInvitados,
} from '../common/cupo';
import { ActualizarPerfilSolitarioDto } from './dto/perfil-solitario.dto';
import {
  ActualizarClaseSolitariaDto,
  CrearClaseSolitariaDto,
} from './dto/clase-solitaria.dto';

/**
 * Lo mínimo que necesita la ruta del docente sin institución de un docente.
 *
 * `institucionId` es el de su **institución técnica temporal**: es la que cubre
 * los campos obligatorios del modelo (`DocenteInstitucion`, `ListaAlumnos`,
 * `SolicitudClaseEspejo`) sin inventar una institución real.
 */
interface ContextoIndependiente {
  usuarioId: number;
  docenteId: number;
  docenteInstitucionId: number;
  institucionId: number;
  nombreCompleto: string;
}
export type { ContextoIndependiente };

/** Vista de una clase de la ruta solitaria, tanto para el creador como para el invitado. */
export interface ClaseVista {
  id: number;
  rol: 'CREADOR' | 'INVITADO';
  titulo: string;
  materia: string;
  objetivo: string;
  pais: string;
  nivelEducativo: string;
  fechaInicio: Date;
  fechaFin: Date;
  estado: string;
  expiraEn: Date | null;
  sesiones: SesionBorrador[];
  proyectoId: number | null;
  estadoProyecto: string | null;
  creadoEn: Date;
  actualizadoEn: Date;
  // --- Cupo de docentes (fase 4) ---
  /** Docentes en total que tendrá la clase, contando al creador (2 a 4). */
  docentesMaximo: number;
  /** Cuántos han aceptado el enlace hasta ahora. */
  aceptados: number;
  /** Docentes que faltan para completar el cupo (0 = completa). */
  faltan: number;
  hayCupo: boolean;
  textoCupo: string;
}

@Injectable()
export class DocenteSolitarioService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auth: AuthService,
  ) {}

  // --- Registro ---

  /**
   * Alta pública de un docente sin institución.
   *
   * Todo se crea en **una sola transacción**: usuario, institución técnica
   * temporal, docente y vínculo. No se crea agente (esta ruta no pasa por la
   * CACE ni por un agente) y la cuenta nace con el correo sin confirmar: hasta
   * que la persona abra el enlace no puede entrar.
   */
  async registrar(dto: RegistroDocenteSolitarioDto, peticion?: Request) {
    exigirPoliticaPassword(dto.password, dto.correo);
    const correo = dto.correo.trim().toLowerCase();

    const existente = await this.prisma.usuario.findUnique({
      where: { correo },
      select: { id: true },
    });
    if (existente) {
      throw new ConflictException('Ya existe una cuenta con ese correo.');
    }

    const passwordHash = await bcrypt.hash(dto.password, 10);
    // Identificador interno, no un documento: el modelo exige `dni` único y en
    // esta versión no se le pide identificación a la persona.
    const identificador = `SOLO-${randomBytes(10).toString('hex')}`;
    const nombreCompleto = [
      dto.nombres.trim(),
      dto.apellidoPaterno.trim(),
      dto.apellidoMaterno.trim(),
    ].join(' ');
    const logoCace = await this.logoDeLaCace();

    const { usuario } = await this.prisma.$transaction(async (tx) => {
      const usuario = await tx.usuario.create({
        data: {
          nombres: dto.nombres.trim(),
          apellidoPaterno: dto.apellidoPaterno.trim(),
          apellidoMaterno: dto.apellidoMaterno.trim(),
          dni: identificador,
          tipoDocumento: TIPO_DOCUMENTO_INTERNO,
          correo,
          passwordHash,
          activo: true,
          // Nace sin confirmar: el enlace del correo lo pone en verdadero.
          correoVerificado: false,
          aceptoAvisoVersion: VERSION_AVISO_PRIVACIDAD,
          aceptoAvisoEn: new Date(),
        },
      });

      // Institución técnica: existe para que el modelo siga siendo el mismo,
      // pero no es una institución de verdad (ver `esTemporal`).
      const institucion = await tx.institucion.create({
        data: {
          nombre: nombreInstitucionTemporal(nombreCompleto),
          pais: dto.pais.trim(),
          codigoPais: dto.codigoPais.trim().toUpperCase(),
          ciudad: '',
          telefono: '',
          direccion: '',
          correoInstitucional: correo,
          logoUrl: logoCace,
          activa: true,
          registroCompleto: true,
          // Sin intervención de la CACE: nace aprobada.
          estadoCace: ESTADO_CACE_APROBADA,
          esTemporal: true,
        },
      });

      const docente = await tx.docente.create({
        data: {
          usuarioId: usuario.id,
          gradoAcademico: dto.gradoAcademico.trim(),
          especialidad: dto.especialidad.trim(),
          materiaPrincipal: dto.materiaPrincipal.trim(),
          presentacion: (dto.presentacion ?? '').trim(),
        },
      });

      await tx.docenteInstitucion.create({
        data: {
          docenteId: docente.id,
          institucionId: institucion.id,
          numeroEmpleado: identificador,
          activo: true,
        },
      });

      return { usuario };
    });

    // El correo va fuera de la transacción: un SMTP lento no debe dejar la
    // cuenta a medias, y el enlace se puede pedir otra vez desde el acceso.
    const enviado = await this.auth.enviarVerificacionCorreo(
      usuario.id,
      correo,
      peticion,
      'registro',
      { docenteIndependiente: true },
    );

    return {
      mensaje:
        `Tu cuenta de docente independiente quedó creada. Te enviamos un correo a ${correo} para confirmarla; hasta que lo confirmes no podrás entrar.` +
        (enviado
          ? ''
          : ' No se pudo enviar el correo ahora: pide que te lo reenvíen desde el acceso.'),
      usuario: {
        id: usuario.id,
        nombres: usuario.nombres,
        apellidoPaterno: usuario.apellidoPaterno,
        correo: usuario.correo,
        correoVerificado: false,
        rol: 'DOCENTE',
        docenteIndependiente: true,
      },
    };
  }

  // --- Perfil ---

  async perfil(usuarioId: number) {
    const contexto = await this.exigirDocenteIndependiente(usuarioId);
    const datos = await this.prisma.usuario.findUnique({
      where: { id: usuarioId },
      select: {
        id: true,
        nombres: true,
        apellidoPaterno: true,
        apellidoMaterno: true,
        correo: true,
        correoVerificado: true,
        dni: true,
        tipoDocumento: true,
        activo: true,
        docente: {
          select: {
            id: true,
            gradoAcademico: true,
            especialidad: true,
            materiaPrincipal: true,
            presentacion: true,
          },
        },
      },
    });
    if (!datos) throw new NotFoundException('La cuenta no existe.');

    const institucion = await this.prisma.institucion.findUnique({
      where: { id: contexto.institucionId },
      select: { pais: true, codigoPais: true },
    });

    return {
      id: datos.id,
      nombres: datos.nombres,
      apellidoPaterno: datos.apellidoPaterno,
      apellidoMaterno: datos.apellidoMaterno,
      correo: datos.correo,
      correoVerificado: datos.correoVerificado,
      // Se devuelve el identificador con su aviso: el frontend lo muestra como
      // «identificador interno» y nunca como número de documento.
      identificadorInterno: datos.dni,
      tipoDocumento: datos.tipoDocumento,
      avisoIdentificador: AVISO_IDENTIFICADOR_INTERNO,
      activo: datos.activo,
      pais: institucion?.pais ?? '',
      codigoPais: institucion?.codigoPais ?? '',
      materiaPrincipal: datos.docente?.materiaPrincipal ?? '',
      gradoAcademico: datos.docente?.gradoAcademico ?? '',
      especialidad: datos.docente?.especialidad ?? '',
      presentacion: datos.docente?.presentacion ?? '',
      docenteIndependiente: true,
    };
  }

  async actualizarPerfil(usuarioId: number, dto: ActualizarPerfilSolitarioDto) {
    const contexto = await this.exigirDocenteIndependiente(usuarioId);

    const datosUsuario = {
      ...(dto.nombres != null ? { nombres: dto.nombres.trim() } : {}),
      ...(dto.apellidoPaterno != null
        ? { apellidoPaterno: dto.apellidoPaterno.trim() }
        : {}),
      ...(dto.apellidoMaterno != null
        ? { apellidoMaterno: dto.apellidoMaterno.trim() }
        : {}),
    };
    const datosDocente = {
      ...(dto.materiaPrincipal != null
        ? { materiaPrincipal: dto.materiaPrincipal.trim() }
        : {}),
      ...(dto.gradoAcademico != null
        ? { gradoAcademico: dto.gradoAcademico.trim() }
        : {}),
      ...(dto.especialidad != null
        ? { especialidad: dto.especialidad.trim() }
        : {}),
      ...(dto.presentacion != null
        ? { presentacion: dto.presentacion.trim() }
        : {}),
    };
    const datosInstitucion = {
      ...(dto.pais != null ? { pais: dto.pais.trim() } : {}),
      ...(dto.codigoPais != null
        ? { codigoPais: dto.codigoPais.trim().toUpperCase() }
        : {}),
    };

    await this.prisma.$transaction(async (tx) => {
      if (Object.keys(datosUsuario).length > 0) {
        await tx.usuario.update({
          where: { id: usuarioId },
          data: datosUsuario,
        });
      }
      if (Object.keys(datosDocente).length > 0) {
        await tx.docente.update({
          where: { id: contexto.docenteId },
          data: datosDocente,
        });
      }
      if (Object.keys(datosInstitucion).length > 0) {
        await tx.institucion.update({
          where: { id: contexto.institucionId },
          data: datosInstitucion,
        });
      }
    });

    return this.perfil(usuarioId);
  }

  // --- Clases ---

  /** Las clases que creó y aquellas a las que lo invitaron. */
  async clases(usuarioId: number): Promise<ClaseVista[]> {
    // La ruta es de docentes: un agente o una cuenta de la CACE no tiene nada
    // que ver aquí (y el invitado institucional sí, porque también es docente).
    await this.contextoDeDocente(usuarioId);

    const [creadas, invitadas] = await Promise.all([
      this.prisma.invitacionClase.findMany({
        where: { creadorUsuarioId: usuarioId },
        orderBy: { creadoEn: 'desc' },
      }),
      // Las clases a las que entró por un enlace: se buscan por las aceptaciones
      // (fase 4), porque con cupo mayor el campo `invitadoUsuarioId` guarda solo
      // al último que aceptó.
      this.prisma.invitacionClase.findMany({
        where: { aceptaciones: { some: { usuarioId } } },
        orderBy: { actualizadoEn: 'desc' },
      }),
    ]);

    const idsProyecto = [...creadas, ...invitadas]
      .map((fila) => fila.proyectoId)
      .filter((id): id is number => id != null);
    const proyectos =
      idsProyecto.length === 0
        ? []
        : await this.prisma.proyectoClaseEspejo.findMany({
            where: { id: { in: idsProyecto } },
            select: { id: true, estado: true },
          });
    const estadoProyecto = new Map(proyectos.map((p) => [p.id, p.estado]));

    return [
      ...creadas.map((fila) => this.aVista(fila, 'CREADOR', estadoProyecto)),
      ...invitadas.map((fila) => this.aVista(fila, 'INVITADO', estadoProyecto)),
    ];
  }

  async crearClase(usuarioId: number, dto: CrearClaseSolitariaDto) {
    const contexto = await this.exigirDocenteIndependiente(usuarioId);
    const sesiones = normalizarSesiones(dto.sesiones);
    this.exigirBorradorValido(dto, sesiones);

    const invitacion = await this.prisma.$transaction(async (tx) => {
      const { materia, asignacion } = await this.materiaYAsignacion(
        tx,
        contexto,
        dto.materia,
      );
      return tx.invitacionClase.create({
        data: {
          creadorUsuarioId: usuarioId,
          docenteCreadorId: contexto.docenteId,
          estado: ESTADO_INVITACION_BORRADOR,
          titulo: dto.titulo.trim(),
          materia: dto.materia.trim(),
          objetivo: dto.objetivo.trim(),
          pais: dto.pais.trim(),
          nivelEducativo: dto.nivelEducativo.trim(),
          fechaInicio: this.diaDeCalendario(dto.fechaInicio),
          fechaFin: this.diaDeCalendario(dto.fechaFin),
          enlaceVirtual: (dto.enlaceVirtual ?? '').trim(),
          requisitos: (dto.requisitos ?? '').trim(),
          alumnosAproximados: dto.alumnosAproximados ?? 0,
          zonaHoraria: (dto.zonaHoraria ?? '').trim(),
          sesionesJson: sesiones as unknown as Prisma.InputJsonValue,
          materiaCreadorId: materia.id,
          asignacionCreadorId: asignacion.id,
          // Cupo de la fase 4: el enlace guarda cuántos docentes **más** puede
          // sumar. Sin dato, la clase es de dos como siempre.
          cupoMaximo: invitadosDelCupo(cupoAcotado(dto.docentesMaximo)),
        },
      });
    });

    return this.aVista(invitacion, 'CREADOR', new Map());
  }

  async obtenerClase(usuarioId: number, id: number): Promise<ClaseVista> {
    const fila = await this.prisma.invitacionClase.findUnique({
      where: { id },
    });
    if (!fila) throw new NotFoundException('Esa clase no existe.');

    const rol = await this.rolEnLaClase(usuarioId, fila);
    if (!rol) {
      throw new ForbiddenException('Esa clase no es tuya.');
    }

    const estadoProyecto = new Map<number, string>();
    if (fila.proyectoId != null) {
      const proyecto = await this.prisma.proyectoClaseEspejo.findUnique({
        where: { id: fila.proyectoId },
        select: { estado: true },
      });
      if (proyecto) estadoProyecto.set(fila.proyectoId, proyecto.estado);
    }
    return this.aVista(fila, rol, estadoProyecto);
  }

  async actualizarClase(
    usuarioId: number,
    id: number,
    dto: ActualizarClaseSolitariaDto,
  ) {
    const fila = await this.exigirCreador(usuarioId, id);
    if (fila.estado === ESTADO_INVITACION_USADA || fila.proyectoId != null) {
      throw new BadRequestException(
        'La clase ya está formada: edítala desde la clase espejo.',
      );
    }
    if (dto.docentesMaximo !== undefined && fila.aceptados > 0) {
      throw new BadRequestException(
        'El cupo ya no se puede cambiar: hay docentes aceptados. Solo se ajusta antes de que entre el primero.',
      );
    }

    const sesiones =
      dto.sesiones === undefined
        ? sesionesGuardadas(fila.sesionesJson)
        : normalizarSesiones(dto.sesiones);

    const fechaInicio =
      dto.fechaInicio !== undefined
        ? this.diaDeCalendario(dto.fechaInicio)
        : fila.fechaInicio;
    const fechaFin =
      dto.fechaFin !== undefined
        ? this.diaDeCalendario(dto.fechaFin)
        : fila.fechaFin;

    this.exigirBorradorValido(
      {
        titulo: dto.titulo ?? fila.titulo,
        materia: dto.materia ?? fila.materia,
        objetivo: dto.objetivo ?? fila.objetivo,
        fechaInicio: dto.fechaInicio ?? this.textoDeDia(fila.fechaInicio),
        fechaFin: dto.fechaFin ?? this.textoDeDia(fila.fechaFin),
      },
      sesiones,
    );

    const actualizada = await this.prisma.invitacionClase.update({
      where: { id },
      data: {
        ...(dto.titulo != null ? { titulo: dto.titulo.trim() } : {}),
        ...(dto.materia != null ? { materia: dto.materia.trim() } : {}),
        ...(dto.objetivo != null ? { objetivo: dto.objetivo.trim() } : {}),
        ...(dto.pais != null ? { pais: dto.pais.trim() } : {}),
        ...(dto.nivelEducativo != null
          ? { nivelEducativo: dto.nivelEducativo.trim() }
          : {}),
        fechaInicio,
        fechaFin,
        ...(dto.enlaceVirtual != null
          ? { enlaceVirtual: dto.enlaceVirtual.trim() }
          : {}),
        ...(dto.requisitos != null
          ? { requisitos: dto.requisitos.trim() }
          : {}),
        ...(dto.alumnosAproximados != null
          ? { alumnosAproximados: dto.alumnosAproximados }
          : {}),
        ...(dto.zonaHoraria != null
          ? { zonaHoraria: dto.zonaHoraria.trim() }
          : {}),
        ...(dto.sesiones !== undefined
          ? { sesionesJson: sesiones as unknown as Prisma.InputJsonValue }
          : {}),
        ...(dto.docentesMaximo !== undefined
          ? { cupoMaximo: invitadosDelCupo(cupoAcotado(dto.docentesMaximo)) }
          : {}),
      },
    });

    return this.aVista(actualizada, 'CREADOR', new Map());
  }

  /**
   * Publica el borrador y devuelve la URL privada **una sola vez**.
   *
   * En la base solo queda el hash del token: si la persona pierde el enlace,
   * tiene que revocarlo y publicar de nuevo (lo que invalida el anterior).
   */
  async publicar(usuarioId: number, id: number, peticion?: Request) {
    const fila = await this.exigirCreador(usuarioId, id);
    // Con la clase ya empezada y cupo libre, se puede publicar un enlace nuevo
    // para los docentes que faltan (fase 4). Si el cupo está lleno, no.
    if (fila.aceptados >= fila.cupoMaximo) {
      throw new ConflictException(
        'La clase ya tiene todos los docentes de su cupo.',
      );
    }
    if (fila.estado === ESTADO_INVITACION_CANCELADA) {
      throw new ConflictException('Esa clase está cancelada.');
    }
    if (fila.estado === ESTADO_INVITACION_ACTIVA && !estaVencida(fila)) {
      throw new ConflictException(
        'La invitación ya está publicada y vigente. Revócala si necesitas un enlace nuevo.',
      );
    }

    // Un borrador guardado hace días puede tener sesiones en el pasado.
    const sesiones = sesionesGuardadas(fila.sesionesJson);
    const problema = problemaDeSesiones(sesiones);
    if (problema) {
      throw new BadRequestException(
        `${problema} Corrige las sesiones antes de publicar.`,
      );
    }

    const token = generarTokenRecuperacion();
    const expiraEn = new Date(Date.now() + VIGENCIA_INVITACION_MS);
    const actualizada = await this.prisma.invitacionClase.update({
      where: { id },
      data: {
        tokenHash: hashTokenRecuperacion(token),
        estado: ESTADO_INVITACION_ACTIVA,
        expiraEn,
        revocadaEn: null,
      },
    });

    const url = `${resolverUrlPublica(peticion)}/unirse/${token}`;
    return {
      ...this.aVista(actualizada, 'CREADOR', new Map()),
      url,
      expiraEn,
      aviso:
        'Guarda este enlace: no se puede volver a mostrar. Si lo pierdes, revócalo y publica de nuevo.',
    };
  }

  /** Invalida la URL antes de que se use (o antes de llenar el cupo). */
  async revocar(usuarioId: number, id: number) {
    const fila = await this.exigirCreador(usuarioId, id);
    if (
      fila.estado === ESTADO_INVITACION_USADA ||
      fila.aceptados >= fila.cupoMaximo
    ) {
      throw new ConflictException(
        'La clase ya tiene todos sus docentes: la invitación no se puede revocar.',
      );
    }
    if (fila.estado !== ESTADO_INVITACION_ACTIVA) {
      throw new ConflictException(
        'Solo se puede revocar una invitación publicada y vigente.',
      );
    }

    const actualizada = await this.prisma.invitacionClase.update({
      where: { id },
      data: {
        estado: ESTADO_INVITACION_REVOCADA,
        revocadaEn: new Date(),
        // El hash se conserva para que la URL vieja responda «revocada» (410)
        // y no «no existe» (404): así quien tenía el enlace entiende qué pasó.
      },
    });
    return this.aVista(actualizada, 'CREADOR', new Map());
  }

  /**
   * Cancelar el borrador.
   *
   * - Sin publicar o ya revocado: se borra la fila.
   * - Publicado y sin usar: queda `CANCELADA` y la URL deja de servir (409).
   * - Con clase formada: no se borra por historial (409).
   */
  async cancelar(usuarioId: number, id: number) {
    const fila = await this.exigirCreador(usuarioId, id);

    if (fila.aceptados >= fila.cupoMaximo) {
      throw new ConflictException(
        'La clase ya tiene todos sus docentes: para deshacerla hay que cancelar la clase espejo.',
      );
    }

    if (
      fila.estado === ESTADO_INVITACION_BORRADOR ||
      fila.estado === ESTADO_INVITACION_REVOCADA ||
      fila.estado === ESTADO_INVITACION_VENCIDA
    ) {
      await this.prisma.invitacionClase.delete({ where: { id } });
      return { mensaje: 'Borrador eliminado.' };
    }

    await this.prisma.invitacionClase.update({
      where: { id },
      data: { estado: ESTADO_INVITACION_CANCELADA },
    });
    return {
      mensaje:
        'Clase cancelada: el enlace que habías compartido ya no sirve para nadie.',
    };
  }

  // --- Apoyo ---

  /**
   * Comprueba que la cuenta puede usar la ruta del docente sin institución y
   * devuelve su institución técnica.
   *
   * Hace falta tener un vínculo activo con una institución **temporal**: así un
   * docente institucional no crea clases por aquí (su camino sigue siendo la
   * solicitud de clase espejo) y un agente tampoco.
   */
  async exigirDocenteIndependiente(
    usuarioId: number,
  ): Promise<ContextoIndependiente> {
    const usuario = await this.prisma.usuario.findUnique({
      where: { id: usuarioId },
      select: {
        id: true,
        nombres: true,
        apellidoPaterno: true,
        apellidoMaterno: true,
        activo: true,
        correoVerificado: true,
        agente: { select: { id: true } },
        docente: {
          select: {
            id: true,
            instituciones: {
              where: { activo: true },
              select: {
                id: true,
                institucionId: true,
                institucion: { select: { esTemporal: true, tipo: true } },
              },
            },
          },
        },
      },
    });
    if (!usuario) throw new NotFoundException('La cuenta no existe.');
    if (!usuario.activo) {
      throw new ForbiddenException('Tu cuenta está desactivada.');
    }
    if (!usuario.correoVerificado) {
      throw new ForbiddenException(
        'Antes de usar la plataforma confirma tu correo: revisa el enlace que te enviamos al registrarte.',
      );
    }
    if (!usuario.docente) {
      throw new ForbiddenException(
        'Esta sección es para docentes. Tu cuenta no tiene perfil de docente.',
      );
    }

    const vinculo = usuario.docente.instituciones.find((fila) =>
      esPertenenciaIndependiente(fila.institucion),
    );
    if (!vinculo) {
      throw new ForbiddenException(
        'Esta sección es para docentes sin institución. Si perteneces a una institución, entra por el panel del docente.',
      );
    }

    return {
      usuarioId,
      docenteId: usuario.docente.id,
      docenteInstitucionId: vinculo.id,
      institucionId: vinculo.institucionId,
      nombreCompleto: [
        usuario.nombres,
        usuario.apellidoPaterno,
        usuario.apellidoMaterno,
      ]
        .filter(Boolean)
        .join(' '),
    };
  }

  /** El docente que acepta una invitación: cualquier docente activo con vínculo. */
  /**
   * El docente que participa en una clase: cualquier docente activo y con el
   * correo confirmado.
   *
   * `opciones.institucionId` elige con qué vínculo se trabaja cuando la persona
   * tiene más de uno (la técnica temporal y una real). Se usa en «Buscar par»:
   * una publicación guarda la institución real con la que se publicó, y la clase
   * tiene que nacer con **esa**, no con la que toque según el orden de la
   * consulta. `null` significa «fue una publicación sin institución», o sea la
   * técnica temporal.
   */
  async contextoDeDocente(
    usuarioId: number,
    opciones?: { institucionId?: number | null },
  ): Promise<ContextoIndependiente> {
    const usuario = await this.prisma.usuario.findUnique({
      where: { id: usuarioId },
      select: {
        nombres: true,
        apellidoPaterno: true,
        apellidoMaterno: true,
        activo: true,
        correoVerificado: true,
        docente: {
          select: {
            id: true,
            instituciones: {
              where: { activo: true },
              select: {
                id: true,
                institucionId: true,
                institucion: { select: { esTemporal: true, tipo: true } },
              },
            },
          },
        },
      },
    });
    if (!usuario) throw new NotFoundException('La cuenta no existe.');
    if (!usuario.activo) {
      throw new ForbiddenException('Tu cuenta está desactivada.');
    }
    if (!usuario.correoVerificado) {
      throw new ForbiddenException(
        'Antes de entrar a una clase confirma tu correo: revisa el enlace que te enviamos al registrarte.',
      );
    }
    if (!usuario.docente) {
      throw new ForbiddenException(
        'Solo un docente puede aceptar una invitación de clase espejo.',
      );
    }
    const vinculos = usuario.docente.instituciones;
    const vinculo = this.elegirVinculo(vinculos, opciones?.institucionId);
    if (!vinculo) {
      throw new ForbiddenException(
        'Tu cuenta de docente no tiene una institución activa.',
      );
    }

    return {
      usuarioId,
      docenteId: usuario.docente.id,
      docenteInstitucionId: vinculo.id,
      institucionId: vinculo.institucionId,
      nombreCompleto: [
        usuario.nombres,
        usuario.apellidoPaterno,
        usuario.apellidoMaterno,
      ]
        .filter(Boolean)
        .join(' '),
    };
  }

  /**
   * Elige el vínculo del docente con el que se va a trabajar.
   *
   * Sin preferencia se queda el primero (lo que hacía antes esta función). Con
   * `institucionId` se busca ese; con `null` se busca la institución técnica
   * temporal, porque es la que usa quien publicó sin institución real.
   */
  private elegirVinculo<
    T extends {
      institucionId: number;
      institucion: { esTemporal: boolean; tipo?: string | null };
    },
  >(vinculos: T[], institucionId?: number | null): T | undefined {
    if (institucionId === undefined) return vinculos[0];
    if (institucionId === null) {
      return vinculos.find((vinculo) =>
        esPertenenciaIndependiente(vinculo.institucion),
      );
    }
    return vinculos.find((vinculo) => vinculo.institucionId === institucionId);
  }

  /**
   * Crea o reutiliza la materia y la asignación del docente en su institución.
   *
   * Se reutiliza por **clave de materia** dentro de la institución: el docente
   * que crea tres clases de la misma materia no acaba con tres materias. Es el
   * mismo camino para el creador (institución temporal) y para el invitado (su
   * institución, sea temporal o real).
   */
  async materiaYAsignacion(
    tx: Prisma.TransactionClient,
    contexto: ContextoIndependiente,
    nombreMateria: string,
  ) {
    const nombre = nombreMateria.trim().slice(0, 160);
    const clave = claveDeMateria(nombre);

    let materia = await tx.materia.findFirst({
      where: { institucionId: contexto.institucionId, clave },
    });
    if (!materia) {
      materia = await tx.materia.create({
        data: {
          institucionId: contexto.institucionId,
          clave,
          nombre,
          programaEducativo: ETIQUETA_DOCENTE_INDEPENDIENTE,
          descripcion: '',
          activa: true,
        },
      });
    }

    const periodoEscolar = periodoEscolarActual();
    let asignacion = await tx.asignacionDocente.findFirst({
      where: {
        docenteInstitucionId: contexto.docenteInstitucionId,
        materiaId: materia.id,
        periodoEscolar,
      },
    });
    if (!asignacion) {
      asignacion = await tx.asignacionDocente.create({
        data: {
          docenteInstitucionId: contexto.docenteInstitucionId,
          materiaId: materia.id,
          periodoEscolar,
        },
      });
    }

    return { materia, asignacion };
  }

  /** `CREADOR`, `INVITADO` o `null` si no participa en esa clase. */
  async rolEnLaClase(
    usuarioId: number,
    fila: {
      creadorUsuarioId: number;
      invitadoUsuarioId: number | null;
      proyectoId: number | null;
    },
  ): Promise<'CREADOR' | 'INVITADO' | null> {
    if (fila.creadorUsuarioId === usuarioId) return 'CREADOR';
    if (fila.invitadoUsuarioId === usuarioId) return 'INVITADO';
    if (fila.proyectoId == null) return null;

    // La clase ya formada: también la ve el docente que quedó dentro por
    // cualquier otro camino (por ejemplo, un docente que aceptó antes y vuelve).
    const docente = await this.prisma.docente.findUnique({
      where: { usuarioId },
      select: { id: true },
    });
    if (!docente) return null;
    const participa = await this.prisma.proyectoDocente.findFirst({
      where: {
        proyectoId: fila.proyectoId,
        asignacionDocente: { docenteInstitucion: { docenteId: docente.id } },
      },
      select: { id: true },
    });
    return participa ? 'INVITADO' : null;
  }

  private async exigirCreador(usuarioId: number, id: number) {
    const fila = await this.prisma.invitacionClase.findUnique({
      where: { id },
    });
    if (!fila) throw new NotFoundException('Esa clase no existe.');
    if (fila.creadorUsuarioId !== usuarioId) {
      throw new ForbiddenException(
        'Solo quien creó la clase puede hacer esto.',
      );
    }
    return fila;
  }

  /** Reglas de los textos y las fechas del borrador. */
  private exigirBorradorValido(
    datos: {
      titulo: string;
      objetivo?: string;
      materia?: string;
      fechaInicio: string;
      fechaFin: string;
    },
    sesiones: SesionBorrador[],
  ) {
    const titulo = (datos.titulo ?? '').trim();
    if (titulo.length < TITULO_MINIMO) {
      throw new BadRequestException(
        `El título necesita al menos ${TITULO_MINIMO} caracteres.`,
      );
    }
    if (datos.objetivo !== undefined) {
      const objetivo = (datos.objetivo ?? '').trim();
      if (objetivo.length < OBJETIVO_MINIMO) {
        throw new BadRequestException(
          `El objetivo necesita al menos ${OBJETIVO_MINIMO} caracteres: explica qué se llevan los alumnos.`,
        );
      }
    }
    const inicio = datos.fechaInicio.slice(0, 10);
    const fin = datos.fechaFin.slice(0, 10);
    if (fin < inicio) {
      throw new BadRequestException(
        'La fecha de fin no puede ser anterior a la de inicio.',
      );
    }
    const problema = problemaDeSesiones(sesiones);
    if (problema) throw new BadRequestException(problema);
  }

  /**
   * Día de calendario a medianoche UTC, que es como Prisma lee las columnas
   * `DATE` (misma convención que la fecha propuesta de una solicitud).
   */
  private diaDeCalendario(texto: string): Date {
    const dia = (texto ?? '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dia)) {
      throw new BadRequestException('La fecha no tiene el formato esperado.');
    }
    return new Date(`${dia}T00:00:00.000Z`);
  }

  private textoDeDia(fecha: Date): string {
    return fecha.toISOString().slice(0, 10);
  }

  /** El logo vigente de la CACE; si no hay uno configurado, usa el sello local. */
  private async logoDeLaCace(): Promise<string> {
    const configuracion = await this.prisma.configuracionCace.findFirst({
      select: { logoUrl: true },
    });
    return configuracion?.logoUrl ?? LOGO_CACE_POR_DEFECTO;
  }

  private aVista(
    fila: {
      id: number;
      titulo: string;
      materia: string;
      objetivo: string;
      pais: string;
      nivelEducativo: string;
      fechaInicio: Date;
      fechaFin: Date;
      estado: string;
      expiraEn: Date | null;
      sesionesJson: unknown;
      proyectoId: number | null;
      cupoMaximo: number;
      aceptados: number;
      creadoEn: Date;
      actualizadoEn: Date;
    },
    rol: 'CREADOR' | 'INVITADO',
    estadosProyecto: Map<number, string>,
  ): ClaseVista {
    const docentesMaximo = totalDeInvitados(fila.cupoMaximo);
    const docentes = 1 + fila.aceptados;
    return {
      id: fila.id,
      rol,
      titulo: fila.titulo,
      materia: fila.materia,
      objetivo: fila.objetivo,
      pais: fila.pais,
      nivelEducativo: fila.nivelEducativo,
      fechaInicio: fila.fechaInicio,
      fechaFin: fila.fechaFin,
      // Vencida de verdad, aunque en la base siga como ACTIVA.
      estado: estaVencida(fila) ? ESTADO_INVITACION_VENCIDA : fila.estado,
      expiraEn: fila.expiraEn,
      sesiones: sesionesGuardadas(fila.sesionesJson),
      proyectoId: fila.proyectoId,
      estadoProyecto:
        fila.proyectoId != null
          ? (estadosProyecto.get(fila.proyectoId) ?? null)
          : null,
      creadoEn: fila.creadoEn,
      actualizadoEn: fila.actualizadoEn,
      docentesMaximo,
      aceptados: fila.aceptados,
      faltan: faltantes(docentesMaximo, docentes),
      hayCupo: fila.aceptados < fila.cupoMaximo,
      textoCupo: textoDeCupo(docentesMaximo, docentes),
    };
  }
}
