# Acta de cierre · fases 1, 2 y 3

**Fecha de la revisión:** 12 de noviembre de 2026
**Guía que se sigue:** [`cierre-fases-1-3.md`](cierre-fases-1-3.md)
**Estado:** acta **abierta**. Ninguna fase está firmada: la firma la pone la
persona responsable, no este documento.

> **Qué cubre esta pasada.** La revisión del 12 de noviembre se hizo sobre la
> **fase 1 (docente sin institución)**, la **fase 2 (buscar par)**, la **fase 3
> (anuncios)** y lo transversal. El recorrido que crea una clase con lista, cierre
> y certificado se hizo en una base **desechable**, para no dejar datos de prueba en
> la de demostración (ver §2 ter). La recepción del correo la confirmó la persona
> responsable el mismo día (§3).

---

## 1. Regresión automatizada (12-11-2026, en proceso y en `:3000`)

| Comprobación | Resultado |
|---|---|
| `npx tsc -p tsconfig.json --noEmit` · backend | sin errores |
| `npm run lint:ci` · backend | limpio |
| `npx nest build` · backend | correcto |
| `npm test -- --runInBand` · backend | **20 suites · 103 pruebas**, en verde |
| `npx jest --config ./test/jest-e2e.json --runInBand` · base `clasesconjuntasbd_test` | **29 suites · 213 pruebas**, en verde |
| `npx tsc -p tsconfig.app.json --noEmit` · frontend | sin errores |
| `npx ngc -p tsconfig.app.json --noEmit` · frontend | sin errores |
| `npm run lint:ci` · frontend | limpio |
| `npx ng test --watch=false` · frontend | **14 archivos · 56 pruebas**, en verde (las dos specs de «buscar par» entraron el 12-11) |
| `npx ng build` · frontend | correcto (aviso de presupuesto de CSS ya existente) |

## 2. Fase 3 · anuncios

### 2.1 Criterios de firma de la guía (§8)

| Criterio | Evidencia | Estado |
|---|---|---|
| Presidencia crea | API: 201 + `BORRADOR`; panel con «Nuevo anuncio» en el navegador | **hecho** |
| Secretaría crea | API: 201 + `BORRADOR` (id 7, `creadoPor` la secretaría); panel y botón visibles en su sesión | **hecho** |
| Publicar | API: 201 + `PUBLICADO`, con `publicadoPor` | **hecho** |
| Ver en el inicio | Banda presente en `/panel` (169 px, debajo de la cabecera), y arriba del contenido en el panel del docente | **hecho** |
| Rotación de 6 segundos | Medida: el título cambia a los 6 s; con el ratón encima se detiene | **hecho** |
| No aparece en secciones internas | Ausente en `/anuncios`, `/panel/personalizacion`, `/panel/cace/anuncios` y `/buscar-par` | **hecho** |
| Detalle expandible | Abre el texto; el botón pasa a «Ver menos» y `aria-expanded="true"` | **hecho** |
| Pausar y archivar | API: `PAUSADO` / `ARCHIVADO`; lo archivado queda en el historial y no se puede editar ni republicar | **hecho** |
| Permisos ajenos a la CACE | Docente y agente: **403** en `/cace/anuncios` (lectura y escritura) y 200 en `/anuncios`; sin sesión, **401** | **hecho** |
| Móvil revisado | 390×844: sin desbordamiento y consola limpia en inicio, tablero y panel; tableta 768×1024 igual | **hecho** |
| Sin P0 ni P1 | Ver la lista de hallazgos (§4) | **hecho** |

### 2.2 Matriz de permisos (26 comprobaciones, API)

`GET /anuncios` 401 sin sesión · 200 con docente, agente, secretaría CACE y
presidencia · `GET`/`POST /cace/anuncios` **403** para docente y agente · 200 para
presidencia y secretaría CACE · validaciones (título, fechas, enlace, HTML,
imagen ajena, prioridad) **400** en los seis casos · orden del tablero
`ALTA > MEDIA > BAJA`.

### 2.3 Medidas de navegador (31 comprobaciones)

