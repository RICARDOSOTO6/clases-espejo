# Fase 5 · Institución opcional, panel único y solicitudes directas — cómo quedó

> Estado: **implementada y verificada** el 13 de noviembre de 2026. La guía
> funcional y técnica es [`fase-5-institucion-opcional.md`](fase-5-institucion-opcional.md).

## Qué cambió

La institución deja de ser el eje del producto. Un docente sin institución entra
por el **mismo** panel, ve las **mismas** clases y planifica en el **mismo**
`/proyectos/:id`. Y gana un canal nuevo, las **solicitudes directas**: pedir una
clase a una institución o a un docente concreto, sin depender de «Buscar par».

## Panel único

- `/panel/docente-solitario` ahora **redirige** a `/panel`: hay un solo panel de
  docente.
- El acceso ya no manda a un panel aparte a quien no tiene institución.
- El menú del docente gana **Solicitudes** y lo conserva todo lo demás; lo que
  cambia es lo que se ve dentro (institución, acciones de agente), no la puerta.
- `/proyectos/:id` no se tocó: ya dejaba entrar a cualquier docente del proyecto,
  con institución o sin ella.

## Solicitudes directas

Modelo nuevo `SOLICITUD_COLABORACION` y las reglas en
`backend/src/common/solicitudes-colaboracion.ts` (con 9 pruebas): estados,
vigencia de 30 días, tope de 3 pendientes, bloqueo de repetir destino en 24 h y
los textos de cada estado.

| Ruta | Qué hace |
|---|---|
| `GET /solicitudes-colaboracion` | Bandeja propia: enviadas, recibidas, asignadas y contadores |
| `POST /solicitudes-colaboracion` | Crear y enviar (a institución o a docente) |
| `POST /:id/retirar` | El solicitante la retira |
| `POST /:id/aceptar` | El docente destino acepta y **se crea la clase** |
| `POST /:id/confirmar` | El docente asignado confirma y **se crea la clase** |
| `POST /:id/rechazar` | Docente destino, asignado o institución, con motivo |
| `GET /instituciones/:id/solicitudes` | Bandeja institucional (agente, secretaría o docente de esa institución) |
| `POST /instituciones/:id/solicitudes/:id/asignar` | La institución la asigna a uno de sus docentes |

Los dos flujos de la guía quedan así:

- **A una institución**: llega a su bandeja → la institución la asigna a un
  docente → ese docente confirma → se crea la clase. La institución **no** crea
  la clase sola.
- **A un docente**: la responde él mismo, sin aprobación previa; su institución
  queda avisada (se marca `institucionNotificadaEn`) pero eso no bloquea nada.

La clase la crea `ClaseFormalService`, igual que la URL privada y «Buscar par»:
mismo proyecto, mismos participantes, mismo cupo de la fase 4 y mismos
certificados. Las sesiones se arman después dentro de la clase: la solicitud
propone fechas, no las impone.

## Lo que no se hizo (y por qué)

- **No hay correo**: la guía lo deja fuera de esta fase; la bandeja interna es el
  único aviso. Las notificaciones son la bandeja y sus contadores.
- **La solicitud crea la clase con dos docentes**: el modelo propuesto por la
  guía no lleva cupo y ampliarlo después se hace desde la clase, como en la fase
  4. Queda anotado como decisión pendiente si la solicitud debe permitir elegir
  cupo de 3 o 4 desde el principio.
- **No se eliminó la institución técnica temporal**: se mantiene oculta, como
  pedía la guía.

## Verificación

| Qué | Resultado |
|---|---|
| `tsc --noEmit`, `nest build`, `ng build` | limpios |
| `lint:ci` (backend y frontend) | limpios |
| Unitarias | las de la fase, con las 9 nuevas de las solicitudes |
| Suite nueva `test/solicitudes-colaboracion.e2e-spec.ts` | **8 de 8** |
| Regresión e2e completa | a la vista en el acta de cierre |

La suite comprueba: bandeja de un docente sin institución; solicitud a una
institución que se asigna y se confirma (y que **no** crea clase antes de la
confirmación); solicitud a un docente que la acepta él; rechazar y retirar sin
crear clase; el bloqueo de duplicados; el tope de tres; la solicitud vencida que
no se puede aceptar; y que nadie resuelve la solicitud de otro. Ninguna respuesta
lleva correos ni teléfonos.
