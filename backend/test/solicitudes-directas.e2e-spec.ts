/**
 * Fase 6.4 · Solicitudes dirigidas y aviso institucional de solo lectura.
 *
 * La matriz de la guía para este bloque:
 *
 * - a una institución se la asigna la institución y la confirma el docente;
 * - una solicitud **directa** a un docente con institución deja **aviso visible**
 *   a esa institución y ella **no** puede aprobarla, rechazarla ni asignarla;
 * - una solicitud directa a un miembro de la red **no** genera aviso a nadie;
 * - la institución no es un destino válido si está archivada, sin aprobar o si es
 *   la propia Comunidad;
 * - un docente inactivo o con el correo sin confirmar no puede ser destino;
 * - nadie resuelve la solicitud de otro.
 *
 * No levanta el puerto 3001: usa la aplicación en proceso y la base `_test`.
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
import type { PrismaService } from '../src/prisma/prisma.service';
import { ComunidadService } from '../src/comunidad/comunidad.service';
import bcrypt from 'bcrypt';

jest.setTimeout(120000);

describe('Fase 6.4: solicitudes dirigidas y aviso institucional', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let semilla: Semilla;
  let ana: string;
  let docenteA: string;
  let agenteA: string;

  const propuesta = {
    titulo: 'Proporciones entre dos aulas',
    materia: 'Matemáticas',
    nivelEducativo: 'Secundaria',
    objetivo:
      'Comparar cómo se resuelven las proporciones en dos países con el mismo método.',
    mensaje: 'Me gustaría coordinar una clase espejo sobre proporciones.',
  };

  const enviar = (token: string, cuerpo: Record<string, unknown>) =>
    request(app.getHttpServer())
      .post('/solicitudes-colaboracion')
      .set(autenticado(token))
      .send(cuerpo);

  beforeAll(async () => {
    const e2e: AppE2E = await crearAppE2E();
    app = e2e.app;
    prisma = e2e.prisma;
    await limpiarBase(prisma);
    semilla = await sembrarBase(prisma);
    // La Comunidad se crea al arrancar la aplicación, pero `limpiarBase` vacía la
    // base después: se vuelve a dejar creada antes de usarla.
    const comunidadService = app.get(ComunidadService);
    comunidadService.olvidar();
    await comunidadService.asegurar();
    docenteA = await iniciarSesion(app, semilla.correos.docenteA);
    agenteA = await iniciarSesion(app, semilla.correos.agenteA);

    // Una docente de la red, con su vínculo a la Comunidad.
    const usuario = await prisma.usuario.create({
      data: {
        nombres: 'Ana',
        apellidoPaterno: 'Sola',
        apellidoMaterno: 'Prueba',
        dni: 'SOLO-FASE64-1',
        tipoDocumento: 'Otro',
        correo: 'ana.fase64@prueba.mx',
        passwordHash: await bcrypt.hash('PruebaSegura2026', 4),
        activo: true,
        correoVerificado: true,
      },
    });
    const comunidad = await prisma.institucion.findFirstOrThrow({
      where: { tipo: 'COMUNIDAD' },
      select: { id: true },
    });
    const docente = await prisma.docente.create({
      data: {
        usuarioId: usuario.id,
        gradoAcademico: 'Maestría',
        especialidad: 'Matemáticas',
        materiaPrincipal: 'Matemáticas',
        pais: 'México',
        codigoPais: 'MX',
      },
    });
    await prisma.docenteInstitucion.create({
      data: {
        docenteId: docente.id,
        institucionId: comunidad.id,
        numeroEmpleado: `COMUNIDAD-${docente.id}`,
        activo: true,
      },
    });
    ana = await iniciarSesion(app, 'ana.fase64@prueba.mx');
  });

  afterAll(async () => {
    await app.close();
  });

  it('la red no es un destino institucional', async () => {
    const comunidad = await prisma.institucion.findFirstOrThrow({
      where: { tipo: 'COMUNIDAD' },
      select: { id: true },
    });
    const respuesta = await enviar(ana, {
      ...propuesta,
      destinoTipo: 'INSTITUCION',
      institucionDestinoId: comunidad.id,
    });
    expect(respuesta.status).toBe(400);
    expect(String(respuesta.body.message)).toMatch(/no existe|no recibe/i);
  });

  it('una institución archivada no recibe solicitudes', async () => {
    await prisma.institucion.update({
      where: { id: semilla.institucionBId },
      data: { archivadaEn: new Date() },
    });
    const respuesta = await enviar(ana, {
      ...propuesta,
      destinoTipo: 'INSTITUCION',
      institucionDestinoId: semilla.institucionBId,
    });
    expect(respuesta.status).toBe(400);
    await prisma.institucion.update({
      where: { id: semilla.institucionBId },
      data: { archivadaEn: null },
    });
  });

  it('un docente inactivo no es un destino válido', async () => {
    await prisma.usuario.update({
      where: { id: semilla.usuarioDocenteB },
      data: { activo: false },
    });
    const respuesta = await enviar(ana, {
      ...propuesta,
      destinoTipo: 'DOCENTE',
      docenteDestinoUsuarioId: semilla.usuarioDocenteB,
    });
    expect(respuesta.status).toBe(400);
    await prisma.usuario.update({
      where: { id: semilla.usuarioDocenteB },
      data: { activo: true },
    });
  });

  it('un docente con el correo sin confirmar no es un destino válido', async () => {
    await prisma.usuario.update({
      where: { id: semilla.usuarioDocenteB },
      data: { correoVerificado: false },
    });
    const respuesta = await enviar(ana, {
      ...propuesta,
      destinoTipo: 'DOCENTE',
      docenteDestinoUsuarioId: semilla.usuarioDocenteB,
    });
    expect(respuesta.status).toBe(400);
    await prisma.usuario.update({
      where: { id: semilla.usuarioDocenteB },
      data: { correoVerificado: true },
    });
  });

  it('una solicitud directa a un docente con institución deja aviso y no pide aprobación', async () => {
    const respuesta = await enviar(ana, {
      ...propuesta,
      titulo: 'Directa a docente institucional',
      destinoTipo: 'DOCENTE',
      docenteDestinoUsuarioId: semilla.usuarioDocenteA,
    });
    expect(respuesta.status).toBe(201);
    expect(respuesta.body.destinoTipo).toBe('DOCENTE');

    const fila = await prisma.solicitudColaboracion.findUniqueOrThrow({
      where: { id: respuesta.body.id },
      select: {
        institucionNotificadaEn: true,
        institucionDestinoId: true,
        asignadaAUsuarioId: true,
        estado: true,
      },
    });
    // Aviso sí; aprobación y asignación institucional, no.
    expect(fila.institucionNotificadaEn).not.toBeNull();
    expect(fila.institucionDestinoId).toBeNull();
    expect(fila.asignadaAUsuarioId).toBeNull();
    expect(fila.estado).toBe('ENVIADA');
  });

  it('la institución ve la solicitud directa en modo lectura y no puede decidirla', async () => {
    const lista = await request(app.getHttpServer())
      .get(`/instituciones/${semilla.institucionAId}/solicitudes/directas`)
      .set(autenticado(agenteA))
      .expect(200);
    const filas = lista.body as {
      id: number;
      titulo: string;
      docente: { usuarioId: number };
    }[];
    const directa = filas.find(
      (f) => f.titulo === 'Directa a docente institucional',
    );
    expect(directa).toBeTruthy();
    expect(directa!.docente.usuarioId).toBe(semilla.usuarioDocenteA);

    // No hay rutas de decisión sobre una solicitud directa.
    await request(app.getHttpServer())
      .post(
        `/instituciones/${semilla.institucionAId}/solicitudes/${directa!.id}/asignar`,
      )
      .set(autenticado(agenteA))
      .send({ docenteUsuarioId: semilla.usuarioDocenteA })
      .expect(403);
    await request(app.getHttpServer())
      .post(
        `/instituciones/${semilla.institucionAId}/solicitudes/${directa!.id}/revisar`,
      )
      .set(autenticado(agenteA))
      .expect(403);
  });

  it('una solicitud directa a la red no genera aviso a ninguna institución', async () => {
    const respuesta = await enviar(ana, {
      ...propuesta,
      titulo: 'Directa a un miembro de la red',
      destinoTipo: 'DOCENTE',
      docenteDestinoUsuarioId: semilla.usuarioDocenteA,
    });
    // Ya existe una igual en 24 h: el duplicado se bloquea.
    expect(respuesta.status).toBe(409);

    const otra = await enviar(ana, {
      ...propuesta,
      titulo: 'Directa a un miembro de la red (otra materia)',
      materia: 'Física',
      destinoTipo: 'DOCENTE',
      docenteDestinoUsuarioId: semilla.usuarioDocenteA,
    });
    expect([201, 409]).toContain(otra.status);

    // La solicitud a un miembro de la **red** se hace desde otra cuenta para
    // comprobar el caso limpio: se toma la de fase 6.3 si existe; si no, se crea.
    const comunidad = await prisma.institucion.findFirstOrThrow({
      where: { tipo: 'COMUNIDAD' },
      select: { id: true },
    });
    const enLaRed = await prisma.docenteInstitucion.findFirst({
      where: { institucionId: comunidad.id, activo: true },
      select: { docente: { select: { usuarioId: true } } },
    });
    expect(enLaRed?.docente.usuarioId).toBeTruthy();

    const respuestaRed = await enviar(docenteA, {
      ...propuesta,
      titulo: 'Directa a la red desde una institución',
      destinoTipo: 'DOCENTE',
      docenteDestinoUsuarioId: enLaRed!.docente.usuarioId,
    });
    expect(respuestaRed.status).toBe(201);

    const fila = await prisma.solicitudColaboracion.findUniqueOrThrow({
      where: { id: respuestaRed.body.id },
      select: { institucionNotificadaEn: true, docenteDestinoId: true },
    });
    expect(fila.docenteDestinoId).not.toBeNull();
    // Sin institución real detrás: no hay a quién avisar.
    expect(fila.institucionNotificadaEn).toBeNull();
  });

  it('el docente destino acepta la solicitud directa y se crea la clase', async () => {
    const fila = await prisma.solicitudColaboracion.findFirstOrThrow({
      where: {
        titulo: 'Directa a docente institucional',
        estado: 'ENVIADA',
      },
      select: { id: true },
    });
    const aceptada = await request(app.getHttpServer())
      .post(`/solicitudes-colaboracion/${fila.id}/aceptar`)
      .set(autenticado(docenteA))
      .expect(201);
    expect(aceptada.body.proyectoId).toBeGreaterThan(0);

    const proyecto = await prisma.proyectoClaseEspejo.findUniqueOrThrow({
      where: { id: aceptada.body.proyectoId },
      select: { docentes: { select: { rol: true } }, participantes: true },
    });
    expect(proyecto.docentes).toHaveLength(2);
    expect(proyecto.participantes.length).toBeGreaterThan(0);
  });

  it('la bandeja de solo lectura no muestra correos ni teléfonos', async () => {
    const lista = await request(app.getHttpServer())
      .get(`/instituciones/${semilla.institucionAId}/solicitudes/directas`)
      .set(autenticado(agenteA))
      .expect(200);
    const texto = JSON.stringify(lista.body);
    expect(texto).not.toContain('@');
    expect(texto).not.toContain('telefono');
  });

  it('nadie resuelve una solicitud ajena', async () => {
    const fila = await prisma.solicitudColaboracion.findFirstOrThrow({
      where: { titulo: 'Directa a la red desde una institución' },
      select: { id: true },
    });
    const tokenOtra = await iniciarSesion(app, semilla.correos.docenteB);
    await request(app.getHttpServer())
      .post(`/solicitudes-colaboracion/${fila.id}/aceptar`)
      .set(autenticado(tokenOtra))
      .expect(403);
  });
});
