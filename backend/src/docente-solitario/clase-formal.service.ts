import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client';
import {
  ESTADO_PROYECTO_INICIAL,
  ESTADO_SESION_INICIAL,
  ESTADO_SOLICITUD_APROBADA,
} from '../common/estados';
import {
  sesionesGuardadas,
  type SesionBorrador,
} from '../common/docente-solitario';
import { problemaParaSumarDocente } from '../common/cupo';
import { esComunidad, esPertenenciaIndependiente } from '../common/comunidad';
import {
  DocenteSolitarioService,
  type ContextoIndependiente,
} from './docente-solitario.service';

/** Plataforma del proyecto recién creado (se completa dentro de la clase). */
const PLATAFORMA_POR_DEFINIR = 'Por definir';
const ROL_ORIGEN = 'ORIGEN';
const ROL_DESTINO = 'DESTINO';
/** Rol del tercer y cuarto docente (ProyectoDocente) y de su institución. */
const ROL_COLABORADOR = 'COLABORADOR';
const ROL_COLABORADORA = 'COLABORADORA';

/**
 * Lo que comparten las dos vías de emparejamiento: la URL privada de la fase 1
 * y la postulación aceptada de «Buscar par» (fase 2).
 *
 * En los dos casos el resultado es **la misma clase de siempre**: una solicitud
 * ya aprobada (la ruta solitaria no ejecuta las aprobaciones de agente), el
 * proyecto, los dos docentes, los dos participantes aprobados y las sesiones.
 * Tenerlo en un solo sitio evita que las dos vías creen clases distintas.
 */
@Injectable()
export class ClaseFormalService {
  constructor(private readonly solitario: DocenteSolitarioService) {}

  /**
   * Crea la clase espejo formal con exactamente dos docentes dentro de la
   * transacción de quien llama (para que la aceptación sea atómica).
   *
   * Cada docente recibe su materia y su asignación en **su** institución: la
   * técnica temporal si no tiene institución real, o la suya si la tiene.
   */
  async crearClaseFormal(
    tx: Prisma.TransactionClient,
    entrada: {
      /** Quien creó la clase (publicador o creador del borrador). */
      creador: ContextoIndependiente;
      /** Quien se une (aceptó la invitación o su postulación fue aceptada). */
      invitado: ContextoIndependiente;
      materia: string;
      titulo: string;
      objetivo: string;
      fechaInicio: Date;
      fechaFin: Date;
      enlaceVirtual?: string;
      sesiones: SesionBorrador[];
    },
  ): Promise<{ solicitudId: number; proyectoId: number }> {
    const { creador, invitado } = entrada;

    if (creador.docenteId === invitado.docenteId) {
      throw new BadRequestException(
        'Una clase espejo necesita dos docentes distintos.',
      );
    }

    const origen = await this.solitario.materiaYAsignacion(
      tx,
      creador,
      entrada.materia,
    );
    const destino = await this.solitario.materiaYAsignacion(
      tx,
      invitado,
      entrada.materia,
    );

    const solicitud = await tx.solicitudClaseEspejo.create({
      data: {
        asignacionOrigenId: origen.asignacion.id,
        asignacionDestinoId: destino.asignacion.id,
        institucionDestinoId: invitado.institucionId,
        materiaDestinoId: destino.materia.id,
        titulo: entrada.titulo,
        objetivo: entrada.objetivo,
        fechaPropuesta: entrada.fechaInicio,
        // Las dos partes ya se entendieron (por la URL privada o por la
        // postulación aceptada): no pasa por las revisiones de agente.
        estado: ESTADO_SOLICITUD_APROBADA,
      },
    });

    const proyecto = await tx.proyectoClaseEspejo.create({
      data: {
        solicitudId: solicitud.id,
        estado: ESTADO_PROYECTO_INICIAL,
        fechaInicio: entrada.fechaInicio,
        fechaFin: entrada.fechaFin,
        plataforma: PLATAFORMA_POR_DEFINIR,
      },
    });

    await tx.proyectoDocente.createMany({
      data: [
        {
          proyectoId: proyecto.id,
          asignacionDocenteId: origen.asignacion.id,
          rol: ROL_ORIGEN,
        },
        {
          proyectoId: proyecto.id,
          asignacionDocenteId: destino.asignacion.id,
          rol: ROL_DESTINO,
        },
      ],
    });

    // Los participantes son la fuente de verdad para la lista de alumnos y para
    // los certificados: nacen aprobados, como en cualquier clase institucional.
    // Fase 6.8: si la institución es la **red**, el participante es la persona y
    // cada miembro tiene el suyo (y su propia lista de alumnos). En una institución
    // real sigue siendo uno por clase, aunque entren dos docentes.
    const [redCreador, redInvitado] = await Promise.all([
      this.esLaRed(tx, creador.institucionId),
      this.esLaRed(tx, invitado.institucionId),
    ]);
    await tx.proyectoParticipante.createMany({
      data: [
        {
          proyectoId: proyecto.id,
          institucionId: creador.institucionId,
          docenteInstitucionId: creador.docenteInstitucionId,
          esRed: redCreador,
          rol: ROL_ORIGEN,
          estado: 'APROBADA',
        },
        {
          proyectoId: proyecto.id,
          institucionId: invitado.institucionId,
          docenteInstitucionId: invitado.docenteInstitucionId,
          esRed: redInvitado,
          rol: ROL_DESTINO,
          estado: 'APROBADA',
        },
      ],
      skipDuplicates: true,
    });

    const sesiones = sesionesGuardadas(entrada.sesiones);
    if (sesiones.length > 0) {
      await tx.sesion.createMany({
        data: sesiones.map((sesion) => ({
          proyectoId: proyecto.id,
          titulo: sesion.titulo,
          fechaHora: new Date(sesion.fechaHora),
          duracionMinutos: sesion.duracionMinutos,
          enlaceVirtual: sesion.enlaceVirtual || (entrada.enlaceVirtual ?? ''),
          estado: ESTADO_SESION_INICIAL,
        })),
      });
    }

    return { solicitudId: solicitud.id, proyectoId: proyecto.id };
  }

