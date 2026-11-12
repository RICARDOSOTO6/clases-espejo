# Fase 3 · Tablón de anuncios de la CACE — cómo quedó implementado

**Fecha:** 2026-11-11
**Guía de la que sale:** [`fase-3-tablon-anuncios.md`](fase-3-tablon-anuncios.md)
**Estado:** implementada; integración con la fase 2 verificada el 11 de noviembre de 2026.

> **Actualización de la verificación:** la integración con la fase 2 ya está hecha
> (commit `b2ca35e`). El build completo, el lint, las 213 pruebas e2e y las 103
> unitarias pasan. La sección 6 conserva las comprobaciones del estado aislado y
> del puerto 3001; el fallo de build que describe allí **no representa el estado
> actual**. La verificación de esta pasada se hizo en proceso y en el puerto 3000.
>
> **Banda de inicio:** la banda se extendió a todas las pantallas autenticadas
> cuando se revisó, pero después se limitó al **inicio de cada panel** para no
> saturar las secciones internas. Rota entre todos los anuncios vigentes cada
> 6 segundos, se puede expandir y en la CACE se pinta debajo de la cabecera.

Este documento dice **qué se construyó**, **qué archivos compartidos se tocaron** y
**qué le queda al integrador**. La guía explica el porqué; aquí está el cómo.

---

## 1. Qué hay ahora

- La CACE (presidencia y secretaría) crea anuncios, sube su imagen, los
  previsualiza, los publica, los pausa, los edita y los archiva.
- Toda la comunidad **con sesión** los lee: banda con rotación automática,
  detalle expandible y contenedor propio en el inicio de cada panel; en la CACE
  queda debajo de la cabecera. El tablero completo está en `/anuncios`.
- Lo vencido y lo archivado quedan en el historial del panel de la CACE.
- Un anuncio publicado **no se borra**: se archiva. No hay ruta de borrado.

### Rutas

| Tipo | Ruta | Quién |
|---|---|---|
| Pantalla | `/anuncios` | cualquier usuario con sesión |
| Pantalla | `/panel/cace/anuncios` | presidencia y secretaría de la CACE |
| API | `GET /anuncios` · `GET /anuncios/:id` | cualquier usuario con sesión |
| API | `GET/POST/PATCH /cace/anuncios`, `POST /cace/anuncios/imagen`, `POST /cace/anuncios/:id/{publicar,pausar,archivar}` | capacidad `publicarAnuncios` |
| Imágenes | `/anuncios-imagenes/<archivo>` | solo lectura (se pintan con `<img>`) |

## 2. Modelo y migración

`ANUNCIO_CACE` (`AnuncioCace` en `prisma/schema.prisma`), al final del esquema para
no chocar con los modelos de la fase 2:

- `estado` guarda solo `BORRADOR`, `PUBLICADO`, `PAUSADO` o `ARCHIVADO`.
  **`VENCIDO` no se guarda**: se calcula al leer comparando `termina_en` con el
  reloj (`backend/src/anuncios/estados-anuncio.ts`).
- Se guarda **quién** creó, publicó, pausó, archivó y editó (ids de usuario).
  Nombres, nunca correos: la lectura pública no expone dato personal alguno.
- Índices: `(estado, inicia_en, termina_en)`, `prioridad`, `creado_por_usuario_id`.
- Sin tabla de lectura por usuario (fuera de alcance, como pedía la guía).

Migración: `backend/prisma/migrations/20261111130000_fase3_anuncios_cace/`
(escrita a mano, aplicada con `prisma migrate deploy`).

**Comprobación de que no hay deriva:** `prisma migrate diff` entre la base de
pruebas `clasesconjuntasbd_f3_test` y `prisma/schema.prisma` devuelve *«This is an
empty migration»*, o sea que el SQL escrito a mano coincide exactamente con lo que
Prisma espera.

## 3. Permisos

Capacidad nueva `publicarAnuncios` en `backend/src/common/capacidades.ts`, para
**presidencia** y **secretaría de la CACE**. Las cuentas de institución, los
agentes y los docentes no la tienen: leen anuncios, no los escriben. Quien intenta
escribir sin ella recibe **403** antes de llegar al controlador.

## 4. Archivos compartidos que se tocaron (para el integrador)

Son los puntos de integración que la guía permite, ni uno más:

| Archivo | Cambio |
|---|---|
| `backend/prisma/schema.prisma` | modelo `AnuncioCace` al final (solo fase 3) |
| `backend/src/app.module.ts` | import y registro de `AnunciosModule` |
| `backend/src/main.ts` | estáticos `/anuncios-imagenes/` y prefijo de API `/anuncios` en `PREFIJOS_API_CONOCIDOS` |
| `backend/src/common/capacidades.ts` | capacidad `publicarAnuncios` (no se reordenó nada) |
| `backend/test/capacidades.e2e-spec.ts` | `publicarAnuncios` en la matriz esperada |
| `frontend/src/app/app.routes.ts` | dos rutas nuevas, en su propio bloque |
| `frontend/src/app/shared/components/layout/layout.component.html` | **una** inclusión de `<app-anuncio-banda />` |
| `frontend/src/app/shared/components/layout/layout.component.ts` | icono `anuncios` y entrada «Anuncios» del menú **de la CACE** |
| `frontend/src/app/features/cace/cace.component.ts` | tarjeta de acceso «Anuncios» en el panel |

Lo que **no** se tocó: `docs/INDICE.md`, los estilos globales
(`frontend/src/styles.css`), `backend/test/base-e2e.ts`, ni nada de las carpetas de
la fase 2 (`backend/src/convocatorias/`, `backend/src/docente-solitario/`,
`frontend/src/app/features/docente-solitario/`).

### Lo que le toca al integrador

1. **`docs/INDICE.md`**: añadir este documento y el de la guía.
2. **Menú del docente**: la fase 3 **no** lo toca (acuerdo con la fase 2). Hoy el
   docente llega al tablero por la banda del anuncio. Si el integrador quiere una
   entrada «Anuncios» en el menú del docente, es una línea en
   `layout.component.ts`, y es una decisión de producto, no un olvido.
3. **`capacidades.e2e-spec.ts`**: la fase 2 añadió `moderarConvocatorias` a la
   matriz y **no** está en la lista esperada de esa prueba, así que esa suite
   queda en rojo por ese motivo (no por los anuncios). Le corresponde a la fase 2.
4. **Build final**: `nest build` no termina mientras `src/convocatorias/` tenga
   errores de tipos (es código de la fase 2 en curso). Un build que excluye esa
   carpeta compila **todo lo demás sin un solo error**, que es como se verificó
   esto.

## 5. Decisiones que se tomaron

- **Estado vencido calculado, no guardado.** Ni proceso periódico ni tarea de
  limpieza: menos piezas que puedan quedar desfasadas.
- **Sin borrado.** Archivar deja el anuncio (y su imagen) en el historial.
- **La imagen es obligatoria**, como pedía la guía, y se sube **antes** de guardar
  el anuncio (`POST /cace/anuncios/imagen` devuelve la ruta). El tipo se comprueba
  por el **contenido** del archivo, no por su nombre, igual que en los premios.
- **La imagen anterior se borra** al reemplazarla, y solo si ningún otro anuncio
  la usa (el historial puede estar enseñándola).
- **Un enlace vacío es válido** (anuncio sin destino); el enlace con contenido
  tiene que ser `http://` o `https://`.
- **El texto no admite HTML**: se rechaza con un mensaje claro, y se pinta como
  texto plano.
- **`/anuncios-imagenes` y no `/anuncios`** para las imágenes: `/anuncios` ya es
  la ruta de la API y la de la página.
- **`/anuncios` en `PREFIJOS_API_CONOCIDOS`**: sin eso, la llamada de la propia
  página recibía el `index.html` en lugar del JSON (el mismo caso que `/verificar`
  y `/proyectos/:id`). Comprobado: la navegación del navegador sigue recibiendo la
  página y la llamada con `Accept: application/json` recibe JSON (401 sin sesión).
- **La banda decide sola cuándo se ve**: se incluye una vez en el esqueleto y solo
  aparece en el inicio de un panel. Sin anuncios vigentes **no deja hueco** (medido:
  el contenido empieza exactamente donde acaba la barra superior).
- **16:9 recomendado, no obligatorio**: si la imagen no es 16:9 se avisa en el
  formulario, pero no se bloquea (la guía dice «proporción recomendada»).

## 6. Cómo se comprobó