Escritorio 1366×900, tableta 768×1024 y móvil 390×844: **sin desbordamiento
horizontal** y **consola sin errores**. Controles de la banda alcanzables con el
teclado (8 de 8). Capturas en
[`capturas-fase-3/`](capturas-fase-3/).

### 2.4 Documentos de la fase

- [`fase-3-tablon-anuncios.md`](fase-3-tablon-anuncios.md) — guía funcional y técnica.
- [`fase-3-anuncios-implementacion.md`](fase-3-anuncios-implementacion.md) — cómo
  quedó implementado, con la verificación de cierre en su apartado 8.

## 2 bis. Fase 2 · buscar par

Evidencia del 12 de noviembre de 2026 con el guion
[`verificar-cierre-fase2.mjs`](../../backend/scripts/verificar-cierre-fase2.mjs),
que recorre el flujo con **dos docentes de verdad** y **borra lo que crea**.
Resultado: **30 comprobaciones, 0 fallos**. Capturas en
[`capturas-fase-2/`](capturas-fase-2/).

| Criterio de la guía (§8) | Evidencia | Estado |
|---|---|---|
| El formulario abre | `/buscar-par/nueva` pinta **17 campos** (1553 px de alto), sin errores de consola → era el P0 de la pantalla en blanco | **hecho** |
| La publicación se crea y aparece en el tablero | API 201 + `PUBLICADA`; el tablero la enseña a la **otra docente** | **hecho** |
| Segunda cuenta se postula | La ficha ofrece «Escribir mi mensaje» y su campo; la postulación (201) aparece en «Mis publicaciones» del publicador | **hecho** |
| No se puede postular dos veces | **409** | **hecho** |
| Aceptación crea la clase | Cubierto por `convocatorias.e2e-spec.ts` (suite en verde). **No se aceptó en la base de demostración a propósito**: crea una clase espejo real que no se puede deshacer sin tocar clases | **automático** |
| Rechazo y retiro no crean clase | Rechazo con motivo: **201**, y la otra docente sigue con **5 proyectos antes y 5 después** | **hecho** |
| Publicación llena o cerrada sale del tablero | Al borrarla deja de aparecer (comprobado) | **hecho** |
| Permisos de agente y de usuario sin sesión | Agente **403**, sin sesión **401** | **hecho** |
| Texto público sin datos de contacto | Un objetivo con un correo se rechaza con **400** | **hecho** |
| Móvil revisado | Tablero, formulario y «mis publicaciones» a **390×844** y **768×1024**: sin desbordamiento y con la consola limpia | **hecho** |
| Pruebas de frontend del tablero y del formulario | Dos specs nuevas: **10 pruebas** (5 + 5) en verde, con la suite completa en **56** | **hecho** |

## 2 ter. Fase 1 · docente solitario

Evidencia del 12 de noviembre de 2026 con dos guiones:

- [`verificar-cierre-fase1.mjs`](../../backend/scripts/verificar-cierre-fase1.mjs):
  **24 comprobaciones, 0 fallos**, de punta a punta por API.
- [`verificar-cierre-fase1-navegador.mjs`](../../backend/scripts/verificar-cierre-fase1-navegador.mjs):
  **7 comprobaciones, 0 fallos**, en escritorio y móvil.

> **Dónde se hizo y qué atajo tiene.** El recorrido se hizo contra una base
> **desechable** (`clasesconjuntas_f1_test`, servidor en `:3003`), no contra la base
> de demostración: crear una clase con lista, cierre y certificado deja datos que no
> se pueden borrar sin tocar clases. El enlace de confirmación del alta va al
> buzón; para poder seguir con el recorrido, en esa base el correo se marcó como
> confirmado directamente (`UPDATE` documentado en el propio guion). La **recepción
> real** del correo la confirmó la persona responsable el 12-11-2026: el mensaje
> llegó a su buzón (L-3 cerrado).

