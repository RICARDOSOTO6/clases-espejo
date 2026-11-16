import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import {
  TIPO_COMUNIDAD,
  esComunidad,
  nombreDePertenencia,
  type InstitucionComoPertenencia,
} from '../common/comunidad';
import { claveDeMateria } from '../common/docente-solitario';

/** Cuántos docentes devuelve una página. Fijo y con tope: no se pagina sin fin. */
export const TAMANO_PAGINA_DIRECTORIO = 10;

/** Tope de páginas que se pueden pedir (100 docentes como máximo por búsqueda). */
const MAXIMO_PAGINA = 10;

/** Largo máximo del texto de búsqueda. */
const TEXTO_MAXIMO = 80;

/**
 * Afinidad entre dos docentes según sus materias. **Es una sugerencia**: nunca
 * filtra la lista ni impide elegir a alguien cuyas materias no coincidan.
 */
export type Afinidad = 'ALTA' | 'MEDIA' | 'BAJA' | 'SIN_DATO';

export interface DocenteDelDirectorio {
  usuarioId: number;
  nombre: string;
  tipoPertenencia: 'COMUNIDAD' | 'INSTITUCION';
  institucion: { id: number; nombre: string; tipo: string } | null;
  materias: string[];
  afinidad: Afinidad;
}

export interface PaginaDelDirectorio {
  items: DocenteDelDirectorio[];
  total: number;
  pagina: number;
  tamanoPagina: number;
}

/**
 * **Directorio de docentes** (fase 6.3).
 *
 * Sustituye al «número de usuario» que el formulario de solicitudes pedía a mano:
 * el docente busca por nombre, materia o institución y elige de una lista.
 *
 * Lo que devuelve es **público**: nombre, a qué pertenece (una institución o la
 * Comunidad), sus materias y una afinidad orientativa. Nunca correo, documento,
 * teléfono ni dirección. Solo aparecen docentes activos, con el correo
 * confirmado y con un vínculo activo, y nunca el propio solicitante.
 */
@Injectable()
export class DirectorioService {
  constructor(private readonly prisma: PrismaService) {}

