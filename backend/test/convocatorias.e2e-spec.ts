/**
 * Flujo crítico de la fase 2: publicar una clase en «Buscar par» y encontrar
 * pareja sin la CACE.
 *
 * Cubre los criterios de aceptación de la guía (§16): el tablero solo muestra
 * publicaciones vigentes, los filtros, una sola postulación por docente, el
 * rechazo no crea clase, la aceptación sí y cierra la publicación, la CACE puede
 * ocultar y cerrar dejando rastro, y lo demás sigue en pie.
 *
 * No levanta el puerto 3001: usa la aplicación en proceso y la base `_test`.
 */
import request from 'supertest';
import { INestApplication } from '@nestjs/common';
import {
  autenticado,
  crearAppE2E,
  fechaFutura,
  iniciarSesion,
  limpiarBase,
  sembrarBase,
  type AppE2E,
  type CorreoSimulado,
  type Semilla,
} from './base-e2e';
import type { PrismaService } from '../src/prisma/prisma.service';

jest.setTimeout(120000);

describe('Fase 2: publicar clase y buscar par', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let correo: CorreoSimulado;
  let semilla: Semilla;

  const dia = (dias: number): string =>
    fechaFutura(dias).toISOString().slice(0, 10);
  const instante = (dias: number, hora: number): string => {
    const fecha = fechaFutura(dias);
    fecha.setUTCHours(hora, 0, 0, 0);
    return fecha.toISOString();
  };

  const altaSolo = {
    nombres: '',
    apellidoPaterno: 'Prueba',
    apellidoMaterno: 'Fase',
    pais: 'México',
    codigoPais: 'MX',
    materiaPrincipal: 'Matemáticas',
    gradoAcademico: 'Maestría',
    especialidad: 'Educación',
    password: 'PracticaSegura12',
    aceptaAviso: true,
  };

  const tokenConfirmacionDe = (destinatario: string): string => {
    const llamada = [...correo.llamadas]
      .reverse()
      .find(
        (l) =>
          l.metodo === 'sendConfirmacionCorreo' &&
          l.argumentos[0] === destinatario,
      );
    const valor = llamada?.argumentos[1];
    return typeof valor === 'string' ? valor : '';
  };

  /** Da de alta a un docente sin institución y devuelve su token de sesión. */
  const docenteSolitario = async (
    direccion: string,
    nombres: string,
  ): Promise<string> => {
    await request(app.getHttpServer())
      .post('/auth/registro-docente-solitario')
      .send({ ...altaSolo, nombres, correo: direccion })
      .expect(201);

    await request(app.getHttpServer())
      .get('/auth/confirmar-correo')
      .query({ token: tokenConfirmacionDe(direccion) })
      .expect(200);

    return iniciarSesion(app, direccion, altaSolo.password);
  };

  /** Una publicación completa lista para guardar (todavía sin crear). */
  const publicacion = (extra: Record<string, unknown> = {}) => ({
    titulo: 'Álgebra en dos países',
    materia: 'Matemáticas',
    nivelEducativo: 'Bachillerato',
    objetivo:
      'Resolver ecuaciones de segundo grado en equipos mixtos de dos países.',
    pais: 'México',
    idioma: 'Español',
    modalidad: 'Virtual',
    fechaInicio: dia(20),
    fechaFin: dia(24),
    alumnosAproximados: 30,
    requisitos: 'Cuaderno y calculadora',
    sesiones: [
      { titulo: 'Sesión 1', fechaHora: instante(20, 17), duracionMinutos: 90 },
      { titulo: 'Sesión 2', fechaHora: instante(22, 17), duracionMinutos: 60 },
    ],
    ...extra,
  });

  const crearPublicacion = async (
    token: string,
    extra: Record<string, unknown> = {},
  ) => {
    const respuesta = await request(app.getHttpServer())
      .post('/convocatorias')
      .set(autenticado(token))
      .send(publicacion(extra))
      .expect(201);
    return respuesta.body as { id: number; estado: string };
  };

  const publicar = async (token: string, id: number, vigenciaDias = 30) => {
    const respuesta = await request(app.getHttpServer())
      .post(`/convocatorias/${id}/publicar`)
      .set(autenticado(token))
      .send({ vigenciaDias })
      .expect(201);
    return respuesta.body as { id: number; estado: string; expiraEn: string };
  };

  let ana: string;
  let beto: string;
  let carla: string;
  let docenteInstitucional: string;
  let presidencia: string;

  beforeAll(async () => {
    const e2e: AppE2E = await crearAppE2E();
    app = e2e.app;
    prisma = e2e.prisma;
    correo = e2e.correo;

    await limpiarBase(prisma);
    semilla = await sembrarBase(prisma);

    ana = await docenteSolitario('ana.fase2@prueba.mx', 'Ana');
    beto = await docenteSolitario('beto.fase2@prueba.mx', 'Beto');
    carla = await docenteSolitario('carla.fase2@prueba.mx', 'Carla');
    docenteInstitucional = await iniciarSesion(app, semilla.correos.docenteA);
    presidencia = await iniciarSesion(app, semilla.correos.presidencia);
  });

  afterAll(async () => {
    await app.close();
  });

  it('un borrador no sale en el tablero y solo lo ve su autor', async () => {
    const creada = await crearPublicacion(ana);
    expect(creada.estado).toBe('BORRADOR');

    const tablero = await request(app.getHttpServer())
      .get('/convocatorias')
      .set(autenticado(beto))
      .expect(200);
    expect(
      (tablero.body as { id: number }[]).some((f) => f.id === creada.id),
    ).toBe(false);

    await request(app.getHttpServer())
      .get(`/convocatorias/${creada.id}`)
      .set(autenticado(beto))
      .expect(404);

    const mias = await request(app.getHttpServer())
      .get('/convocatorias/mias')
      .set(autenticado(ana))
      .expect(200);
    expect((mias.body as { id: number }[]).map((f) => f.id)).toContain(
      creada.id,
    );

    // Se borra para no gastar el tope de publicaciones activas.
    await request(app.getHttpServer())
      .delete(`/convocatorias/${creada.id}`)
      .set(autenticado(ana))
      .expect(200);
  });

  it('al publicar sale en el tablero con filtros y vigencia de 30 días', async () => {
    const creada = await crearPublicacion(ana, {
      titulo: 'Química en la frontera',
      materia: 'Química',
      nivelEducativo: 'Licenciatura',
      pais: 'Colombia',
    });
    const publicada = await publicar(ana, creada.id);
    expect(publicada.estado).toBe('PUBLICADA');

    const dias =
      (new Date(publicada.expiraEn).getTime() - Date.now()) /
      (24 * 3600 * 1000);
    expect(Math.round(dias)).toBe(30);

    // Cualquier docente lo ve…
    const tablero = await request(app.getHttpServer())
      .get('/convocatorias')
      .set(autenticado(beto))
      .expect(200);
    const fila = (
      tablero.body as { id: number; docente: { institucion: string | null } }[]
    ).find((f) => f.id === creada.id);
    expect(fila).toBeTruthy();
    // …y de un docente sin institución no se publica institución alguna.
    expect(fila!.docente.institucion).toBeNull();

    // Filtros: país, materia, nivel y fecha.
    const porPais = await request(app.getHttpServer())
      .get('/convocatorias')
      .query({ pais: 'Colombia' })
      .set(autenticado(beto))
      .expect(200);
    expect((porPais.body as { id: number }[]).map((f) => f.id)).toContain(
      creada.id,
    );

    const otroPais = await request(app.getHttpServer())
      .get('/convocatorias')
      .query({ pais: 'Argentina' })
      .set(autenticado(beto))
      .expect(200);
    expect((otroPais.body as { id: number }[]).map((f) => f.id)).not.toContain(
      creada.id,
    );

    const porNivel = await request(app.getHttpServer())
      .get('/convocatorias')
      .query({ nivelEducativo: 'Licenciatura', materia: 'Química' })
      .set(autenticado(beto))
      .expect(200);
    expect((porNivel.body as { id: number }[]).map((f) => f.id)).toContain(
      creada.id,
    );

    const porFecha = await request(app.getHttpServer())
      .get('/convocatorias')
      .query({ desde: dia(19), hasta: dia(21) })
      .set(autenticado(beto))
      .expect(200);
    expect((porFecha.body as { id: number }[]).map((f) => f.id)).toContain(
      creada.id,
    );

    const fueraDeRango = await request(app.getHttpServer())
      .get('/convocatorias')
      .query({ desde: dia(40) })
      .set(autenticado(beto))
      .expect(200);
    expect(
      (fueraDeRango.body as { id: number }[]).map((f) => f.id),
    ).not.toContain(creada.id);

    // Un docente institucional también ve el tablero.
    await request(app.getHttpServer())
      .get('/convocatorias')
      .set(autenticado(docenteInstitucional))
      .expect(200);

    await request(app.getHttpServer())
      .delete(`/convocatorias/${creada.id}`)
      .set(autenticado(ana))
      .expect(200);
  });

  it('una publicación del docente institucional lleva su institución', async () => {
    const creada = await crearPublicacion(docenteInstitucional, {
      titulo: 'Derecho comparado',
      materia: 'Derecho',
    });
    await publicar(docenteInstitucional, creada.id);

    const detalle = await request(app.getHttpServer())
      .get(`/convocatorias/${creada.id}`)
      .set(autenticado(beto))
      .expect(200);
    expect(detalle.body.docente.institucion).toBeTruthy();
    expect(detalle.body.docente.institucion).toContain('Prueba');

    await request(app.getHttpServer())
      .post(`/convocatorias/${creada.id}/cerrar`)
      .set(autenticado(docenteInstitucional))
      .send({ motivo: 'Ya tengo pareja' })
      .expect(201);
  });

  it('no puede postularse a su propia publicación ni dos veces a la misma', async () => {
    const creada = await crearPublicacion(ana);
    await publicar(ana, creada.id);

    await request(app.getHttpServer())
      .post(`/convocatorias/${creada.id}/postulaciones`)
      .set(autenticado(ana))
      .send({ mensaje: 'Me interesa mucho dar esta clase conmigo mismo.' })
      .expect(400);

    // El mensaje tampoco puede llevar datos de contacto.
    await request(app.getHttpServer())
      .post(`/convocatorias/${creada.id}/postulaciones`)
      .set(autenticado(beto))
      .send({ mensaje: 'Escríbeme a beto@correo.com y lo hablamos con calma.' })
      .expect(400);

    const primera = await request(app.getHttpServer())
      .post(`/convocatorias/${creada.id}/postulaciones`)
      .set(autenticado(beto))
      .send({
        mensaje: 'Doy química y me gustaría coordinar esta clase contigo.',
      })
      .expect(201);
    expect(primera.body.estado).toBe('CON_POSTULACIONES');
    expect(primera.body.miPostulacion.estado).toBe('ENVIADA');

    await request(app.getHttpServer())
      .post(`/convocatorias/${creada.id}/postulaciones`)
      .set(autenticado(beto))
      .send({ mensaje: 'Insisto: me gustaría coordinar esta clase contigo.' })
      .expect(409);

    // El publicador ve la postulación; el resto no.
    const recibidas = await request(app.getHttpServer())
      .get(`/convocatorias/${creada.id}/postulaciones`)
      .set(autenticado(ana))
      .expect(200);
    expect(recibidas.body).toHaveLength(1);
    expect(recibidas.body[0].estado).toBe('ENVIADA');

    await request(app.getHttpServer())
      .get(`/convocatorias/${creada.id}/postulaciones`)
      .set(autenticado(carla))
      .expect(403);

    // Rechazar no crea ninguna clase y la publicación vuelve a PUBLICADA.
    await request(app.getHttpServer())
      .post(
        `/convocatorias/${creada.id}/postulaciones/${recibidas.body[0].id}/rechazar`,
      )
      .set(autenticado(ana))
      .send({ motivo: 'Ya tenía a otra persona' })
      .expect(201);

    const tras = await request(app.getHttpServer())
      .get(`/convocatorias/${creada.id}`)
      .set(autenticado(ana))
      .expect(200);
    expect(tras.body.estado).toBe('PUBLICADA');
    expect(tras.body.proyectoId).toBeNull();
    expect(tras.body.postulacionesPendientes).toBe(0);

    const clases = await prisma.proyectoClaseEspejo.count();
    expect(clases).toBe(0);

    await request(app.getHttpServer())
      .delete(`/convocatorias/${creada.id}`)
      .set(autenticado(ana))
      .expect(200);
  });

  it('el interesado puede retirar su postulación', async () => {
    const creada = await crearPublicacion(ana);
    await publicar(ana, creada.id);

    const postulacion = await request(app.getHttpServer())
      .post(`/convocatorias/${creada.id}/postulaciones`)
      .set(autenticado(carla))
      .send({
        mensaje: 'Me interesa la clase; puedo aportar ejercicios resueltos.',
      })
      .expect(201);

    await request(app.getHttpServer())
      .delete(
        `/convocatorias/${creada.id}/postulaciones/${postulacion.body.miPostulacion.id}`,
      )
      .set(autenticado(carla))
      .expect(200);

    const detalle = await request(app.getHttpServer())
      .get(`/convocatorias/${creada.id}`)
      .set(autenticado(ana))
      .expect(200);
    expect(detalle.body.estado).toBe('PUBLICADA');

    await request(app.getHttpServer())
      .delete(`/convocatorias/${creada.id}`)
      .set(autenticado(ana))
      .expect(200);
  });

  it('aceptar crea la clase con dos docentes y cierra la publicación', async () => {
    const creada = await crearPublicacion(ana);
    await publicar(ana, creada.id);

    await request(app.getHttpServer())
      .post(`/convocatorias/${creada.id}/postulaciones`)
      .set(autenticado(beto))
      .send({
        mensaje: 'Doy matemáticas y me gustaría coordinar esta clase contigo.',
      })
      .expect(201);
    const segunda = await request(app.getHttpServer())
      .post(`/convocatorias/${creada.id}/postulaciones`)
      .set(autenticado(carla))
      .send({
        mensaje: 'También me interesa: puedo aportar material del laboratorio.',
      })
      .expect(201);
    expect(segunda.body.postulacionesPendientes).toBe(2);

    const recibidas = await request(app.getHttpServer())
      .get(`/convocatorias/${creada.id}/postulaciones`)
      .set(autenticado(ana))
      .expect(200);
    const deBeto = (
      recibidas.body as { id: number; docente: { nombre: string } }[]
    ).find((p) => p.docente.nombre.includes('Beto'));
    expect(deBeto).toBeTruthy();

    const aceptada = await request(app.getHttpServer())
      .post(`/convocatorias/${creada.id}/postulaciones/${deBeto!.id}/aceptar`)
      .set(autenticado(ana))
      .expect(201);
    const proyectoId = aceptada.body.proyectoId as number;
    expect(proyectoId).toBeTruthy();

    // La clase es la misma de la fase 1: solicitud aprobada, dos docentes, dos
    // participantes aprobados y las dos sesiones del borrador.
    const proyecto = await prisma.proyectoClaseEspejo.findUniqueOrThrow({
      where: { id: proyectoId },
      select: {
        solicitud: { select: { estado: true } },
        docentes: { select: { id: true } },
        participantes: { select: { estado: true } },
        sesiones: { select: { titulo: true, duracionMinutos: true } },
      },
    });
    expect(proyecto.solicitud.estado).toBe('APROBADA');
    expect(proyecto.docentes).toHaveLength(2);
    // Fase 6: los dos docentes son de la red, así que la clase tiene **un**
    // participante (la Comunidad) con dos docentes dentro, igual que dos docentes
    // de la misma institución. El cupo se cuenta por docentes, no por participantes.
    // Fase 6.8: en la red el participante es la persona, así que son dos.
    expect(proyecto.participantes).toHaveLength(2);
    expect(proyecto.participantes.every((p) => p.estado === 'APROBADA')).toBe(
      true,
    );
    expect(proyecto.sesiones).toHaveLength(2);

    // La publicación queda emparejada, fuera del tablero y sin pendientes.
    const detalle = await request(app.getHttpServer())
      .get(`/convocatorias/${creada.id}`)
      .set(autenticado(ana))
      .expect(200);
    expect(detalle.body.estado).toBe('EMPAREJADA');
    expect(detalle.body.proyectoId).toBe(proyectoId);
    expect(detalle.body.postulacionesPendientes).toBe(0);

    const tablero = await request(app.getHttpServer())
      .get('/convocatorias')
      .set(autenticado(carla))
      .expect(200);
    expect((tablero.body as { id: number }[]).map((f) => f.id)).not.toContain(
      creada.id,
    );

    // Las demás postulaciones quedaron rechazadas, no borradas.
    const otras = await prisma.postulacionConvocatoria.findFirstOrThrow({
      where: { convocatoriaId: creada.id, estado: 'RECHAZADA' },
      orderBy: { creadoEn: 'desc' },
      select: { estado: true, motivo: true },
    });
    expect(otras.estado).toBe('RECHAZADA');
    // Con el cupo lleno, las que esperaban quedan sin efecto por esa razón
    // (fase 4: la publicación puede tener más de dos docentes).
    expect(otras.motivo).toContain('cupo');

    // Una publicación emparejada ya no se vuelve a publicar.
    await request(app.getHttpServer())
      .post(`/convocatorias/${creada.id}/publicar`)
      .set(autenticado(ana))
      .send({})
      .expect(409);
  });

  it('una publicación vencida desaparece del tablero', async () => {
    const creada = await crearPublicacion(ana);
    await publicar(ana, creada.id);

    await prisma.convocatoriaClase.update({
      where: { id: creada.id },
      data: { expiraEn: new Date(Date.now() - 60_000) },
    });

    const tablero = await request(app.getHttpServer())
      .get('/convocatorias')
      .set(autenticado(beto))
      .expect(200);
    expect((tablero.body as { id: number }[]).map((f) => f.id)).not.toContain(
      creada.id,
    );

    const detalle = await request(app.getHttpServer())
      .get(`/convocatorias/${creada.id}`)
      .set(autenticado(ana))
      .expect(200);
    expect(detalle.body.estado).toBe('VENCIDA');

    await request(app.getHttpServer())
      .post(`/convocatorias/${creada.id}/postulaciones`)
      .set(autenticado(beto))
      .send({
        mensaje: 'Llego tarde: intento postularme a una clase ya vencida.',
      })
      .expect(409);
  });

  it('cerrar deja las postulaciones pendientes sin efecto', async () => {
    const creada = await crearPublicacion(ana);
    await publicar(ana, creada.id);

    await request(app.getHttpServer())
      .post(`/convocatorias/${creada.id}/postulaciones`)
      .set(autenticado(carla))
      .send({ mensaje: 'Me interesa, pero todavía no me decido del todo.' })
      .expect(201);

    const cerrada = await request(app.getHttpServer())
      .post(`/convocatorias/${creada.id}/cerrar`)
      .set(autenticado(ana))
      .send({ motivo: 'Cambiaron las fechas' })
      .expect(201);
    expect(cerrada.body.estado).toBe('CERRADA');
    expect(cerrada.body.motivoCierre).toBe('Cambiaron las fechas');

    const postulacion = await prisma.postulacionConvocatoria.findFirstOrThrow({
      where: { convocatoriaId: creada.id },
      select: { estado: true },
    });
    expect(postulacion.estado).toBe('VENCIDA');
  });

  it('la CACE puede ocultar y cerrar con motivo, y queda el rastro', async () => {
    const creada = await crearPublicacion(ana);
    await publicar(ana, creada.id);

    const lista = await request(app.getHttpServer())
      .get('/cace/convocatorias')
      .set(autenticado(presidencia))
      .expect(200);
    expect((lista.body as { id: number }[]).map((f) => f.id)).toContain(
      creada.id,
    );

    // Un docente no entra a la moderación.
    await request(app.getHttpServer())
      .get('/cace/convocatorias')
      .set(autenticado(beto))
      .expect(403);

    // Ocultar exige motivo.
    await request(app.getHttpServer())
      .post(`/cace/convocatorias/${creada.id}/ocultar`)
      .set(autenticado(presidencia))
      .send({})
      .expect(400);

    await request(app.getHttpServer())
      .post(`/cace/convocatorias/${creada.id}/ocultar`)
      .set(autenticado(presidencia))
      .send({ motivo: 'Datos de contacto en el objetivo' })
      .expect(201);

    const tablero = await request(app.getHttpServer())
      .get('/convocatorias')
      .set(autenticado(beto))
      .expect(200);
    expect((tablero.body as { id: number }[]).map((f) => f.id)).not.toContain(
      creada.id,
    );

    // La CACE la cierra con motivo y queda quién.
    await request(app.getHttpServer())
      .post(`/cace/convocatorias/${creada.id}/cerrar`)
      .set(autenticado(presidencia))
      .send({ motivo: 'Publicación duplicada' })
      .expect(201);

    const auditoria = await prisma.convocatoriaClase.findUniqueOrThrow({
      where: { id: creada.id },
      select: {
        estado: true,
        motivoCierre: true,
        oculta: true,
        ocultaPorUsuarioId: true,
      },
    });
    expect(auditoria.estado).toBe('CERRADA');
    expect(auditoria.motivoCierre).toBe('CACE: Publicación duplicada');
    expect(auditoria.oculta).toBe(true);
    expect(auditoria.ocultaPorUsuarioId).toBe(semilla.usuarioPresidencia);
  });

  it('tope de tres publicaciones activas por docente', async () => {
    const creadas: number[] = [];
    for (let i = 0; i < 3; i += 1) {
      const creada = await crearPublicacion(carla, {
        titulo: `Publicación número ${i + 1} de Carla`,
        materia: `Materia ${i + 1}`,
      });
      await publicar(carla, creada.id);
      creadas.push(creada.id);
    }

    await request(app.getHttpServer())
      .post('/convocatorias')
      .set(autenticado(carla))
      .send(
        publicacion({
          titulo: 'Una cuarta publicación de más',
          materia: 'Otra',
        }),
      )
      .expect(409);

    for (const id of creadas) {
      await request(app.getHttpServer())
        .post(`/convocatorias/${id}/cerrar`)
        .set(autenticado(carla))
        .send({})
        .expect(201);
    }
  });

  it('un agente no entra al tablero de «Buscar par»', async () => {
    const tokenAgente = await iniciarSesion(app, semilla.correos.agenteA);
    await request(app.getHttpServer())
      .get('/convocatorias')
      .set(autenticado(tokenAgente))
      .expect(403);
  });

  it('sin sesión no se ve el tablero ni se puede publicar', async () => {
    await request(app.getHttpServer()).get('/convocatorias').expect(401);
    await request(app.getHttpServer())
      .post('/convocatorias')
      .send(publicacion())
      .expect(401);
  });
});