| Criterio de la guía (§8) | Evidencia | Estado |
|---|---|---|
| Registro con correo real | Alta pública de dos docentes independientes: **201** y mensaje «Tu cuenta… Te enviamos…». El SMTP está verificado y el envío lo aceptó el servidor (§3) | **hecho** (recepción: L-3) |
| Confirmación desde el buzón | El enlace se genera y la cuenta queda operativa. En la base desechable se confirmó por `UPDATE` para no depender del buzón, y la **recepción real** la confirmó la persona responsable (L-3 cerrado) | **hecho** |
| Clase creada y publicada | **201** al crearla y **201** al publicarla, con su enlace privado | **hecho** |
| Enlace privado aceptado por otra cuenta | La otra docente lo abre (**200**, ve el título) y lo acepta (**201**, clase con dos: proyecto 6) | **hecho** |
| Enlace ya usado / revocado | Reabrir el enlace usado devuelve **410** | **hecho** |
| Lista cargada desde Excel/CSV | La plantilla vacía se rechaza con mensaje claro (**400**, «No quedó ningún alumno válido…»); rellenada con 3 alumnos se previsualiza (**201**, 3 filas) y se guarda (**200**, origen `EXCEL`, consentimiento declarado) | **hecho** |
| Clase cerrada | Reporte de sesión declarado y confirmado por los dos docentes, evaluación final registrada y **cierre 201 → `FINALIZADO`** | **hecho** |
| Certificado emitido con sello CACE | **3 certificados** emitidos con folio (`CACE-2026-…`); PDF descargado de **71 KB** con firma `%PDF` correcta | **hecho** |
| Certificado verificable | `GET /verificar/<folio>` sin sesión → **200 · `VALIDO`** («Certificado auténtico: lo emitió la CACE y está vigente») | **hecho** |
| Móvil revisado | Panel del docente independiente, formulario de clase y ficha de la clase a **390×844** y **1366×900**: sin desbordamiento y consola limpia | **hecho** |
| Sin P0 ni P1 | Corregidos L-1 y L-8; L-3 cerrado con la confirmación de la recepción del correo; sigue abierto L-2 (contraseñas de las cuentas de demostración), que es transversal | **casi** |

Capturas en [`capturas-fase-1/`](capturas-fase-1/): panel, formulario y ficha de la
clase, en escritorio y en móvil.

## 2 quater. Concurrencia de aceptaciones (transversal P1)

Guion [`verificar-concurrencia-aceptacion.mjs`](../../backend/scripts/verificar-concurrencia-aceptacion.mjs),
contra la base desechable: tres docentes con sesión, una publicación con enlace
privado y **dos aceptaciones a la vez**.

| Comprobación | Resultado |
|---|---|
| Las dos aceptaciones salen en paralelo (`Promise.all`) | una gana (**201**) y la otra recibe **410** |
| Se crea una sola clase espejo | proyectos **7 → 8**: exactamente uno nuevo |
| Resultado | **6 comprobaciones, 0 fallos** |

La aceptación perdedora responde **410** («el enlace ya no está disponible»), no
409; es la respuesta correcta del flujo y así queda anotado.

## 3. Correo

| Comprobación | Resultado |
|---|---|
| Credenciales y servidor SMTP (`smtp.gmail.com:587`) | `verify()` **correcto** |
| Envío real desde el sistema | **aceptado**: `250 2.0.0 OK … gsmtp`, `messageId` devuelto (12-11-2026, 18:03 UTC, a la cuenta de presidencia) |
| Flujo de la aplicación (recuperación de contraseña) | petición 201 y fila `RECUPERACION_PASSWORD` **vigente** (id 2) |
| Antecedente de enlace usado (prueba de recepción) | `RECUPERACION_PASSWORD` id 1: generada y **usada** el 09-11-2026 |
| Recepción del mensaje de hoy en el buzón | **confirmada por la persona responsable el 12-11-2026** (L-3 cerrado) |

Los correos individuales (invitaciones, verificación, recuperación, calendario) se
mandan directos y **no** dejan fila en `ENVIO_CORREO`; esa tabla es solo la cola de
envíos masivos. Está explicado en
[`../piloto/verificar-correo-saliente.md`](../piloto/verificar-correo-saliente.md).

