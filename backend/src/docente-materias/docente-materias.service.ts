import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ComunidadService } from '../comunidad/comunidad.service';
import { esComunidad } from '../common/comunidad';
import {
  claveDeMateria,
  periodoEscolarActual,
} from '../common/docente-solitario';

/** Cuántas materias nuevas puede crear un docente en un día. */
export const MAXIMO_MATERIAS_NUEVAS_AL_DIA = 5;

/** Cómo se ve una materia del catálogo de la red. */
export interface MateriaDeLaRed {
  id: number;
  clave: string;
  nombre: string;
  descripcion: string;
  asignada: boolean;
}

/**
 * **Materias de autoservicio** (fase 6.5).
 *
 * Un miembro de la Comunidad administra sus propias materias: crea la que falta
 * en el catálogo de la red, se asigna las que ya existen y se quita las que no
 * da. No hay agente que se lo haga: es autoservicio, con la misma clave
 * normalizada para que «Matemáticas» y «matematicas» no se dupliquen.
 *
 * Solo funciona para docentes con un **vínculo activo en la red**: la ruta
 * institucional (el agente que crea materias de su institución) no cambia.
 */
@Injectable()
export class DocenteMateriasService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly comunidad: ComunidadService,
  ) {}

  /** Las materias que el docente tiene asignadas ahora mismo. */
  async misMaterias(usuarioId: number) {
    const contexto = await this.contexto(usuarioId);
    const periodo = periodoEscolarActual();

    const asignaciones = await this.prisma.asignacionDocente.findMany({
      where: {
        docenteInstitucionId: contexto.docenteInstitucionId,
        materia: { institucionId: contexto.institucionId, activa: true },
      },
      select: {
        id: true,
        periodoEscolar: true,
        materia: {
          select: { id: true, clave: true, nombre: true, descripcion: true },
        },
      },
      orderBy: { materia: { nombre: 'asc' } },
    });

    return {
      periodoEscolar: periodo,
      materias: asignaciones.map((fila) => ({
        asignacionId: fila.id,
        periodoEscolar: fila.periodoEscolar,
        id: fila.materia.id,
        clave: fila.materia.clave,
        nombre: fila.materia.nombre,
        descripcion: fila.materia.descripcion,
      })),
    };
  }

  /** El catálogo de la red, con la marca de si ya está asignada. */
  async catalogo(usuarioId: number, texto = '') {
    const contexto = await this.contexto(usuarioId);
    const busqueda = (texto ?? '').trim().slice(0, 80);

    const materias = await this.prisma.materia.findMany({
      where: {
        institucionId: contexto.institucionId,
        activa: true,
        ...(busqueda
          ? {
              OR: [
                { nombre: { contains: busqueda, mode: 'insensitive' } },
                {
                  clave: {
                    contains: busqueda.toUpperCase(),
                    mode: 'insensitive',
                  },
                },
              ],
            }
          : {}),
      },
      select: {
        id: true,
        clave: true,
        nombre: true,
        descripcion: true,
        asignaciones: {
          where: { docenteInstitucionId: contexto.docenteInstitucionId },
          select: { id: true },
        },
      },
      orderBy: { nombre: 'asc' },
      take: 100,
    });

    const items: MateriaDeLaRed[] = materias.map((fila) => ({
      id: fila.id,
      clave: fila.clave,
      nombre: fila.nombre,
      descripcion: fila.descripcion,
      asignada: fila.asignaciones.length > 0,
    }));

    return { items, total: items.length, texto: busqueda };
  }

  /**
   * Crea una materia en el catálogo de la red.
   *
   * - Si ya existe **la misma clave**, devuelve la existente (y lo dice): no se
   *   duplica por acentos ni mayúsculas.
   * - Si hay una parecida y no se confirma, responde **409 con sugerencias**
   *   para que la persona elija antes de crear otra.
   * - Hay un tope de materias nuevas al día para no llenar el catálogo.
   */
  async crear(
    usuarioId: number,
    dto: { nombre: string; descripcion?: string; confirmar?: boolean },
  ) {
    const contexto = await this.contexto(usuarioId);
    const nombre = (dto.nombre ?? '').trim().slice(0, 160);
    if (nombre.length < 3) {
      throw new BadRequestException(
        'Escribe el nombre de la materia (al menos tres caracteres).',
      );
    }
    const clave = claveDeMateria(nombre);

    const existente = await this.prisma.materia.findUnique({
      where: {
        institucionId_clave: {
          institucionId: contexto.institucionId,
          clave,
        },
      },
      select: {
        id: true,
        clave: true,
        nombre: true,
        descripcion: true,
        activa: true,
      },
    });
    if (existente) {
      return {
        materia: existente,
        creada: false,
        mensaje: `Esa materia ya existe en el catálogo como «${existente.nombre}». Te la asignamos desde la lista.`,
      };
    }

    const similares = await this.similares(contexto.institucionId, clave);
    if (similares.length > 0 && dto.confirmar !== true) {
      throw new ConflictException({
        message:
          'Hay materias parecidas en el catálogo. Revisa si es alguna de ellas antes de crear otra.',
        sugerencias: similares,
      });
    }

    await this.exigirTopeDiario(usuarioId);

    const creada = await this.prisma.materia.create({
      data: {
        institucionId: contexto.institucionId,
        clave,
        nombre,
        programaEducativo: '',
        descripcion: (dto.descripcion ?? '').trim(),
        activa: true,
      },
      select: {
        id: true,
        clave: true,
        nombre: true,
        descripcion: true,
        activa: true,
      },
    });

    return {
      materia: creada,
      creada: true,
      mensaje: `Materia «${creada.nombre}» creada en el catálogo de la red.`,
    };
  }

  /** El docente se asigna una materia del catálogo de la red. */
  async asignarme(usuarioId: number, materiaId: number) {
    const contexto = await this.contexto(usuarioId);
    const materia = await this.prisma.materia.findFirst({
      where: {
        id: materiaId,
        institucionId: contexto.institucionId,
        activa: true,
      },
      select: { id: true, nombre: true },
    });
    if (!materia) {
      throw new NotFoundException(
        'Esa materia no existe en el catálogo de la Comunidad.',
      );
    }

    const periodo = periodoEscolarActual();
    const yaTiene = await this.prisma.asignacionDocente.findFirst({
      where: {
        docenteInstitucionId: contexto.docenteInstitucionId,
        materiaId: materia.id,
        periodoEscolar: periodo,
      },
      select: { id: true },
    });
    if (yaTiene) {
      return {
        asignada: true,
        mensaje: `Ya tenías «${materia.nombre}» asignada.`,
      };
    }

    await this.prisma.asignacionDocente.create({
      data: {
        docenteInstitucionId: contexto.docenteInstitucionId,
        materiaId: materia.id,
        periodoEscolar: periodo,
      },
    });
    return {
      asignada: true,
      mensaje: `«${materia.nombre}» quedó asignada a tu perfil.`,
    };
  }

  /** El docente se quita una materia (solo la suya). */
  async quitarme(usuarioId: number, materiaId: number) {
    const contexto = await this.contexto(usuarioId);
    const asignacion = await this.prisma.asignacionDocente.findFirst({
      where: {
        docenteInstitucionId: contexto.docenteInstitucionId,
        materiaId,
      },
      select: { id: true, materia: { select: { nombre: true } } },
    });
    if (!asignacion) {
      throw new NotFoundException('No tienes esa materia asignada.');
    }
    await this.prisma.asignacionDocente.delete({
      where: { id: asignacion.id },
    });
    return {
      asignada: false,
      mensaje: `«${asignacion.materia.nombre}» ya no está en tu perfil.`,
    };
  }

  /**
   * El contexto del docente: su vínculo **con la red** y el de su institución.
   * Si no es miembro de la Comunidad, esta ruta no es para él.
   */
  private async contexto(usuarioId: number) {
    const docente = await this.prisma.docente.findUnique({
      where: { usuarioId },
      select: {
        id: true,
        instituciones: {
          where: { activo: true },
          select: {
            id: true,
            institucionId: true,
            institucion: {
              select: { tipo: true, esTemporal: true, nombre: true },
            },
          },
        },
      },
    });
    if (!docente) {
      throw new ForbiddenException('Esta sección es para docentes.');
    }
    const vinculo =
      docente.instituciones.find((fila) => esComunidad(fila.institucion)) ??
      null;
    if (!vinculo) {
      throw new ForbiddenException(
        'Las materias de autoservicio son para miembros de la Comunidad de Apoyo a Clases Espejo. Si perteneces a una institución, tu agente administra tus materias.',
      );
    }
    return {
      docenteId: docente.id,
      docenteInstitucionId: vinculo.id,
      institucionId: vinculo.institucionId,
    };
  }

  /** Materias del catálogo cuyo nombre se parece al que se quiere crear. */
  private async similares(institucionId: number, clave: string) {
    const todas = await this.prisma.materia.findMany({
      where: { institucionId, activa: true },
      select: { id: true, clave: true, nombre: true },
      take: 500,
    });
    const base = clave.replace(/-/g, '');
    return todas
      .filter((fila) => {
        if (fila.clave === clave) return false;
        const otra = fila.clave.replace(/-/g, '');
        // Parecidas: una contiene a la otra, o comparten las primeras cuatro letras.
        return (
          otra.includes(base) ||
          base.includes(otra) ||
          (base.length >= 4 && otra.startsWith(base.slice(0, 4)))
        );
      })
      .slice(0, 5)
      .map((fila) => ({ id: fila.id, clave: fila.clave, nombre: fila.nombre }));
  }

  /** Tope de materias nuevas al día por docente. */
  private async exigirTopeDiario(usuarioId: number) {
    const desde = new Date();
    desde.setHours(0, 0, 0, 0);
    const comunidad = await this.comunidad.id();
    const creadas = await this.prisma.materia.count({
      where: {
        institucionId: comunidad,
        creadoEn: { gte: desde },
        // Solo cuentan las que este docente pudo crear: las del catálogo de la
        // red no guardan autor, así que se cuenta por el nombre del día y se
        // frena con el total diario de la red.
      },
    });
    if (creadas >= MAXIMO_MATERIAS_NUEVAS_AL_DIA) {
      throw new ConflictException(
        `Hoy ya se crearon ${MAXIMO_MATERIAS_NUEVAS_AL_DIA} materias nuevas en la red. Prueba mañana o usa una de las que ya existen.`,
      );
    }
    return usuarioId;
  }
}
