/**
 * Flujo crítico de la fase 3: el tablón de anuncios de la CACE.
 *
 * Lo que se comprueba aquí es lo que la guía promete en sus criterios de
 * aceptación, contra la API de verdad: que la CACE crea un borrador con su
 * imagen, lo publica y la comunidad lo ve; que la banda del inicio solo puede
 * salir con prioridad ALTA (el orden lo fija el servidor); que un anuncio
 * vencido desaparece del tablero pero **no** del historial; que pausar y
 * archivar lo retiran sin borrar nada; y que quien no tiene la capacidad
 * `publicarAnuncios` recibe 403 al intentar escribir.
 *
 * También se comprueba lo que no cambia: las rutas de la fase 1 (docente
 * solitario) y las del docente siguen respondiendo, porque esta fase no toca
 * clases, sesiones ni certificados.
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

jest.setTimeout(60000);

/** Un PNG de 1×1 válido: lo que se sube como imagen del anuncio. */
const PNG_MINIMO = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

/** Un archivo de texto disfrazado de imagen: el servidor debe rechazarlo. */
const TEXTO_COMO_PNG = Buffer.from('no soy una imagen, soy texto');

describe('Fase 3: tablón de anuncios de la CACE', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let semilla: Semilla;

  let tokenPresidencia = '';
  let tokenSecretaria = '';
  let tokenDocente = '';
  let tokenAgente = '';

  /** Sube la imagen del anuncio y devuelve su ruta pública. */
  async function subirImagen(archivo = PNG_MINIMO): Promise<string> {
    const respuesta = await request(app.getHttpServer())
      .post('/cace/anuncios/imagen')
      .set(autenticado(tokenPresidencia))
      .attach('imagen', archivo, 'anuncio.png')
      .expect(201);
    return respuesta.body.imagenUrl as string;
  }

  /** Los datos de un anuncio válido, con la vigencia que se pida. */
  function datosDeAnuncio(
    imagenUrl: string,
    cambios: Record<string, unknown> = {},
  ) {
    const ahora = Date.now();
    return {
      titulo: 'Jornada de clases espejo 2026',
      resumen:
        'Inscripciones abiertas para la jornada de marzo del próximo año.',
      contenido: 'La CACE abre la inscripción de la jornada de clases espejo.',
      imagenUrl,
      imagenAlt: 'Docentes de dos países en una clase espejo',
      enlaceUrl: 'https://clasesespejo.mx/jornada',
      prioridad: 'ALTA',
      iniciaEn: new Date(ahora - 60_000).toISOString(),
      terminaEn: new Date(ahora + 7 * 24 * 60 * 60 * 1000).toISOString(),
      ...cambios,
    };
  }

  /** Crea un anuncio publicado y devuelve su id. */
  async function anuncioPublicado(
    cambios: Record<string, unknown> = {},
  ): Promise<number> {
    const imagenUrl = await subirImagen();
    const creado = await request(app.getHttpServer())
      .post('/cace/anuncios')
      .set(autenticado(tokenPresidencia))
      .send(datosDeAnuncio(imagenUrl, cambios))
      .expect(201);
    await request(app.getHttpServer())
      .post(`/cace/anuncios/${String(creado.body.id)}/publicar`)
      .set(autenticado(tokenPresidencia))
      .expect(201);
    return creado.body.id as number;
  }

  beforeAll(async () => {
    const e2e: AppE2E = await crearAppE2E();
    app = e2e.app;
    prisma = e2e.prisma;
    await limpiarBase(prisma);
    semilla = await sembrarBase(prisma);

    tokenPresidencia = await iniciarSesion(app, semilla.correos.presidencia);
    tokenSecretaria = await iniciarSesion(app, semilla.correos.secretaria);
    tokenDocente = await iniciarSesion(app, semilla.correos.docenteA);
    tokenAgente = await iniciarSesion(app, semilla.correos.agenteA);
  });

  afterAll(async () => {
    await app.close();
  });

  it('1. la CACE crea un anuncio y nace en borrador', async () => {
    const imagenUrl = await subirImagen();
    const respuesta = await request(app.getHttpServer())
      .post('/cace/anuncios')
      .set(autenticado(tokenSecretaria))
      .send(datosDeAnuncio(imagenUrl))
      .expect(201);

    expect(respuesta.body.estado).toBe('BORRADOR');
    expect(respuesta.body.publicadoEn).toBeNull();
    expect(respuesta.body.creadoPor).toContain('Secretaría');
    // Un borrador no existe hacia fuera.
    await request(app.getHttpServer())
      .get('/anuncios')
      .set(autenticado(tokenDocente))
      .expect(200)
      .expect(({ body }) => expect(body).toEqual([]));
  });

  it('2. la imagen se comprueba por su contenido, no por su nombre', async () => {
    await request(app.getHttpServer())
      .post('/cace/anuncios/imagen')
      .set(autenticado(tokenPresidencia))
      .attach('imagen', TEXTO_COMO_PNG, 'anuncio.png')
      .expect(400);
  });

  it('3. publicar hace que la comunidad lo vea, con sesión', async () => {
    const id = await anuncioPublicado();

    // Sin sesión no hay tablón.
    await request(app.getHttpServer()).get('/anuncios').expect(401);

    const respuesta = await request(app.getHttpServer())
      .get('/anuncios')
      .set(autenticado(tokenDocente))
      .expect(200);
    const anuncio = (respuesta.body as { id: number }[]).find(
      (a) => a.id === id,
    );
    expect(anuncio).toBeDefined();

    // El detalle también está.
    const detalle = await request(app.getHttpServer())
      .get(`/anuncios/${String(id)}`)
      .set(autenticado(tokenAgente))
      .expect(200);
    expect(detalle.body.estado).toBe('PUBLICADO');
    // Ni correos ni datos personales en la lectura pública.
    expect(JSON.stringify(detalle.body)).not.toContain('@prueba');
    expect(detalle.body.creadoPor).toBeUndefined();
  });

  it('4. el tablero pone primero la prioridad más alta', async () => {
    const baja = await anuncioPublicado({
      titulo: 'Recordatorio de la biblioteca virtual',
      resumen: 'La biblioteca virtual estrena catálogo de recursos abiertos.',
      prioridad: 'BAJA',
    });
    const media = await anuncioPublicado({
      titulo: 'Taller de planificación conjunta',
      resumen: 'Taller abierto para docentes que quieren planificar en pareja.',
      prioridad: 'MEDIA',
    });

    const respuesta = await request(app.getHttpServer())
      .get('/anuncios')
      .set(autenticado(tokenDocente))
      .expect(200);
    const ids = (respuesta.body as { id: number }[]).map((a) => a.id);
    const posicionAlta = ids.findIndex((id) => id !== baja && id !== media);
    expect(ids.indexOf(media)).toBeGreaterThan(posicionAlta);
    expect(ids.indexOf(baja)).toBeGreaterThan(ids.indexOf(media));
  });

  it('5. pausar lo retira del tablero sin borrarlo', async () => {
    const id = await anuncioPublicado();
    await request(app.getHttpServer())
      .post(`/cace/anuncios/${String(id)}/pausar`)
      .set(autenticado(tokenPresidencia))
      .expect(201);

    await request(app.getHttpServer())
      .get('/anuncios')
      .set(autenticado(tokenDocente))
      .expect(200)
      .expect(({ body }) =>
        expect((body as { id: number }[]).some((a) => a.id === id)).toBe(false),
      );

    // Sigue en el panel de la CACE, con su estado.
    const panel = await request(app.getHttpServer())
      .get('/cace/anuncios')
      .set(autenticado(tokenPresidencia))
      .expect(200);
    const fila = (panel.body.anuncios as { id: number; estado: string }[]).find(
      (a) => a.id === id,
    );
    expect(fila?.estado).toBe('PAUSADO');

    // Y se vuelve a publicar sin problema.
    await request(app.getHttpServer())
      .post(`/cace/anuncios/${String(id)}/publicar`)
      .set(autenticado(tokenPresidencia))
      .expect(201);
  });

  it('6. al vencer desaparece del tablero y queda en el historial', async () => {
    const imagenUrl = await subirImagen();
    const ahora = Date.now();
    const creado = await request(app.getHttpServer())
      .post('/cace/anuncios')
      .set(autenticado(tokenPresidencia))
      .send(
        datosDeAnuncio(imagenUrl, {
          titulo: 'Anuncio de una semana pasada',
          resumen: 'Este anuncio ya venció y solo debe verlo la CACE.',
          iniciaEn: new Date(ahora - 10 * 24 * 60 * 60 * 1000).toISOString(),
          terminaEn: new Date(ahora - 3 * 24 * 60 * 60 * 1000).toISOString(),
        }),
      )
      .expect(201);

    // Publicar un anuncio que ya venció se rechaza: nacería invisible.
    await request(app.getHttpServer())
      .post(`/cace/anuncios/${String(creado.body.id)}/publicar`)
      .set(autenticado(tokenPresidencia))
      .expect(400);

    // Se simula el paso del tiempo guardándolo publicado y ya vencido.
    await prisma.anuncioCace.update({
      where: { id: creado.body.id },
      data: {
        estado: 'PUBLICADO',
        publicadoEn: new Date(ahora - 10 * 86400000),
      },
    });

    await request(app.getHttpServer())
      .get('/anuncios')
      .set(autenticado(tokenDocente))
      .expect(200)
      .expect(({ body }) =>
        expect(
          (body as { id: number }[]).some((a) => a.id === creado.body.id),
        ).toBe(false),
      );

    await request(app.getHttpServer())
      .get(`/anuncios/${String(creado.body.id)}`)
      .set(autenticado(tokenDocente))
      .expect(404);

    // En el historial de la CACE sí está, y como VENCIDO (calculado al leer).
    const panel = await request(app.getHttpServer())
      .get('/cace/anuncios')
      .set(autenticado(tokenPresidencia))
      .expect(200);
    const fila = (panel.body.anuncios as { id: number; estado: string }[]).find(
      (a) => a.id === creado.body.id,
    );
    expect(fila?.estado).toBe('VENCIDO');
  });

  it('7. editar cambia el anuncio; archivar lo saca y lo deja en el historial', async () => {
    const id = await anuncioPublicado();

    const editado = await request(app.getHttpServer())
      .patch(`/cace/anuncios/${String(id)}`)
      .set(autenticado(tokenSecretaria))
      .send({ titulo: 'Jornada de clases espejo 2026 (ampliada)' })
      .expect(200);
    expect(editado.body.titulo).toBe(
      'Jornada de clases espejo 2026 (ampliada)',
    );
    expect(editado.body.actualizadoPor).toContain('Secretaría');

    const archivado = await request(app.getHttpServer())
      .post(`/cace/anuncios/${String(id)}/archivar`)
      .set(autenticado(tokenPresidencia))
      .expect(201);
    expect(archivado.body.estado).toBe('ARCHIVADO');
    expect(archivado.body.archivadoPor).toBeTruthy();

    await request(app.getHttpServer())
      .get('/anuncios')
      .set(autenticado(tokenDocente))
      .expect(200)
      .expect(({ body }) =>
        expect((body as { id: number }[]).some((a) => a.id === id)).toBe(false),
      );

    // Lo archivado no se edita ni se vuelve a publicar: es historial.
    await request(app.getHttpServer())
      .patch(`/cace/anuncios/${String(id)}`)
      .set(autenticado(tokenPresidencia))
      .send({ titulo: 'Otro título distinto' })
      .expect(400);
    await request(app.getHttpServer())
      .post(`/cace/anuncios/${String(id)}/publicar`)
      .set(autenticado(tokenPresidencia))
      .expect(400);
  });

  it('8. los datos del anuncio se validan', async () => {
    const imagenUrl = await subirImagen();
    const servidor = app.getHttpServer();

    // Título demasiado corto.
    await request(servidor)
      .post('/cace/anuncios')
      .set(autenticado(tokenPresidencia))
      .send(datosDeAnuncio(imagenUrl, { titulo: 'Hola' }))
      .expect(400);

    // Fin anterior al inicio.
    const ahora = Date.now();
    await request(servidor)
      .post('/cace/anuncios')
      .set(autenticado(tokenPresidencia))
      .send(
        datosDeAnuncio(imagenUrl, {
          iniciaEn: new Date(ahora + 86_400_000).toISOString(),
          terminaEn: new Date(ahora).toISOString(),
        }),
      )
      .expect(400);

    // Enlace que no es http(s).
    await request(servidor)
      .post('/cace/anuncios')
      .set(autenticado(tokenPresidencia))
      .send(datosDeAnuncio(imagenUrl, { enlaceUrl: 'javascript:alert(1)' }))
      .expect(400);

    // HTML dentro del texto.
    await request(servidor)
      .post('/cace/anuncios')
      .set(autenticado(tokenPresidencia))
      .send(datosDeAnuncio(imagenUrl, { contenido: '<b>negrita</b>' }))
      .expect(400);

    // Imagen que no es de las nuestras.
    await request(servidor)
      .post('/cace/anuncios')
      .set(autenticado(tokenPresidencia))
      .send(datosDeAnuncio('https://otro.sitio/imagen.png'))
      .expect(400);

    // Prioridad inventada.
    await request(servidor)
      .post('/cace/anuncios')
      .set(autenticado(tokenPresidencia))
      .send(datosDeAnuncio(imagenUrl, { prioridad: 'URGENTE' }))
      .expect(400);
  });

  it('9. quien no tiene publicarAnuncios recibe 403 al escribir', async () => {
    const id = await anuncioPublicado();
    const servidor = app.getHttpServer();

    for (const token of [tokenDocente, tokenAgente]) {
      await request(servidor)
        .get('/cace/anuncios')
        .set(autenticado(token))
        .expect(403);
      await request(servidor)
        .post('/cace/anuncios')
        .set(autenticado(token))
        .send(datosDeAnuncio('/anuncios-imagenes/anuncio-1.png'))
        .expect(403);
      await request(servidor)
        .post(`/cace/anuncios/${String(id)}/archivar`)
        .set(autenticado(token))
        .expect(403);
      await request(servidor)
        .post('/cace/anuncios/imagen')
        .set(autenticado(token))
        .attach('imagen', PNG_MINIMO, 'anuncio.png')
        .expect(403);
    }

    // La lectura, en cambio, sí: el anuncio es para toda la comunidad.
    await request(servidor)
      .get('/anuncios')
      .set(autenticado(tokenDocente))
      .expect(200);
    await request(servidor)
      .get('/anuncios')
      .set(autenticado(tokenAgente))
      .expect(200);
  });

  it('10. la fase 1 y las rutas del docente siguen funcionando', async () => {
    const servidor = app.getHttpServer();

    // Fase 1 (docente solitario): la ruta existe y sigue aplicando su regla.
    // Este docente **sí** tiene institución, así que la respuesta correcta es
    // 403 («esto no es suyo»), no 404 ni 500: la fase 1 está viva y sin tocar.
    await request(servidor)
      .get('/docente-solitario/perfil')
      .set(autenticado(tokenDocente))
      .expect(403);

    // Rutas de siempre del docente.
    await request(servidor)
      .get('/proyectos/mios')
      .set(autenticado(tokenDocente))
      .expect(200);
    // Y el panel de la CACE no se ha roto con el módulo nuevo.
    await request(servidor)
      .get('/cace/instituciones')
      .set(autenticado(tokenPresidencia))
      .expect(200);
    // Las capacidades siguen respondiendo y ya incluyen la de anuncios.
    const capacidades = await request(servidor)
      .get('/cace/capacidades')
      .set(autenticado(tokenSecretaria))
      .expect(200);
    expect(capacidades.body.capacidades).toContain('publicarAnuncios');
  });
});
