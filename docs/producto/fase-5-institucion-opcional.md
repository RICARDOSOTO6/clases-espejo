# Guía de la fase 5 · Institución opcional, panel único y solicitudes directas

**Estado:** plan funcional y técnico para la siguiente fase  
**Depende de:** fase 4 terminada  
**Objetivo:** que un docente sin institución use la misma plataforma, el mismo panel de docente y el mismo panel de planificación `/proyectos/:id` que un docente institucional, y que pueda solicitar colaboración a una institución o a otro docente sin quedar limitado a “Buscar par”.

## 1. Idea central

La institución deja de ser el eje del producto.

> **El docente es el usuario principal. La institución es un contexto opcional.**

Eso significa:

- un solo panel de docente;
- un solo listado de clases;
- un solo panel de planificación por proyecto;
- las mismas herramientas de clase para todos;
- solicitudes directas entre docentes e instituciones;
- la institución solo cambia identidad, visibilidad y permisos administrativos.

No habrá un “modo solitario” separado.

## 2. Qué cambia respecto de las fases anteriores

### Hoy

- El docente independiente entra por `/panel/docente-solitario`.
- Su clase privada se gestiona por `/docente-solitario`.
- Puede usar “Buscar par”, pero no tiene un circuito directo hacia una institución.
- La institución técnica temporal existe en la base, pero debe permanecer oculta.

### Después de la fase 5

- Todos los docentes entran por `/panel`.
- `/panel/docente-solitario` queda como redirección.
- “Mis clases” muestra las clases privadas, públicas y mixtas.
- Abrir una clase lleva siempre a `/proyectos/:id`.
- Las herramientas de planificación son las mismas.
- El docente independiente puede enviar y recibir solicitudes directas.
- La institución no es requisito para crear, invitar, planificar, cerrar ni certificar.

## 3. Alcance

### Incluido

- Panel único para todos los docentes.
- Redirección de la ruta antigua.
- Planificación única en `/proyectos/:id`.
- Solicitudes directas a una institución o a un docente.
- Bandeja de solicitudes recibidas y enviadas.
- Aceptar, rechazar, retirar y dejar vencer una solicitud.
- Creación de la clase cuando se acepta.
- Notificaciones dentro de la plataforma.
- Compatibilidad con clases de dos, tres o cuatro docentes.
- Certificados con sello institucional y sello CACE según corresponda.
- Permisos de agente y secretaría institucional solo dentro de su institución.

### Fuera de alcance

- Más de cuatro docentes por clase. Eso ya está cerrado en la fase 4.
- Cuentas de estudiantes.
- Chat libre o mensajería instantánea.
- Exponer correos o teléfonos.
- Eliminar el rol de agente.
- Eliminar la CACE.
- Red social de docentes.
- Recomendación automática con inteligencia artificial.
- Pagos, videollamadas o marketplace.

## 4. Actores y permisos

| Actor | Puede |
|---|---|
| Docente sin institución | Crear clases, buscar par, solicitar colaboración, planificar, certificar |
| Docente con institución | Lo mismo, con su contexto institucional |
| Docente destino | Aceptar o rechazar una solicitud directa |
| Agente de institución | Recibir, asignar y responder solicitudes dirigidas a su institución |
| Secretaría de institución | Apoyar la bandeja institucional si tiene la capacidad |
| Presidencia/secretaría de la CACE | Moderar publicaciones y anuncios; no sustituye a la institución |
| Estudiante | No tiene cuenta |

Reglas:

- el rol principal sigue siendo `DOCENTE`;
- tener o no institución no cambia el rol;
- la pertenencia institucional es un vínculo activo, no una condición para operar;
- el agente sigue existiendo para las instituciones que lo usan;
- ninguna solicitud se responde sin sesión;
- nadie puede ver el correo de otra persona.

## 5. Panel único

Ruta principal:

```text
/panel
```

Menú propuesto:

```text
Inicio
Mis clases
Buscar par
Solicitudes
Certificados
Mi perfil
Ayuda
```

Cambios condicionales:

| Elemento | Docente sin institución | Docente con institución |
|---|---|---|
| Nombre e identidad | Docente independiente | Docente + institución |
| Institución | No se muestra una institución real | Se muestra la institución |
| Agente | No aparece | Solo si tiene relación institucional |
| Clases | Todas | Todas |
| Planificación | `/proyectos/:id` | `/proyectos/:id` |
| Certificados | Sello CACE cuando corresponda | Sellos institucionales |
| Administración institucional | No aparece | Solo si tiene capacidad |

La ruta antigua `/panel/docente-solitario` redirige a `/panel`. No se mantiene un panel alternativo.

## 6. Planificación única

La planificación de una clase **no se duplica** para docentes independientes.

Ruta única:

```text
/proyectos/:id
```

