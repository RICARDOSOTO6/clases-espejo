/**
 * Asistente de reglas (e2e).
 *
 * Comprueba que la evaluación vive en el backend, que el catálogo se crea al
 * vuelo, que un docente puede evaluar sin administrar, y que solo la CACE puede
 * listar o cambiar el estado/orden de una regla.
 */
import request from 'supertest';
import { INestApplication } from '@nestjs/common';
import {
  autenticado,
  crearAppE2E,
  iniciarSesion,
  limpiarBase,
  sembrarBase,
  type AppE2E,
  type Semilla,
} from './base-e2e';
import { PrismaService } from '../src/prisma/prisma.service';

jest.setTimeout(120000);

describe('Asistente de reglas (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let semilla: Semilla;
  let tokenDocente: string;
  let tokenPresidencia: string;
  let tokenSecretaria: string;

  beforeAll(async () => {
    const e2e: AppE2E = await crearAppE2E();
    app = e2e.app;
    prisma = e2e.prisma;
    await limpiarBase(prisma);
    semilla = await sembrarBase(prisma);

    tokenDocente = await iniciarSesion(app, semilla.correos.docenteA);
    tokenPresidencia = await iniciarSesion(app, semilla.correos.presidencia);
    tokenSecretaria = await iniciarSesion(app, semilla.correos.secretaria);
  });

  afterAll(async () => {
    await app.close();
  });

  it('evalúa una solicitud en el backend y devuelve los códigos de regla', async () => {
    const respuesta = await request(app.getHttpServer())
      .post('/asistente-reglas/evaluar')
      .set(autenticado(tokenDocente))
      .send({
        ambito: 'SOLICITUD',
        contexto: {
          asignaciones: [
            { id: 1, institucion: 'Instituto A', materia: 'Matemáticas' },
          ],
          origenSeleccionadoId: 1,
          institucionDestinoId: 2,
          destinoNombre: 'Instituto B',
          destinoEsComunidad: false,
          docenteDestinoSeleccionado: false,
          materiaDestinoSeleccionada: true,
          titulo: 'Clase de fracciones',
          objetivo: 'Compartir fracciones con ambos grupos.',
          fechaPropuesta: '2026-12-22',
          fechaHoy: '2026-12-14',
          fechaMinima: '2026-12-22',
          diasMinimos: 8,
        },
      })
      .expect(201);

    expect(respuesta.body.ambito).toBe('SOLICITUD');
    expect(
      respuesta.body.sugerencias.map((s: { codigo: string }) => s.codigo),
    ).toEqual(['SOL-LISTO-01']);
  });

  it('rechaza un ámbito desconocido', async () => {
    await request(app.getHttpServer())
      .post('/asistente-reglas/evaluar')
      .set(autenticado(tokenDocente))
      .send({ ambito: 'OTRO', contexto: {} })
      .expect(400);
  });

  it('devuelve una pregunta a la vez en la entrevista de solicitud', async () => {
    const respuesta = await request(app.getHttpServer())
      .post('/asistente-reglas/entrevista')
      .set(autenticado(tokenDocente))
      .send({
        ambito: 'SOLICITUD',
        contexto: {
          asignaciones: [
            {
              id: 1,
              etiqueta: 'Instituto A · Matemáticas',
              institucion: 'Instituto A',
              materia: 'Matemáticas',
            },
          ],
          instituciones: [
            { id: 2, etiqueta: 'Instituto B (México)', tipo: 'INSTITUCION' },
          ],
          docentesRed: [],
          valores: {
            asignacionOrigenId: 1,
            institucionDestinoId: null,
            docenteDestinoUsuarioId: null,
            fechaPropuesta: '',
            titulo: '',
            objetivo: '',
          },
          fechaHoy: '2026-12-14',
          fechaMinima: '2026-12-22',
          diasMinimos: 8,
        },
      })
      .expect(201);
    expect(respuesta.body.completado).toBe(false);
    expect(respuesta.body.campo).toBe('destino');
  });

  it('impide a un docente administrar las reglas', async () => {
    await request(app.getHttpServer())
      .get('/asistente-reglas')
      .set(autenticado(tokenDocente))
      .expect(403);
  });

  it('permite a la presidencia listar el catálogo y desactivar una regla', async () => {
    const listado = await request(app.getHttpServer())
      .get('/asistente-reglas')
      .set(autenticado(tokenPresidencia))
      .expect(200);
    expect(listado.body.length).toBeGreaterThanOrEqual(45);
    expect(
      listado.body.some(
        (r: { codigo: string }) => r.codigo === 'SOL-ORIGEN-02',
      ),
    ).toBe(true);

    const desactivada = await request(app.getHttpServer())
      .patch('/asistente-reglas/SOL-ORIGEN-02')
      .set(autenticado(tokenPresidencia))
      .send({ activo: false })
      .expect(200);
    expect(desactivada.body.activo).toBe(false);

    const evaluacion = await request(app.getHttpServer())
      .post('/asistente-reglas/evaluar')
      .set(autenticado(tokenDocente))
      .send({
        ambito: 'SOLICITUD',
        contexto: {
          asignaciones: [
            { id: 1, institucion: 'Instituto A', materia: 'Matemáticas' },
            { id: 2, institucion: 'Instituto B', materia: 'Física' },
          ],
          origenSeleccionadoId: null,
          institucionDestinoId: 2,
          destinoNombre: 'Instituto B',
          destinoEsComunidad: false,
          docenteDestinoSeleccionado: false,
          materiaDestinoSeleccionada: true,
          titulo: 'Clase de fracciones',
          objetivo: 'Compartir fracciones con ambos grupos.',
          fechaPropuesta: '2026-12-22',
          fechaHoy: '2026-12-14',
          fechaMinima: '2026-12-22',
          diasMinimos: 8,
        },
      })
      .expect(201);
    expect(
      evaluacion.body.sugerencias.some(
        (s: { codigo: string }) => s.codigo === 'SOL-ORIGEN-02',
      ),
    ).toBe(false);

    await request(app.getHttpServer())
      .patch('/asistente-reglas/SOL-ORIGEN-02')
      .set(autenticado(tokenPresidencia))
      .send({ activo: true })
      .expect(200);
  });

  it('permite a la secretaría de la CACE consultar el catálogo', async () => {
    await request(app.getHttpServer())
      .get('/asistente-reglas')
      .set(autenticado(tokenSecretaria))
      .expect(200);
  });

  it('rechaza un orden negativo y una regla inexistente', async () => {
    await request(app.getHttpServer())
      .patch('/asistente-reglas/SOL-ORIGEN-02')
      .set(autenticado(tokenPresidencia))
      .send({ orden: -1 })
      .expect(400);

    await request(app.getHttpServer())
      .patch('/asistente-reglas/NO-EXISTE')
      .set(autenticado(tokenPresidencia))
      .send({ activo: false })
      .expect(404);
  });
});