  async buscar(
    usuarioId: number,
    filtros: {
      texto?: string;
      institucionId?: number;
      materia?: string;
      pagina?: number;
    },
  ): Promise<PaginaDelDirectorio> {
    const texto = (filtros.texto ?? '').trim().slice(0, TEXTO_MAXIMO);
    const materia = (filtros.materia ?? '').trim().slice(0, TEXTO_MAXIMO);
    const institucionId =
      filtros.institucionId != null && Number.isFinite(filtros.institucionId)
        ? Number(filtros.institucionId)
        : null;
    if (filtros.institucionId != null && institucionId === null) {
      throw new BadRequestException('La institución indicada no es válida.');
    }
    const pagina = this.paginaValida(filtros.pagina);

    const solicitante = await this.solicitante(usuarioId);
    const clavesPropias = new Set(solicitante.claves);

    const docentes = await this.prisma.docente.findMany({
      where: {
        usuarioId: { not: usuarioId },
        usuario: {
          activo: true,
          correoVerificado: true,
        },
        instituciones: {
          some: {
            activo: true,
            ...(institucionId != null ? { institucionId } : {}),
          },
        },
        ...(texto
          ? {
              OR: [
                {
                  usuario: {
                    nombres: { contains: texto, mode: 'insensitive' },
                  },
                },
                {
                  usuario: {
                    apellidoPaterno: { contains: texto, mode: 'insensitive' },
                  },
                },
                {
                  usuario: {
                    apellidoMaterno: { contains: texto, mode: 'insensitive' },
                  },
                },
                {
                  instituciones: {
                    some: {
                      activo: true,
                      institucion: {
                        nombre: { contains: texto, mode: 'insensitive' },
                      },
                    },
                  },
                },
                {
                  instituciones: {
                    some: {
                      activo: true,
                      asignaciones: {
                        some: {
                          materia: {
                            nombre: { contains: texto, mode: 'insensitive' },
                          },
                        },
                      },
                    },
                  },
                },
              ],
            }
          : {}),
        ...(materia
          ? {
              instituciones: {
                some: {
                  activo: true,
                  asignaciones: {
                    some: {
                      materia: {
                        nombre: { contains: materia, mode: 'insensitive' },
                      },
                    },
                  },
                },
              },
            }
          : {}),
      },
      select: {
        usuarioId: true,
        materiaPrincipal: true,
        usuario: {
          select: {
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
                id: true,
                nombre: true,
                tipo: true,
                esTemporal: true,
                codigoPais: true,
                pais: true,
              },
            },
            activo: true,
            asignaciones: {
              select: {
                materia: { select: { nombre: true, clave: true } },
              },
            },
          },
        },
      },
      orderBy: [{ usuario: { apellidoPaterno: 'asc' } }, { usuarioId: 'asc' }],
      skip: (pagina - 1) * TAMANO_PAGINA_DIRECTORIO,
      take: TAMANO_PAGINA_DIRECTORIO,
    });

    const total = await this.prisma.docente.count({
      where: {
        usuarioId: { not: usuarioId },
        usuario: { activo: true, correoVerificado: true },
        instituciones: {
          some: {
            activo: true,
            ...(institucionId != null ? { institucionId } : {}),
          },
        },
      },
    });

    return {
      items: docentes.map((fila) => this.aFila(fila, clavesPropias)),
      total,
      pagina,
      tamanoPagina: TAMANO_PAGINA_DIRECTORIO,
    };
  }

  /** Las materias del solicitante, para calcular la afinidad. */
  private async solicitante(usuarioId: number) {
    const docente = await this.prisma.docente.findUnique({
      where: { usuarioId },
      select: {
        materiaPrincipal: true,
        instituciones: {
          where: { activo: true },
          select: {
            asignaciones: { select: { materia: { select: { clave: true } } } },
          },
        },
      },
    });
    if (!docente) {
      throw new NotFoundException(
        'Solo un docente puede buscar en el directorio.',
      );
    }
    const claves = docente.instituciones.flatMap((vinculo) =>
      vinculo.asignaciones.map((asignacion) => asignacion.materia.clave),
    );
    if (docente.materiaPrincipal.trim()) {
      claves.push(claveDeMateria(docente.materiaPrincipal));
    }
    return { claves };
  }

  private aFila(
    fila: {
      usuarioId: number;
      materiaPrincipal: string;
      usuario: {
        nombres: string;
        apellidoPaterno: string;
        apellidoMaterno: string;
      };
      instituciones: {
        institucion: InstitucionComoPertenencia & {
          id: number;
          tipo?: string | null;
          pais: string;
          codigoPais: string;
        };
        asignaciones: { materia: { nombre: string; clave: string } }[];
      }[];
    },
    clavesPropias: Set<string>,
  ): DocenteDelDirectorio {
    // El vínculo que se enseña: la institución real si la hay; si no, la red.
    const vinculo =
      fila.instituciones.find((v) => !esComunidad(v.institucion)) ??
      fila.instituciones[0];
    const institucion = vinculo?.institucion ?? null;

    const materias = [
      ...new Set(
        fila.instituciones.flatMap((v) =>
          v.asignaciones.map((a) => a.materia.nombre),
        ),
      ),
    ];
    const claves = new Set(
      fila.instituciones.flatMap((v) =>
        v.asignaciones.map((a) => a.materia.clave),
      ),
    );
    if (fila.materiaPrincipal.trim()) {
      claves.add(claveDeMateria(fila.materiaPrincipal));
    }

    return {
      usuarioId: fila.usuarioId,
      nombre: [
        fila.usuario.nombres,
        fila.usuario.apellidoPaterno,
        fila.usuario.apellidoMaterno,
      ]
        .filter(Boolean)
        .join(' '),
      tipoPertenencia: esComunidad(institucion) ? 'COMUNIDAD' : 'INSTITUCION',
      institucion:
        institucion == null
          ? null
          : {
              id: institucion.id,
              nombre: nombreDePertenencia(institucion),
              tipo:
                institucion.tipo ??
                (institucion.esTemporal ? 'INSTITUCION' : 'INSTITUCION'),
            },
      materias,
      afinidad: this.afinidad(clavesPropias, claves),
    };
  }

  /**
   * Afinidad orientativa: compartir una materia es afinidad alta; tener materias
   * pero ninguna en común es baja; si a alguno le faltan datos, `SIN_DATO`.
   */
  private afinidad(propias: Set<string>, suyas: Set<string>): Afinidad {
    if (propias.size === 0 || suyas.size === 0) return 'SIN_DATO';
    for (const clave of suyas) {
      if (propias.has(clave)) return 'ALTA';
    }
    return 'BAJA';
  }

  private paginaValida(pagina?: number): number {
    if (pagina == null) return 1;
    const valor = Number(pagina);
    if (!Number.isFinite(valor) || valor < 1) {
      throw new BadRequestException('La página pedida no es válida.');
    }
    return Math.min(Math.floor(valor), MAXIMO_PAGINA);
  }
}

/** El nombre estable del tipo de la red, para no repetir la cadena. */
export const TIPO_RED = TIPO_COMUNIDAD;
