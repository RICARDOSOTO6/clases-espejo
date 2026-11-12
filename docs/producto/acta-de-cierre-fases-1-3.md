# Acta de cierre · fases 1, 2 y 3

**Fecha de la revisión:** 12 de noviembre de 2026
**Guía que se sigue:** [`cierre-fases-1-3.md`](cierre-fases-1-3.md)
**Estado:** acta **abierta**. Ninguna fase está firmada: la firma la pone la
persona responsable, no este documento.

> **Qué cubre esta pasada.** La revisión de este día se hizo sobre la **fase 3
> (anuncios)** y sobre lo transversal que se puede comprobar sin tocar clases ni
> certificados, que es la división de pistas de la guía (§5, «pista B»). Los
> pendientes de la **pista A** (registro con correo real, lista desde Excel/CSV,
> cierre de clase, certificado, postulación con dos sesiones, concurrencia de
> aceptaciones) siguen abiertos y figuran al final con su prioridad. No se
> declaran hechos: no hay evidencia de esta pasada.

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
| `npx ng test --watch=false` · frontend | **12 archivos · 46 pruebas**, en verde |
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

## 3. Correo

| Comprobación | Resultado |
|---|---|
| Credenciales y servidor SMTP (`smtp.gmail.com:587`) | `verify()` **correcto** |
| Envío real desde el sistema | **aceptado**: `250 2.0.0 OK … gsmtp`, `messageId` devuelto (12-11-2026, 18:03 UTC, a la cuenta de presidencia) |
| Flujo de la aplicación (recuperación de contraseña) | petición 201 y fila `RECUPERACION_PASSWORD` **vigente** (id 2) |
| Antecedente de enlace usado (prueba de recepción) | `RECUPERACION_PASSWORD` id 1: generada y **usada** el 09-11-2026 |
| Recepción del mensaje de hoy en el buzón | **pendiente de confirmación de la persona** (limitación L-3) |

Los correos individuales (invitaciones, verificación, recuperación, calendario) se
mandan directos y **no** dejan fila en `ENVIO_CORREO`; esa tabla es solo la cola de
envíos masivos. Está explicado en
[`../piloto/verificar-correo-saliente.md`](../piloto/verificar-correo-saliente.md).

## 4. Hallazgos, decisiones y limitaciones

| Id | Hallazgo | Prioridad | Estado |
|---|---|---|---|
| L-1 | La base de pruebas `clasesconjuntasbd_test` tiene **una migración fallida registrada** (`20260831155142_agregar_token_invitacion_usuario`, del 10-11-2026). Las tablas están al día y la suite e2e pasa, pero `prisma migrate deploy` se niega a seguir | P1 | **abierto**; se arregla con `prisma migrate resolve --applied` |
| L-2 | La cuenta de demostración de **secretaría de institución** (usuario 77, `antoniosotobeh@gmail.com`) no tiene contraseña documentada, así que ese rol no se pudo incluir en la matriz por API | P1 | **abierto**; documentarla o fijarla |
| L-3 | Correo: el envío está verificado; la **recepción** en el buzón la tiene que confirmar la persona | P1 | **abierto** hasta confirmación |
| L-4 | La banda en móvil ocupa **399 px** de alto. No desborda y se usa bien, pero no es «poco alto» | P2 | documentado |
| L-5 | Lector de pantalla real: no se probó. Sí se comprobó el texto alternativo, `aria-expanded`, el foco y el contraste | P2 | documentado |
| L-6 | Correo o avisos al publicar un anuncio: no implementado. Decisión: **no aplica** en la fase 3 (el anuncio se ve en la banda y en el tablero) | P2 | cerrado como decisión |
| L-7 | Aviso de presupuesto de CSS en `diseno-certificado.component.css` (391 bytes por encima de 12 kB) | P2 | documentado; ya existía |

## 5. Limpieza de datos de la base de demostración

Eliminado (registros identificados como prueba, con su id):

| Tabla | Ids | Qué era |
|---|---|---|
| `ANUNCIO_CACE` | 1 | «venta de tamales» (archivado, prueba manual) |
| `ANUNCIO_CACE` | 4 | «Neque porro quisquam…» (`lorem ipsum`) |
| `ANUNCIO_CACE` | 7 y 8 | «Anuncio de la secretaría (cierre fase 3)» y «Segundo anuncio de prueba (prioridad baja)» |
| `ANUNCIO_CACE` | 9 y 10 | Los de la repetición de la matriz de permisos |
| `uploads/anuncios` | 58 archivos | Imágenes huérfanas (58 de 59; incluidas las de las pruebas e2e) |

Conservado: el anuncio **id 3** «Jornada de internacionalización» (`ALTA`,
publicado) con su imagen, como dato de demostración.

**Pendiente de revisar en el cierre transversal** (no se tocó en esta pasada porque
es de la pista A): las cuentas de docente creadas para QA
(`solo.prueba.a@clasesespejo.mx` y `solo.prueba.b@clasesespejo.mx`, usuarios 83 y
84), las publicaciones de prueba de «buscar par» y las imágenes de
`uploads/instituciones`, `uploads/avatares` y `uploads/certificados-fondos`.

## 6. Pendientes de la pista A (sin evidencia en esta pasada)

Estos criterios de la guía **no** se comprobaron hoy y por eso no se pueden firmar:

- **Fase 1:** registro con correo real confirmado desde el buzón; recorrido en
  navegador del registro, la confirmación y el primer acceso; carga de lista
  desde Excel/CSV; cierre de una clase solitaria; emisión y descarga del
  certificado con sello CACE; enlace privado revocado, vencido y ya usado.
- **Fase 2:** postulación con una segunda cuenta; aceptación que crea la clase;
  rechazo y retiro que no la crean; publicación llena o cerrada que sale del
  tablero; permisos de agente y de usuario sin sesión; pruebas de frontend del
  tablero y del formulario.
- **Transversal:** concurrencia de aceptaciones; comprobación del respaldo antes
  de tocar datos; etiqueta de versión y notas de entrega.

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
```

Los dos guiones de evidencia **crean** anuncios de prueba y **dicen al final** qué
ids y qué imágenes hay que borrar. No se dejan puestos.

## 8. Firma

| Fase | Responsable | Fecha | Evidencia | Estado |
|---|---|---|---|---|
| Fase 1 · docente solitario | *(sin asignar)* | — | pendiente de la pista A | **Pendiente** |
| Fase 2 · buscar par | *(sin asignar)* | — | pendiente de la pista A | **Pendiente** |
| Fase 3 · anuncios | *(sin asignar)* | — | §2 de este acta + [implementación](fase-3-anuncios-implementacion.md#8-verificación-de-cierre-12-de-noviembre-de-2026) | **Lista para firmar** |
| Transversal | *(sin asignar)* | — | §1, §3 y §5 de este acta | **Pendiente** (L-1, L-2, L-3) |

Una fase pasa a **Cerrada** cuando la persona responsable escribe su nombre y la
fecha en su fila. Este acta no se firma sola.
