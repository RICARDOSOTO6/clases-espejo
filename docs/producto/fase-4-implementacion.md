# Fase 4 · Clases con más de dos docentes — cómo quedó implementada

> Estado: **implementada y verificada** el 12 de noviembre de 2026. La guía
> funcional y técnica es [`fase-4-mas-de-dos-docentes.md`](fase-4-mas-de-dos-docentes.md);
> este documento dice **cómo se construyó** y qué decisiones se cerraron al hacerlo.

## Qué cambió

Hasta la fase 3 una clase espejo tenía **exactamente dos docentes**. Ahora el
creador elige el cupo —2, 3 o 4— y la clase se va llenando por la URL privada de
la fase 1 o por las postulaciones de «Buscar par». El creador cuenta como uno de
ellos y la clase de dos sigue funcionando igual que siempre.

## Las reglas, en un solo sitio

`backend/src/common/cupo.ts` (con `cupo.spec.ts`, 10 casos) define:

| Regla | Valor |
|---|---|
| Docentes por clase | 2 a 4 (el creador cuenta) |
| Docentes por institución real | máximo 2 |
| Vigencia | la de siempre (30 días; el enlace, 7) |
| Quién puede entrar | docente activo con el correo confirmado |

Y devuelve ya calculados los textos («Falta 1 docente», «Clase completa»), los
lugares libres y el motivo exacto del «no», para que la API y las pantallas no
repitan números.

**La invitación guarda invitados, no el total.** `INVITACION_CLASE.cupo_maximo`
es cuántos docentes **más** admite el enlace, con valor por defecto 1: así las
invitaciones de la fase 1 siguen siendo de un solo uso sin migrar nada.
`CONVOCATORIA_CLASE.docentes_maximo` sí es el total, porque la publicación siempre
lleva al creador dentro.

## Dónde está el código

- **Migraciones**: `cupo_docentes` (las tres columnas con sus valores por defecto)
  y `aceptaciones_de_invitacion` (la tabla de auditoría).
- **`ClaseFormalService.sumarDocente`**: la pieza nueva. La clase se crea con el
  primer docente que entra y los demás **se suman** a la misma clase; comprueba
  cupo, duplicados y tope por institución dentro de la transacción de quien llama.
- **Invitaciones** (`invitaciones-clase.service.ts`): el reclamo del lugar es
  comparar-y-cambiar sobre `aceptados`; al llenarse, el enlace pasa a `USADA` y
  deja de aceptar. Cada aceptación queda en `INVITACION_CLASE_ACEPTACION`.
- **«Buscar par»** (`convocatorias.service.ts`): aceptar suma docentes hasta
  llenar el cupo; la publicación sigue abierta mientras queden lugares y se cierra
  (`EMPAREJADA`) al completarse, dejando sin efecto las postulaciones pendientes.
- **Pantallas**: selector de cupo en el borrador de la clase y en la publicación;
  «2 de 4 docentes» y los lugares libres en el tablero, el detalle y «mis
  publicaciones»; en «mis publicaciones» se acepta a varios sin salir de la
  pantalla.

## Decisiones cerradas al implementar

1. **El cupo no se guarda como estado**: se cuenta de los docentes del proyecto en
   cada lectura, y lo que se guarda es el cupo que eligió el creador.
2. **El tope por institución cuenta docentes**, no participaciones: una institución
   con un participante puede tener dos docentes dentro. El docente independiente
   nunca choca con el tope, porque su institución técnica es solo suya.
3. **El rol del tercero y del cuarto** es `COLABORADOR` en `PROYECTO_DOCENTE` y
   `COLABORADORA` en `PROYECTO_PARTICIPANTE`, como el resto del modelo.
4. **Si una institución ya participa**, el docente que se suma no crea otro
   participante: la lista de alumnos y los sellos son por institución.
5. **Dos aceptaciones a la vez**: el reclamo del lugar es atómico y, si chocan,
   una recibe 409 con «alguien acaba de ocupar ese lugar» y la persona reintenta.
   El cupo nunca se pasa.
6. **El cupo no se cambia** una vez que hay docentes aceptados.
7. **El creador puede revocar o publicar de nuevo el enlace** mientras queden
   lugares, aunque la clase ya exista.
8. **El certificado no cambió**: ya imprimía los sellos de todas las instituciones
   reales y un solo sello de la CACE si hay docentes independientes, hasta cuatro.
   Con una clase de cuatro salen como máximo tres o cuatro sellos, que es lo que
   el diseño admite.

## Verificación

| Qué | Resultado |
|---|---|
| `tsc --noEmit` y `nest build` | limpios |
| `lint:ci` (backend y frontend) y `ng build` | limpios |
| Unitarias | **113 en 21 suites** (las 10 nuevas del cupo) |
| Suite nueva `test/cupo-docentes.e2e-spec.ts` | **6 de 6** |
| Regresión e2e completa | a la vista en el cierre |

La suite de la fase 4 cubre: clase de dos sin cambios, enlace con cupo 3 que
acepta dos y rechaza al cuarto, el mismo docente dos veces (409), dos aceptaciones
simultáneas sin pasarse del cupo, el tope de dos docentes por institución y la
publicación de «Buscar par» que admite dos aceptaciones y se cierra al llenarse.

## Lo que queda fuera

Más de cuatro docentes, cuentas de estudiantes, instituciones opcionales para
todos los roles (fase 5), pagos y videollamadas. Y el cambio de sello del
certificado: sigue igual.