## 4. Hallazgos, decisiones y limitaciones

| Id | Hallazgo | Prioridad | Estado |
|---|---|---|---|
| L-1 | La base de pruebas `clasesconjuntasbd_test` no estaba siguiendo a Prisma: sus tablas se habían creado con `psql` y `_prisma_migrations` arrastraba una migración fallida, así que `prisma migrate deploy` se negaba a seguir | P1 | **resuelto**: se recreó la base, se aplicaron las **46 migraciones** con `migrate deploy` (`Database schema is up to date!`) y la regresión e2e volvió a pasar **213 de 213** |
| L-2 | La cuenta de demostración de **secretaría de institución** (usuario 77, `antoniosotobeh@gmail.com`) no tiene contraseña documentada, así que ese rol no se pudo incluir en la matriz por API. Las dos cuentas de docente sin institución (`solo.prueba.a` y `solo.prueba.b`) tampoco | P1 | **abierto**; hay que documentar o fijar sus contraseñas |
| L-3 | Correo: envío verificado y recepción **confirmada por la persona responsable** (12-11-2026): el mensaje de prueba llegó a su buzón | P1 | **cerrado** |
| L-4 | La banda en móvil ocupa **399 px** de alto. No desborda y se usa bien, pero no es «poco alto» | P2 | documentado |
| L-5 | Lector de pantalla real: no se probó. Sí se comprobó el texto alternativo, `aria-expanded`, el foco y el contraste | P2 | documentado |
| L-6 | Correo o avisos al publicar un anuncio: no implementado. Decisión: **no aplica** en la fase 3 (el anuncio se ve en la banda y en el tablero) | P2 | cerrado como decisión |
| L-7 | Aviso de presupuesto de CSS en `diseno-certificado.component.css` (391 bytes por encima de 12 kB) | P2 | documentado; ya existía |
| L-8 | Fase 2: faltaban la revisión móvil y las specs de frontend de «buscar par» | P1 | **resuelto el 12-11**: medidas a 390×844 y 768×1024 sin desbordamiento, y dos specs nuevas (`tablero.component.spec.ts`, `formulario.component.spec.ts`) con 10 pruebas en verde |
| L-9 | La base de demostración tiene **datos de pruebas anteriores** que no son de esta pasada: 6 clases espejo/solicitudes (`37, 50, 59, 60, 61, 62`), 5 listas de alumnos y **23 certificados emitidos** (la documentación del proyecto decía «0 emitidos»). No se borraron porque no está claro cuáles se quieren enseñar | P1 | **abierto**; decisión de la persona responsable |

## 5. Limpieza de datos de la base de demostración

Eliminado (registros identificados como prueba, con su id):

| Tabla | Ids | Qué era |
|---|---|---|
| `ANUNCIO_CACE` | 1 | «venta de tamales» (archivado, prueba manual) |
| `ANUNCIO_CACE` | 4 | «Neque porro quisquam…» (`lorem ipsum`) |
| `ANUNCIO_CACE` | 7 y 8 | «Anuncio de la secretaría (cierre fase 3)» y «Segundo anuncio de prueba (prioridad baja)» |
| `ANUNCIO_CACE` | 9 y 10 | Los de la repetición de la matriz de permisos |
| `CONVOCATORIA_CLASE` | 2, 3, 4 y 5 | Publicaciones de la evidencia de la fase 2 (quedaron en `CANCELADA`) |
| `POSTULACION_CONVOCATORIA` | 2, 3 y 4 | Las postulaciones de esas publicaciones |
| `uploads/anuncios` | 58 archivos | Imágenes huérfanas (58 de 59; incluidas las de las pruebas e2e) |

Conservado: el anuncio **id 3** «Jornada de internacionalización» (`ALTA`,
publicado) con su imagen, como dato de demostración.

Comprobado después de limpiar: **0 convocatorias** y **0 postulaciones** en la base
de demostración; la suite e2e de la fase 2 crea y borra las suyas en la base de
pruebas, no en esta.

