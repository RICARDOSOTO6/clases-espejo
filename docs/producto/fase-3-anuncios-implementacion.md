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
> **Banda global:** la banda se extendió a todas las pantallas autenticadas. Las
> medidas de la sección 6 se tomaron cuando solo aparecía en el inicio; ahora
> rota entre todos los anuncios vigentes cada segundo, se puede expandir y en la
> CACE se pinta debajo de la cabecera. La medición actual de esa versión está en
> la sección 6 del estado de verificación del 12 de noviembre.

Este documento dice **qué se construyó**, **qué archivos compartidos se tocaron** y
**qué le queda al integrador**. La guía explica el porqué; aquí está el cómo.

---

## 1. Qué hay ahora

- La CACE (presidencia y secretaría) crea anuncios, sube su imagen, los
  previsualiza, los publica, los pausa, los edita y los archiva.
- Toda la comunidad **con sesión** los lee: banda con rotación automática,
  detalle expandible y contenedor propio en todas las pantallas del panel; en la
  CACE queda debajo de la cabecera. El tablero completo está en `/anuncios`.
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
  aparece en el inicio de un panel y con un anuncio `ALTA` vigente. Sin anuncio de
  prioridad alta **no deja hueco** (medido: el contenido empieza exactamente donde
  acaba la barra superior).
- **16:9 recomendado, no obligatorio**: si la imagen no es 16:9 se avisa en el
  formulario, pero no se bloquea (la guía dice «proporción recomendada»).

## 6. Cómo se comprobó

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