Herramientas que deben funcionar igual:

- calendario;
- sesiones;
- fecha y hora;
- enlace virtual;
- docentes participantes;
- cupos de la fase 4;
- lista de alumnos por institución;
- evidencias;
- reportes;
- cierre de la clase;
- certificados.

La institución solo cambia:

- el logo o la identidad que se muestra;
- la lista a la que pertenece el docente;
- las acciones administrativas;
- los permisos del agente o de la secretaría.

No debe cambiar:

- la posibilidad de abrir la clase;
- la posibilidad de planificar sesiones;
- la posibilidad de cargar la lista;
- la posibilidad de cerrar;
- la posibilidad de descargar certificados.

## 7. Solicitudes directas

### Qué son

Una solicitud directa es una petición concreta para colaborar en una clase.

No es un chat libre. Tiene:

- destino;
- materia;
- nivel;
- objetivo;
- fechas propuestas;
- mensaje;
- estado;
- respuesta;
- trazabilidad.

### Destinos

1. **Institución**: la solicitud entra en la bandeja de la institución.
2. **Docente con institución**: se envía a esa persona y su institución recibe una notificación obligatoria en la bandeja.
3. **Docente sin institución**: se envía directamente y la recibe en su bandeja.

### Flujo a una institución

1. El docente independiente busca una institución.
2. Pulsa **Solicitar colaboración**.
3. Completa la propuesta.
4. La institución la recibe.
5. El agente o la secretaría la revisa.
6. Si la acepta, la asigna a un docente.
7. El docente asignado confirma.
8. Se crea la clase o se abre el proyecto.
9. La solicitud queda como `ACEPTADA`.

No se crea una clase solo porque la institución la acepte: falta la confirmación del docente asignado.

### Flujo a un docente

1. El solicitante abre el perfil del docente.
2. Pulsa **Solicitar colaboración**.
3. El docente recibe la solicitud.
4. La institución del docente recibe una notificación en su bandeja, sin bloquear la solicitud.
5. El docente acepta o rechaza.
6. Si acepta, se crea la clase con el cupo correspondiente.

El docente institucional puede aceptar directamente sin una aprobación previa de su institución. La institución queda informada y conserva el historial.

### Flujo entre docentes independientes

Igual que el anterior, sin institución de por medio.

## 8. Estados de la solicitud

```text
BORRADOR
  ↓ enviar
ENVIADA
  ↓ institución la recibe
EN_REVISION
  ↓ asignada a un docente
ASIGNADA
  ↓ el docente confirma
ACEPTADA
  ↓
CLASE_CREADA

ENVIADA → RECHAZADA
ENVIADA → RETIRADA
ENVIADA → VENCIDA
EN_REVISION → RECHAZADA
ASIGNADA → RECHAZADA
```

Reglas:

- `BORRADOR`: solo el solicitante.
- `ENVIADA`: nadie la ha abierto todavía.
- `EN_REVISION`: una institución la está evaluando.
- `ASIGNADA`: la institución eligió un docente; falta su confirmación.
- `ACEPTADA`: ambas partes aceptaron.
- `CLASE_CREADA`: se creó el proyecto.
- `RECHAZADA`, `RETIRADA`, `VENCIDA`: no crean clase.

La solicitud vencida no se borra: queda en el historial.

## 9. Bandeja de solicitudes

En `/panel`, sección **Solicitudes**:

- **Recibidas**;
- **Enviadas**;
- **Pendientes de mi institución**;
- **Historial**.

Cada fila muestra:

- quién la envía;
- a quién va;
- materia y nivel;
- estado;
- fecha;
- acción disponible.

No muestra correo ni teléfono.

### Contadores

- solicitudes recibidas pendientes;
- solicitudes enviadas pendientes;
- solicitudes asignadas por confirmar.

## 10. Reglas de negocio

- Un docente puede tener como máximo **3 solicitudes pendientes** enviadas.
- Una institución puede acumular solicitudes, pero cada una vence en **30 días**.
- Una solicitud directa a un docente institucional se acepta o rechaza por el docente; la institución recibe una notificación obligatoria.
- La notificación a la institución no es una aprobación: no bloquea la respuesta del docente.
- No se puede enviar dos solicitudes iguales a la misma persona o institución en 24 horas.
- Una institución no puede aceptar una solicitud si no tiene un docente disponible.
- Cuando la solicitud va dirigida a una institución, la institución **siempre** asigna a un docente y ese docente debe confirmar.
- Un docente no puede estar asignado a dos solicitudes de la misma clase.
- La solicitud aceptada crea una clase con cupo de la fase 4.
- El cupo se valida al aceptar; si se llenó mientras tanto, la solicitud queda rechazada con motivo.
- El solicitante puede retirar mientras no esté aceptada.
- La institución puede rechazar con motivo.
- El docente asignado puede rechazar; la institución puede reasignar.
- No se exponen datos de contacto.
- La solicitud no sustituye a “Buscar par”: es un canal directo.

