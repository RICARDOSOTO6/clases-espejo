# Fase 2 · Publicar clases y buscar par — cómo quedó implementado

> Estado: **implementada y verificada** el 11 de noviembre de 2026, en la rama
> `feature/fase-2-convocatorias`. La guía funcional y técnica de la fase es
> [`fase-2-convocatorias-clase-espejo.md`](fase-2-convocatorias-clase-espejo.md);
> este documento dice **cómo se construyó** y qué decisiones se cerraron.

## Qué se puede hacer ahora

Un docente —con institución o sin ella— publica una clase en un tablero, otros
docentes se postulan con un mensaje, y cuando el publicador acepta a uno la
**clase espejo queda creada con los dos** y la publicación sale del tablero. La
URL privada de la fase 1 sigue siendo el otro camino, y las dos vías producen la
misma clase.

| Pantalla | Ruta | Quién entra |
|---|---|---|
| Tablero con filtros | `/buscar-par` | cualquier docente con sesión |
| Publicar / editar borrador | `/buscar-par/nueva`, `/buscar-par/:id/editar` | cualquiera |
| Detalle y «me interesa» | `/buscar-par/:id` | cualquiera |
| Mis publicaciones y postulaciones | `/buscar-par/mias` | quien publicó |
| Moderación de la CACE | `/panel/cace/convocatorias` | `moderarConvocatorias` |

## Dónde está el código

- **Reglas puras** en `backend/src/common/convocatorias.ts` (estados, vigencia,
  filtros, textos públicos sin datos de contacto) con su prueba
  `convocatorias.spec.ts` (17 casos).
- **Módulo** `backend/src/convocatorias/`: servicio, controlador de docentes
  (`/convocatorias`) y controlador de la CACE (`/cace/convocatorias`).
- **Creación de la clase** en `backend/src/docente-solitario/clase-formal.service.ts`,
  compartida con la aceptación de una invitación privada: una sola forma de crear
  una clase con dos docentes.
- **Frontend** en `frontend/src/app/features/convocatorias/` (cinco pantallas,
  modelos y servicio en `core/`).

## Decisiones cerradas

1. **Quién puede publicar**: cualquier docente activo con el correo confirmado.
   El servicio lo comprueba en cada llamada con `contextoDeDocente`; un agente o
   una cuenta sin verificar recibe 403.
2. **La institución técnica no se publica nunca**. Si el docente no tiene
   institución real, la publicación guarda `institucionId` nulo y el tablero
   muestra «docente sin institución». Su país sí se muestra.
3. **Sin datos de contacto**: ni correo, ni teléfono, ni documento. El texto
   público se revisa (`problemaDeTextoPublico`) y un mensaje con un correo se
   rechaza con 400.
4. **Una postulación por docente y publicación** (índice único en la base).
5. **Aceptar es atómico**: se reclaman la postulación y la publicación con
   actualizaciones condicionales; si algo cambió mientras se leía, responde 409.
   Las demás postulaciones quedan **rechazadas** (no se borran).
6. **Vencer es perezoso**: no hay proceso en segundo plano; una publicación con
   `expiraEn` pasado se ve como `VENCIDA` y no aparece en el tablero.
7. **Ocultar no cambia el estado**: la CACE marca `oculta` con motivo y autor. Al
   volver a publicar, la ocultación se limpia (es una publicación nueva).
8. **La CACE no publica ni acepta por los docentes**: solo revisa, oculta y
   cierra con motivo, y las dos acciones exigen motivo y dejan rastro.
9. **Correos**: postulación recibida (al publicador), aceptada (al aceptado) y
   rechazada (al interesado, con el motivo si lo hay). Un fallo de correo no
   deshace nada.

## Verificación

| Qué | Resultado |
|---|---|
| `tsc --noEmit` y `nest build` | limpios |
| `lint:ci` (backend y frontend) | limpios |
| Unitarias del backend | 103 en 20 suites |
| Regresión e2e completa (base `_test`) | **213 de 213 en 29 suites** |
| Suite nueva `test/convocatorias.e2e-spec.ts` | 12 de 12 |
| Recorrido HTTP real sobre `:3001` | 13 de 13 |
| Pantallas en el navegador | tablero y «mis publicaciones» revisadas con sesión real |

## Verificación de cierre (12 de noviembre de 2026)

Pasada hecha con la aplicación en `:3000`, dos docentes de verdad y **limpieza
propia**: el guion
[`backend/scripts/verificar-cierre-fase2.mjs`](../../backend/scripts/verificar-cierre-fase2.mjs)
recorre el flujo, lo mide y borra la publicación por la API al terminar.
**30 comprobaciones, 0 fallos.** Capturas en
[`capturas-fase-2/`](capturas-fase-2/).

- **Formulario**: `/buscar-par/nueva` pinta 17 campos (era el P0 de la pantalla en
  blanco) y no deja guardar con datos incompletos.
- **Publicar y ver**: la publicación (201 + `PUBLICADA`) aparece en el tablero de
  la otra docente; la ficha abre y ofrece «Escribir mi mensaje».
- **Postularse**: 201 desde la segunda cuenta, **409** al repetir, y el publicador
  la ve en «Mis publicaciones».
- **Rechazar con motivo**: 201 y la otra docente sigue con **los mismos proyectos**
  (no se crea clase). La aceptación que sí la crea está cubierta por
  `convocatorias.e2e-spec.ts`, porque crearla en la base de demostración dejaría
  una clase espejo real.
- **Permisos**: sin sesión **401**; agente **403**; un objetivo con un correo
  dentro, **400**.
- **Responsive**: tablero, formulario y «mis publicaciones» a **390×844** y
  **768×1024** sin desbordamiento horizontal y con la consola limpia.
- **Pruebas de frontend** nuevas: `tablero.component.spec.ts` y
  `formulario.component.spec.ts` (10 pruebas), con la suite completa en **56**.


## Lo que quedó pendiente

- La **integración** en los archivos compartidos la hace quien una las fases:
  `schema.prisma`, `app.module.ts`, `main.ts` (prefijo `/convocatorias`),
  `common/capacidades.ts` (`moderarConvocatorias`), `app.routes.ts` y el menú del
  esqueleto. Todo eso está aplicado y probado, pero los archivos llevan también
  la fase 3, así que van en un commit de integración aparte.
- El **menú de la CACE no se tocó** (lo pide la guía del paralelo): la pantalla de
  moderación existe en `/panel/cace/convocatorias` y se enlaza cuando el
  integrador decida dónde ponerla.
- No se añadieron notificaciones dentro de la plataforma: los avisos son correo,
  como en la fase 1.