> **Nota (2026-11-12).** Esta tabla es la comprobación **del día en que se
> implementó**, con la fase 2 todavía a medias (por eso el `nest build` fallaba).
> La verificación **final**, ya con todo integrado y con la base de demostración
> limpia, está en el apartado 8 de este mismo documento y en el
> [acta de cierre](acta-de-cierre-fases-1-3.md).

Todo esto está hecho y en verde salvo lo que se anota:

| Comprobación | Resultado |
|---|---|
| `npx nest build` | **no** termina: 4 errores de tipos en `src/convocatorias/` (fase 2 en curso) |
| Compilación de todo lo demás (`tsc` sin esa carpeta) | sin errores |
| `npm run lint:ci` (backend) | mis archivos limpios; falla un archivo de la fase 2 |
| `npx jest --runInBand src/anuncios` | 10 pruebas, en verde |
| `npx jest --config ./test/jest-e2e.json anuncios` (base `clasesconjuntasbd_f3_test`) | 10 pruebas, en verde |
| `prisma migrate diff` contra el esquema | sin deriva |
| `tsc` + `ngc` + `ng build` (frontend) | sin errores (un aviso de presupuesto de CSS que ya existía) |
| `npm run lint:ci` (frontend) | limpio |
| API real en `:3001` (login, subir imagen, crear, publicar, leer, 401/403) | correcto |
| Navegador (Chrome + DevTools, 1200×900): banda, tablero y panel de la CACE | medido |
| Alta de un anuncio **desde el formulario** (texto, imagen del disco, fechas locales) | correcto |

Medidas del navegador (con un anuncio `ALTA` vigente, sesión de docente):

- banda visible, **84 px** de alto, imagen cargada con su texto alternativo,
  enlace a `/anuncios?anuncio=<id>`;
- tablero: el anuncio de prioridad alta como principal, los de prioridad media
  como tarjeta; 4 filtros; sin desbordamiento horizontal; enlace externo con
  `rel="noopener noreferrer"` y `target="_blank"`;
- panel de la CACE: fila con su estado, acciones (Pausar / Editar / Previsualizar
  / Archivar), filtros con conteo y «Nuevo anuncio»;
- con la sesión de un docente, `/panel/cace/anuncios` **redirige** al panel (el
  guardia de rol hace su trabajo);
- sin anuncio `ALTA` vigente: la banda no se pinta y **no deja hueco** (el
  contenido empieza a 64 px, justo bajo la barra superior).

Los datos de prueba **se borraron**: la tabla quedó vacía (`TRUNCATE … RESTART
IDENTITY`), la carpeta `uploads/anuncios` vacía y la base de demostración como
estaba.

## 7. Lo que no se comprobó

- El recorrido completo con **la fase 2 integrada**: ya está verificado por la
  regresión e2e (213 pruebas) y por el build completo. No se repitió la navegación
  manual de esta sección con las dos fases juntas.
- Correo o avisos al publicar: la guía lo dejaba como «si aplica», y no se
  implementó.
- Lectura del tablero en un lector de pantalla real. Sí se comprobó lo que se
  puede medir: texto alternativo obligatorio, foco visible en los enlaces y
  contraste del texto sobre su fondo (23, 32, 51 sobre blanco).

## 8. Verificación de cierre (12 de noviembre de 2026)

Pasada hecha **con todo integrado**, la base de demostración limpia y la
aplicación levantada en `:3000` (no en `:3001`). Los guiones que producen esta
evidencia están en
[`backend/scripts/verificar-cierre-fase3-api.mjs`](../../backend/scripts/verificar-cierre-fase3-api.mjs)
y
[`backend/scripts/verificar-cierre-fase3-navegador.mjs`](../../backend/scripts/verificar-cierre-fase3-navegador.mjs),
así que cualquiera puede repetirla.

### Regresión

| Comprobación | Resultado |
|---|---|
| `npx tsc -p tsconfig.json --noEmit` (backend) | sin errores |
| `npm run lint:ci` (backend) | limpio |
| `npx nest build` (backend) | correcto |
| `npm test -- --runInBand` (backend) | **20 suites · 103 pruebas**, en verde |
| `npx jest --config ./test/jest-e2e.json --runInBand` | **29 suites · 213 pruebas**, en verde |
| `npx tsc` + `npx ngc` + `npm run lint:ci` (frontend) | sin errores |
| `npx ng test --watch=false` (frontend) | **12 archivos · 46 pruebas**, en verde |
| `npx ng build` (frontend) | correcto (aviso de presupuesto de CSS que ya existía) |