  /**
   * Suma un docente más a una clase que ya existe (fase 4).
   *
   * La clase se crea con el primer docente que entra y, a partir de ahí, los
   * demás se van sumando aquí: la solicitud, el proyecto y las sesiones son los
   * mismos (las sesiones son compartidas). Se comprueba todo lo que la guía pide
   * —cupo, que no esté ya dentro y el tope por institución— antes de escribir
   * nada, y todo ocurre dentro de la transacción de quien llama.
   *
   * La institución del que entra **no** crea un participante nuevo si su
   * institución ya participa: la lista de alumnos y los sellos son por
   * institución, no por docente.
   */
  async sumarDocente(
    tx: Prisma.TransactionClient,
    entrada: {
      proyectoId: number;
      /** El docente que entra (aceptó la invitación o su postulación). */
      docente: ContextoIndependiente;
      materia: string;
      /** Docentes en total que admite la clase, contando al creador. */
      cupo: number;
      /** `true` cuando su institución es la técnica de un docente sin institución. */
      esIndependiente?: boolean;
    },
  ): Promise<{ proyectoId: number; docenteId: number }> {
    const proyecto = await tx.proyectoClaseEspejo.findUnique({
      where: { id: entrada.proyectoId },
      select: {
        id: true,
        docentes: {
          select: {
            asignacionDocente: {
              select: {
                docenteInstitucion: {
                  select: { docenteId: true, institucionId: true },
                },
              },
            },
          },
        },
        participantes: {
          where: { estado: 'APROBADA' },
          select: {
            institucionId: true,
            docenteInstitucionId: true,
            rol: true,
          },
        },
      },
    });
    if (!proyecto) {
      throw new NotFoundException('Esa clase ya no existe.');
    }

    const docentesDentro = proyecto.docentes.map(
      (fila) => fila.asignacionDocente.docenteInstitucion.docenteId,
    );
    // El tope por institución cuenta **docentes**, no participaciones: una
    // institución con un participante puede tener dos docentes dentro.
    const docentesDeLaInstitucion = proyecto.docentes.filter(
      (fila) =>
        fila.asignacionDocente.docenteInstitucion.institucionId ===
        entrada.docente.institucionId,
    ).length;
    // Fase 6: la Comunidad **no** bloquea el cupo. Sus integrantes cuentan como
    // independientes, así que el máximo de dos por institución no se les aplica y
    // pueden formar una clase de tres o de cuatro.
    const institucionDeQuienEntra = await tx.institucion.findUnique({
      where: { id: entrada.docente.institucionId },
      select: { tipo: true, esTemporal: true },
    });
    const problema = problemaParaSumarDocente({
      cupo: entrada.cupo,
      docentes: docentesDentro.length,
      yaEstaDentro: docentesDentro.includes(entrada.docente.docenteId),
      docentesDeSuInstitucion: docentesDeLaInstitucion,
      esIndependiente: esPertenenciaIndependiente(institucionDeQuienEntra),
    });
    if (problema) {
      throw new ConflictException(problema);
    }

    const { asignacion } = await this.solitario.materiaYAsignacion(
      tx,
      entrada.docente,
      entrada.materia,
    );

    await tx.proyectoDocente.create({
      data: {
        proyectoId: proyecto.id,
        asignacionDocenteId: asignacion.id,
        // ORIGEN y DESTINO son los dos de siempre; los que se suman después
        // entran como COLABORADOR, que es como el modelo nombra al tercero.
        rol: ROL_COLABORADOR,
      },
    });

    // Fase 6.8: en la red el participante es la **persona**, así que cada miembro
    // añade el suyo; en una institución real basta con que ya esté la institución.
    const esRedDeQuienEntra = await this.esLaRed(
      tx,
      entrada.docente.institucionId,
    );
    const yaParticipa = proyecto.participantes.some((fila) =>
      esRedDeQuienEntra
        ? fila.docenteInstitucionId === entrada.docente.docenteInstitucionId
        : fila.institucionId === entrada.docente.institucionId,
    );
    if (!yaParticipa) {
      await tx.proyectoParticipante.create({
        data: {
          proyectoId: proyecto.id,
          institucionId: entrada.docente.institucionId,
          docenteInstitucionId: entrada.docente.docenteInstitucionId,
          esRed: esRedDeQuienEntra,
          rol: ROL_COLABORADORA,
          estado: 'APROBADA',
        },
      });
    }

    return { proyectoId: proyecto.id, docenteId: entrada.docente.docenteId };
  }
  /** ¿Esta institución es la Comunidad? Entonces se cuenta por persona. */
  private async esLaRed(
    tx: Prisma.TransactionClient,
    institucionId: number,
  ): Promise<boolean> {
    const institucion = await tx.institucion.findUnique({
      where: { id: institucionId },
      select: { tipo: true, esTemporal: true },
    });
    return esComunidad(institucion);
  }
}