## 11. Modelo de datos propuesto

### Perfil del docente

No se crea un rol “solitario”.

El docente sigue siendo `Docente`. La institución es opcional:

- si tiene un `DocenteInstitucion` activo con una institución real, se muestra la institución;
- si no tiene ninguno, se muestra como docente independiente;
- la institución técnica temporal se conserva **solo como detalle interno** mientras sea necesaria.

En una fase posterior se puede eliminar esa institución técnica y hacer nullable la relación, pero **no es obligatorio para esta fase**.

### `SolicitudColaboracion`

```prisma
model SolicitudColaboracion {
  id                   Int       @id @default(autoincrement())
  solicitanteUsuarioId Int
  docenteSolicitanteId Int
  destinoTipo          String    // INSTITUCION | DOCENTE
  institucionDestinoId Int?      // si destinoTipo = INSTITUCION
  docenteDestinoId     Int?      // si destinoTipo = DOCENTE
  titulo               String
  materia              String
  nivelEducativo       String
  objetivo             String
  fechaInicio          DateTime?
  fechaFin             DateTime?
  mensaje              String
  estado               String    @default("BORRADOR")
  asignadaAUsuarioId   Int?
  motivoRechazo        String    @default("")
  /// Cuándo se avisó a la institución de una solicitud directa a su docente.
  institucionNotificadaEn DateTime?
  creadoEn             DateTime  @default(now())
  enviadaEn            DateTime?
  resueltaEn           DateTime?
  expiraEn             DateTime?
  proyectoId           Int?
}
```

Reglas:

- `proyectoId` se llena solo cuando la clase se crea.
- `destinoTipo` determina qué campo de destino se usa.
- No se guarda el correo como parte de la solicitud.
- El token o enlace privado no se guarda en claro.

### Reutilización

La creación de la clase debe usar el mismo servicio que las fases 2 y 4:

- `ClaseFormalService` o el servicio equivalente;
- mismo proyecto;
- mismos participantes;
- mismos cupos;
- mismos certificados.

La solicitud no crea una clase por su cuenta.

## 12. API

### Solicitudes

| Método | Ruta | Uso |
|---|---|---|
| `GET` | `/solicitudes-colaboracion` | Bandeja propia |
| `POST` | `/solicitudes-colaboracion` | Crear y enviar |
| `GET` | `/solicitudes-colaboracion/:id` | Detalle |
| `POST` | `/solicitudes-colaboracion/:id/retirar` | Retirar |
| `POST` | `/solicitudes-colaboracion/:id/aceptar` | Docente destino |
| `POST` | `/solicitudes-colaboracion/:id/rechazar` | Docente destino |
| `POST` | `/solicitudes-colaboracion/:id/asignar` | Institución |
| `POST` | `/solicitudes-colaboracion/:id/confirmar` | Docente asignado |

### Instituciones

| Método | Ruta | Uso |
|---|---|---|
| `GET` | `/instituciones/:id/solicitudes` | Bandeja institucional |
| `POST` | `/instituciones/:id/solicitudes/:solicitudId/asignar` | Asignar a docente |

### Compatibilidad

- `/docente-solitario/*` se mantiene como alias interno mientras existan clientes antiguos.
- `/panel/docente-solitario` redirige a `/panel`.
- `/proyectos/:id` no cambia de ruta ni de contrato.
- “Buscar par” sigue funcionando.

## 13. Pantallas

### Panel común

- `/panel`
- `/panel/docente-solitario` → redirección
- Solicitudes en el menú
- Instituciones visibles solo si el docente tiene una

### Solicitudes

- `/solicitudes` o sección dentro de `/panel`
- Formulario de nueva solicitud
- Bandeja recibida/enviada
- Detalle con estados
- Confirmación antes de rechazar
- Historial

### Proyecto

- `/proyectos/:id` sin cambios de ruta
- Mismas herramientas para todos
- Bloque de institución condicional
- Docentes de la fase 4
- Listas y certificados

### Institución

- Bandeja de solicitudes institucionales
- Asignación a docentes
- Historial
- Solo para agente o secretaría con capacidad

## 14. Notificaciones

- Al recibir una solicitud: aviso al destino.
- Al enviar una solicitud directa a un docente institucional: aviso obligatorio a su institución.
- Al asignar una solicitud: aviso al docente.
- Al aceptar: aviso al solicitante.
- Al rechazar: aviso con motivo.
- Al vencer: aviso al solicitante y cierre de la bandeja.
- No se manda el correo del destinatario.
- En esta fase **solo se exige la bandeja interna**. No se envía correo.
- La integración de correo real puede venir después, sin cambiar el flujo.