### API: matriz de permisos y flujo (26 comprobaciones)

| Caso | Esperado | Obtenido |
|---|---|---|
| `GET /anuncios` sin sesión | 401 | 401 |
| `GET /anuncios` como docente, agente, secretaría CACE y presidencia | 200 | 200 en las cuatro |
| `GET/POST /cace/anuncios` como docente y como agente | 403 | 403 en los cuatro casos |
| `GET /cace/anuncios` como presidencia y como secretaría CACE | 200 | 200 |
| `POST /cace/anuncios/imagen` como secretaría | 201 | 201 |
| `POST /cace/anuncios` como secretaría | 201 + `BORRADOR` | 201 + `BORRADOR` (id 7, «creadoPor Laura Mendoza Ríos») |
| `POST /:id/publicar` como secretaría | 201 + `PUBLICADO` | 201 + `PUBLICADO` |
| Orden del tablero | `ALTA` antes que `BAJA` | `ALTA > ALTA > MEDIA > BAJA` |
| Validaciones (título corto, fin antes del inicio, enlace no http, HTML, imagen ajena, prioridad inventada) | 400 | 400 en las seis |

La única comprobación que **no** pasó fue el inicio de sesión de la cuenta de
**secretaría de institución** de demostración (usuario 77): su contraseña no está
documentada. No es un defecto de la fase 3 —ese rol solo lee anuncios— pero queda
anotado en el acta como limitación.

### Navegador (Chrome 157 por DevTools, 31 comprobaciones)

| Qué | Medida |
|---|---|
| Banda en el inicio de la CACE | presente, **169 px** de alto, debajo de la cabecera, imagen cargada con texto alternativo |
| Rotación | el título cambia a los **6 s**; con el ratón encima **no** cambia |
| Detalle expandible | abre con el texto del anuncio; el botón pasa a «Ver menos» y `aria-expanded="true"` |
| Controles alcanzables con el teclado | **8 de 8** |
| Banda fuera del inicio (`/anuncios`, `/panel/personalizacion`, `/panel/cace/anuncios`, `/buscar-par`) | **no aparece** en ninguna |
| Tablero | 1 ficha principal + tarjetas, 4 filtros, enlaces con `rel="noopener noreferrer"`, sin desbordamiento |
| Panel de la CACE | botón «Nuevo anuncio», 5 filtros, filas con estado y acciones; **la secretaría de la CACE lo ve y puede crear** |
| Escritorio 1366×900 · tableta 768×1024 · móvil 390×844 | sin desbordamiento horizontal (1351≤1366, 753≤768, 390≤390) y **consola sin errores** |
| Docente | la banda le aparece arriba del contenido y el menú **no** tiene «Anuncios» (llega por la banda) |

Las capturas del estado final están en
[`capturas-fase-3/`](capturas-fase-3/): escritorio con la banda, detalle
desplegado, tablero y panel de la CACE, en escritorio y en móvil.

### Correo

La fase 3 no envía correo (decisión del acta: **no aplica**). El correo de los
flujos que sí lo usan se comprobó aparte: `verify()` contra
`smtp.gmail.com` correcto y un mensaje de prueba aceptado con
`250 2.0.0 OK … gsmtp` el 12 de noviembre de 2026 a las 18:03 UTC. La recepción
en el buzón queda a confirmación de la persona.

### Limpieza de datos

Se borraron **6 anuncios de prueba** (ids 1, 4, 7, 8, 9 y 10) y **58 imágenes**
huérfanas de `uploads/anuncios` (las de las pruebas e2e incluidas). Queda **un**
anuncio, el de demostración: «Jornada de internacionalización» (id 3, `ALTA`,
publicado), con su imagen.

## 9. Lo que queda abierto para el acta

- Firma de la fase 3: la decide la persona responsable (ver el
  [acta de cierre](acta-de-cierre-fases-1-3.md)).
- Prueba con un lector de pantalla real (P2): no se hizo.
- La banda en móvil ocupa **399 px** de alto. Es usable y no desborda, pero no es
  «poco alto»: mejora visual pendiente (P2).
- Correo o avisos al publicar un anuncio (P2): no implementado y decidido como no
  aplicable en esta fase.