**Pendiente de revisar en el cierre transversal** (no se tocó porque no está claro
qué se quiere enseñar; ver limitación L-9):

- 6 clases espejo y sus solicitudes (`37, 50, 59, 60, 61, 62`), 5 listas de alumnos
  y **23 certificados emitidos**;
- las cuentas de docente sin institución creadas para QA
  (`solo.prueba.a@clasesespejo.mx` y `solo.prueba.b@clasesespejo.mx`, usuarios 83 y
  84), cuya contraseña no está documentada;
- las imágenes de `uploads/instituciones`, `uploads/avatares` y
  `uploads/certificados-fondos`.

## 6. Pendientes de la pista A

- **Fase 1 (nada comprobado en esta pasada):** registro con correo real confirmado
  desde el buzón; recorrido en navegador del registro, la confirmación y el primer
  acceso; carga de lista desde Excel/CSV; cierre de una clase solitaria; emisión y
  descarga del certificado con sello CACE; enlace privado revocado, vencido y ya
  usado; revisión móvil del panel solitario.
- **Fase 2 (hecha el 12-11, ver §2 bis):** no queda nada pendiente. La revisión
  móvil y las pruebas de frontend que faltaban están hechas (L-8 resuelto), y la
  aceptación que crea la clase está cubierta por la suite e2e.
- **Transversal:** concurrencia de aceptaciones; comprobación del respaldo antes de
  tocar datos; etiqueta de versión y notas de entrega; y las limitaciones L-2
  y L-9.

## 7. Cómo se reproduce

```powershell
# 1. Backend levantado en :3000 (nunca :3001)
cd backend
npx nest build
$env:PORT = "3000"; node dist/src/main

# 2. Regresión
npm test -- --runInBand
npx tsc -p tsconfig.json --noEmit
npm run lint:ci
$env:TEST_DATABASE_URL = "postgresql://postgres:<clave>@localhost:5432/clasesconjuntasbd_test?schema=public"
npx jest --config ./test/jest-e2e.json --runInBand

# 3. Frontend
cd ../frontend
npx tsc -p tsconfig.app.json --noEmit
npx ngc -p tsconfig.app.json --noEmit
npm run lint:ci
npx ng test --watch=false
npx ng build

# 4. Evidencia de la fase 3 (con Chrome en --remote-debugging-port=9222)
node backend/scripts/verificar-cierre-fase3-api.mjs
node backend/scripts/verificar-cierre-fase3-navegador.mjs

# 5. Evidencia de la fase 2: crea y borra sus propias publicaciones
node backend/scripts/verificar-cierre-fase2.mjs
```

Los guiones de evidencia **crean** datos de prueba (anuncios, publicaciones y
postulaciones) y **dicen al final** qué ids y qué imágenes hay que borrar; el de la
fase 2 además borra la publicación por la API. No se dejan puestos.

## 8. Firma

| Fase | Responsable | Fecha | Evidencia | Estado |
|---|---|---|---|---|
| Fase 1 · docente solitario | *(sin asignar)* | — | §2 ter (24 comprobaciones por API + 7 de navegador, todas en verde) + recepción del correo confirmada por la persona | **Lista para firmar** |
| Fase 2 · buscar par | *(sin asignar)* | — | §2 bis (30 comprobaciones, 0 fallos) + 10 pruebas nuevas de frontend + suite `convocatorias.e2e-spec.ts` | **Lista para firmar** |
| Fase 3 · anuncios | *(sin asignar)* | — | §2 de este acta + [implementación](fase-3-anuncios-implementacion.md#8-verificación-de-cierre-12-de-noviembre-de-2026) | **Lista para firmar** |
| Transversal | *(sin asignar)* | — | §1, §2 quater, §3 y §5 de este acta | **Pendiente de dos decisiones**: L-2 (contraseñas de las cuentas de demostración) y L-9 (datos de pruebas anteriores que se quieran conservar) |

Una fase pasa a **Cerrada** cuando la persona responsable escribe su nombre y la
fecha en su fila. Este acta no se firma sola.