## 15. Seguridad y privacidad

- Solo usuarios autenticados.
- Solo el destinatario o la institución destinataria puede resolver.
- Solo el solicitante puede retirar.
- No se pueden ver solicitudes ajenas.
- No se muestran correos ni teléfonos.
- Límite de solicitudes por docente y por institución.
- Bloqueo de cuentas que hacen spam.
- Historial de cambios.
- Validación de cupos al aceptar.
- No se puede usar una solicitud para saltarse el cupo de la fase 4.
- No se puede acceder a `/proyectos/:id` si no se participa en el proyecto.

## 16. Criterios de aceptación

1. Un docente sin institución entra a `/panel`, no a un panel separado.
2. `/panel/docente-solitario` redirige a `/panel`.
3. El panel muestra las mismas herramientas de clase.
4. Abrir una clase lleva a `/proyectos/:id`.
5. El docente independiente puede planificar sesiones, lista, cierre y certificados.
6. Un docente independiente puede solicitar colaboración a una institución.
7. La institución recibe la solicitud en su bandeja.
8. El agente o secretaría puede asignarla a un docente.
9. El docente asignado confirma.
10. Se crea la clase con el cupo de la fase 4.
11. Un docente independiente puede solicitar a otro docente.
12. Un docente institucional puede recibir una solicitud directa y aceptarla sin aprobación previa.
13. La institución del docente recibe el aviso en su bandeja, sin bloquear la respuesta.
14. Un docente institucional puede solicitar a un docente independiente.
15. Rechazar o retirar no crea clase.
16. Una solicitud vencida no se puede aceptar.
17. No se exponen correos ni teléfonos.
18. Las clases y certificados de las fases 1 a 4 siguen funcionando.
19. “Buscar par” sigue funcionando.
20. Los anuncios de la fase 3 siguen funcionando.
21. La institución no es requisito para ninguna herramienta de planificación.
22. Las acciones de agente o administración solo aparecen a quien corresponde.
23. La bandeja interna funciona sin depender de correo.

## 17. Migración y compatibilidad

- No se elimina la institución técnica en esta fase.
- Se oculta en la interfaz.
- Se mantienen las relaciones actuales.
- Se mantienen los endpoints antiguos como alias.
- Se redirige `/panel/docente-solitario`.
- Se conservan los proyectos existentes.
- No se reescriben certificados.
- No se reescriben clases.
- La migración de la institución técnica a un modelo nullable puede quedar para una fase posterior.

## 18. Plan de implementación

| Semana | Trabajo |
|---|---|
| 1 | Panel único, redirecciones y perfil opcional |
| 2 | Bandeja, modelo y API de solicitudes |
| 3 | Solicitud a institución y a docente |
| 4 | `/proyectos/:id` con acceso para docentes independientes |
| 5 | Permisos, límites, notificaciones internas y pruebas |
| 6 | Regresión, móvil, datos de prueba y cierre |

## 19. Riesgos

- **Permisos**: un docente independiente no debe ver acciones de agente o de institución.
- **Doble camino**: no crear un panel de proyecto distinto.
- **Solicitudes masivas**: límites y bloqueo.
- **Instituciones sin docente disponible**: no aceptar una solicitud sin asignación.
- **Cupo de la fase 4**: la solicitud no puede sobrepasar el máximo.
- **Institución técnica visible**: revisar que no aparezca en la interfaz.
- **Correo**: no convertirlo en requisito para operar.
- **Regresión**: las fases 1 a 4 deben seguir funcionando.

## 20. Decisiones cerradas

Estas decisiones quedaron confirmadas para empezar la fase 5:

- La institución **siempre asigna a un docente** cuando la solicitud va dirigida a la institución.
- El docente asignado **debe confirmar**; la institución no crea la clase por sí sola.
- Un docente institucional **puede recibir solicitudes directas** sin aprobación previa.
- La institución del docente **debe ser notificada** de la solicitud directa, pero la notificación no bloquea la respuesta.
- El límite es de **3 solicitudes pendientes** por docente.
- La vigencia es de **30 días**.
- **No se reabre** una solicitud rechazada: se crea una nueva.
- En esta fase las notificaciones son **solo dentro de la plataforma**. El correo queda para después.

Siguen abiertas, para una revisión posterior:

- cuántas solicitudes puede acumular una institución;
- si una institución puede desactivar las solicitudes directas a sus docentes.

El correo no queda en esta fase: la bandeja interna es suficiente por ahora.

## 21. Regla final

La fase 5 no consiste en “quitar la institución”.

Consiste en que la institución **no sea un requisito** para usar la plataforma, y en que el docente independiente tenga el mismo panel, la misma planificación y las mismas oportunidades de colaboración que cualquier otro docente.
