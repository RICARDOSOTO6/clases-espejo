# Guía de la fase 4 · Clases con más de dos docentes

**Estado:** plan funcional y técnico para la siguiente fase  
**Depende de:** fases 1, 2 y 3 cerradas  
**Objetivo:** permitir clases espejo con **tres o cuatro docentes** sin romper las clases actuales de dos ni la URL privada de la fase 1.

## 1. Alcance

La fase 4 cambia una regla de negocio central: hasta ahora una clase espejo tiene **exactamente dos docentes**. La nueva regla es:

- mínimo: **2 docentes**;
- máximo inicial: **4 docentes**;
- el creador cuenta como uno de ellos;
- al menos dos instituciones o docentes independientes deben participar;
- una misma institución puede aportar como máximo **2 docentes**;
- el cupo restante se llena por invitación privada o por postulaciones públicas de la fase 2.

### Fuera de alcance

- Más de cuatro docentes en esta primera entrega.
- Cuentas de estudiantes.
- Eliminación definitiva del agente.
- Instituciones opcionales para todos los roles. Eso queda para la fase 5.
- Pagos, chat privado o videollamadas integradas.
- Cambiar el sello de la CACE o el diseño del certificado más allá de soportar varias instituciones.

## 2. Decisiones recomendadas

Estas decisiones son las que deben cerrarse antes de escribir código:

1. **Máximo cuatro docentes** por clase. Es suficiente para validar el modelo y evita una explosión de casos.
2. **Máximo dos docentes de la misma institución real**. Una clase de cuatro puede tener dos de una institución y dos de otra, o combinaciones con docentes independientes.
3. **El creador es el responsable** de la clase: invita, acepta postulaciones y cierra.
4. **El cupo se calcula**: `1 creador + docentes aceptados`.
5. **La clase deja de aceptar docentes cuando alcanza el máximo**. No se puede “sobrellenar” para luego expulsar.
6. **El cupo no se cambia después de que la clase tenga docentes aceptados**, salvo reducirlo cuando aún no se llenó y con una regla explícita.
7. **Las clases antiguas siguen con dos**. No se migran a cuatro ni se exige cambiar nada.
8. **El enlace privado de la fase 1 cambia de semántica solo para las clases nuevas**: puede usarse hasta llenar el cupo. Las invitaciones existentes conservan su comportamiento de un solo uso.

## 3. Actores y permisos

| Actor | Puede |
|---|---|
| Docente creador | Crear, invitar, aceptar postulaciones, cerrar, cancelar |
| Docente participante | Ver la clase, cargar su lista, ver sesiones, descargar certificados de sus alumnos |
| Docente institucional | Participar con su institución; el cupo institucional se respeta |
| Docente independiente | Participar con su institución técnica temporal; no se muestra como institución |
| Secretaría de la CACE | Moderar publicaciones y consultar historial |
| Presidencia de la CACE | Moderar y resolver casos excepcionales |
| Agente | No participa en esta fase; conserva sus funciones actuales |

Reglas de autorización:

- solo docentes activos y verificados pueden aceptar o postularse;
- el creador no puede aceptar su propia postulación;
- un docente no puede ocupar dos cupos en la misma clase;
- un docente no puede estar en dos instituciones distintas dentro de la misma clase;
- el participante puede salir de la clase mientras la clase no esté cerrada;
- el creador no puede expulsar a un participante ya aceptado sin dejar auditoría.

## 4. Flujo por URL privada

Este flujo conserva la fase 1, pero con cupo variable.

1. El creador crea una clase.
2. Indica el cupo: 2, 3 o 4 docentes.
3. Publica la clase y obtiene una URL privada.
4. Comparte la URL con uno o varios docentes.
5. Cada docente abre el enlace con su sesión.
6. Ve el resumen y acepta si hay cupo.
7. La aceptación ocupa un lugar de forma atómica.
8. Cuando se llena el cupo, el enlace deja de aceptar.
9. El creador puede revocar el enlace antes de que se llene.

Reglas del enlace:

- el token sigue siendo privado;
- el token no se guarda en claro;
- la vigencia y la revocación se mantienen;
- un token con cupo 1 se comporta como en la fase 1;
- un token con cupo mayor puede usarse varias veces, pero nunca más allá del cupo;
- dos personas que abren el mismo token al mismo tiempo no pueden ocupar el mismo lugar;
- si la clase se llena, las postulaciones restantes no crean proyectos.

## 5. Flujo por “Buscar par”

La fase 2 permite que otros docentes se postulen a una publicación. En la fase 4:

1. El creador publica una clase con cupo de 2 a 4.
2. La publicación permanece abierta mientras queden lugares.
3. Varios docentes pueden postularse.
4. El creador acepta una postulación y se crea el primer participante.
5. Puede aceptar más postulaciones hasta completar el cupo.
6. Al completar el cupo, la publicación se cierra automáticamente.
7. Las postulaciones pendientes quedan sin efecto y conservan su estado.
8. Si un participante sale antes del cierre, el creador puede reabrir la publicación o invitar por URL privada.

No se puede aceptar una postulación si:

- el solicitante ya está en la clase;
- el solicitante pertenece a una institución que ya alcanzó su cupo;
- la clase ya está completa;
- la publicación está cerrada o vencida;
- la cuenta no está activa o verificada.

## 6. Estados

No se cambia el estado principal de la clase. El cupo se deriva de sus participantes:

```text
DOCENTES = 1 + aceptados
CUPO = 2..4

DOCENTES < CUPO  → ABIERTA
DOCENTES = CUPO  → COMPLETA
```

La clase conserva sus estados de proyecto actuales. La interfaz muestra:

- `Falta 1 docente`;
- `Faltan 2 docentes`;
- `Clase completa`;
- `Invitación vencida`;
- `Publicación cerrada`.

No se crea un estado nuevo en la base para “completa”: se calcula para no duplicar información.

## 7. Modelo de datos

### Cambios mínimos

`ProyectoDocente` y `ProyectoParticipante` ya aceptan varias filas; el límite actual está en las reglas de creación, no en el esquema. La fase 4 debe cambiar esas reglas, no rehacer las tablas.

### `InvitacionClase`

Agregar:

```prisma
cupoMaximo      Int   @default(1)
aceptados       Int   @default(0)
```

- Las invitaciones anteriores conservan `cupoMaximo = 1`.
- La aceptación incrementa `aceptados` en una transacción.
- El token se invalida o deja de aceptar cuando `aceptados >= cupoMaximo`.
- No se guarda el token en claro.

### `ConvocatoriaClase`

Agregar:

```prisma
docentesMaximo  Int   @default(2)
```

- Las publicaciones existentes conservan dos.
- La publicación se cierra cuando el proyecto alcanza `docentesMaximo`.

### `PostulacionConvocatoria`

No se agrega una tabla nueva.

- La restricción única `(convocatoriaId, docenteSolicitanteId)` se mantiene.
- Varias postulaciones pueden pasar a `ACEPTADA` si pertenecen a la misma publicación y hay cupo.
- El estado de la postulación sigue siendo el registro de auditoría.

### Certificados y listas

- Cada institución tiene **una lista de alumnos** por clase, aunque tenga dos docentes participantes.
- Un docente independiente conserva su institución técnica temporal.
- Los certificados incluyen los sellos de las instituciones reales y, si hay docentes independientes, el sello de la CACE.
- El PDF debe soportar hasta tres sellos visibles sin romper el diseño; si hay más, se agrupan y se indica en el texto.

## 8. API

### Clases privadas

| Método | Ruta | Cambio |
|---|---|---|
| `POST` | `/docente-solitario/clases` | Acepta `docentesMaximo` entre 2 y 4 |
| `PATCH` | `/docente-solitario/clases/:id` | Permite cambiar el cupo solo antes de aceptar docentes |
| `POST` | `/docente-solitario/clases/:id/publicar` | Mantiene token y agrega cupo |
| `POST` | `/invitaciones-clase/:token/aceptar` | Valida cupo, institución y duplicados |
| `POST` | `/invitaciones-clase/:token/rechazar` | Sin cambios |
| `GET` | `/docente-solitario/clases/:id` | Devuelve `docentesMaximo`, aceptados y faltantes |

### Búsqueda de par

| Método | Ruta | Cambio |
|---|---|---|
| `GET` | `/convocatorias` | Devuelve cupo y lugares disponibles |
| `POST` | `/convocatorias` | Acepta `docentesMaximo` |
| `PATCH` | `/convocatorias/:id` | Permite editar cupo solo en borrador |
| `POST` | `/convocatorias/:id/postulaciones/:pid/aceptar` | Puede aceptar varias hasta llenar el cupo |
| `GET` | `/proyectos/:id` | Devuelve todos los docentes y participantes |

### Errores esperados

- `409` si se intenta ocupar el último lugar y ya se ocupó;
- `409` si el docente ya está en la clase;
- `409` si su institución ya alcanzó el cupo;
- `409` si la clase está completa;
- `410` si el enlace está vencido o revocado;
- `403` si el docente no está verificado.

## 9. Pantallas

### Docente

- Crear clase: selector de cupo **2, 3 o 4**.
- Panel de clase: lista de docentes, lugares disponibles y estado del enlace.
- Invitación: si hay cupo, permite compartir el enlace; si está completo, lo oculta.
- Buscar par: el detalle muestra “2 de 4 docentes” y los lugares disponibles.
- Mis publicaciones: permite aceptar más de una postulación mientras haya cupo.

### CACE

- Moderación de publicaciones con cupo.
- Historial de una clase con varios docentes.
- No hay aprobación previa.

## 10. Certificados y cierre

Al cerrar una clase con tres o cuatro docentes:

- se conservan las listas de cada institución;
- se emiten certificados por alumno incluido;
- se incluyen los sellos de las instituciones reales;
- los docentes independientes usan el sello CACE;
- el creador no puede cerrar con una lista obligatoria vacía si la clase tiene alumnos;
- las actas y reportes muestran a todos los docentes;
- si una institución no cargó lista, se avisa antes del cierre, no después.

## 11. Seguridad y privacidad

- No se muestran correos ni teléfonos.
- Las postulaciones y aceptaciones quedan auditadas.
- El cupo no se puede manipular desde el cliente.
- La aceptación es atómica.
- No se puede aceptar dos veces al mismo docente.
- No se puede aceptar a alguien de una institución sin cupo.
- El creador no puede aceptarse a sí mismo.
- Las cuentas inactivas o no verificadas no ocupan lugar.
- Los enlaces privados no aparecen en el tablero.

## 12. Compatibilidad con fases anteriores

- Clases de dos docentes: sin cambios.
- Invitaciones antiguas: un solo uso.
- Publicaciones antiguas: dos docentes.
- Certificados antiguos: mismos sellos.
- Datos existentes: no se reescriben.
- Endpoints actuales: siguen respondiendo con el mismo formato y campos adicionales.

## 13. Criterios de aceptación

1. Se puede crear una clase con cupo 2, 3 o 4.
2. Una clase con dos sigue funcionando igual que en la fase 1.
3. Un enlace privado con cupo 3 acepta hasta tres docentes en total.
4. Un cuarto docente recibe un error claro.
5. Dos aceptaciones simultáneas no sobrepasan el cupo.
6. No se puede aceptar al mismo docente dos veces.
7. No se puede superar el cupo de una institución.
8. La publicación de “Buscar par” acepta varias postulaciones hasta llenar el cupo.
9. Al llenar el cupo, la publicación se cierra.
10. Si alguien sale antes del cierre, se puede volver a invitar o reabrir.
11. Las sesiones son compartidas para todos los docentes.
12. Cada institución tiene una lista de alumnos.
13. Los certificados incluyen a las instituciones correctas.
14. El docente independiente conserva el sello CACE.
15. Las clases y certificados de la fase 1 no se rompen.
16. La fase 2 y la fase 3 siguen funcionando.

## 14. Migración

1. Agregar columnas con valores por defecto:
   - `InvitacionClase.cupoMaximo = 1`;
   - `InvitacionClase.aceptados = 0`;
   - `ConvocatoriaClase.docentesMaximo = 2`.
2. No tocar filas históricas.
3. Generar una migración única y reversible.
4. Regenerar Prisma una vez.
5. Probar una base copiada de producción antes de desplegar.
6. No ejecutar `prisma migrate dev` en producción.

## 15. Plan de implementación

| Semana | Trabajo |
|---|---|
| 1 | Reglas de cupo, migración y pruebas puras |
| 2 | Invitaciones con cupo y aceptación atómica |
| 3 | Convocatorias con varias aceptaciones |
| 4 | Pantallas de cupo, lugares y panel de clase |
| 5 | Certificados, listas, regresión y navegador |

La fase termina con los criterios de aceptación verificados, no con el calendario.

## 16. Riesgos

- **Sobrecupo por concurrencia**: se resuelve con actualizaciones condicionales o transacciones.
- **Certificados con muchos sellos**: se limita el diseño y se prueba un PDF con tres instituciones.
- **Datos antiguos**: no se reescriben; los valores por defecto preservan el comportamiento.
- **Confusión entre cupo y postulaciones**: la interfaz debe mostrar “docentes aceptados”, no “postulaciones”.
- **Listas duplicadas**: una lista por institución, no por docente.

## 17. Decisiones que deben quedar cerradas antes de empezar

- Máximo de docentes: **4**.
- Máximo por institución: **2**.
- El creador es responsable.
- La URL privada puede reutilizarse hasta el cupo.
- La publicación pública acepta varios docentes.
- La clase de dos docentes se conserva intacta.
- El sello CACE se mantiene para docentes independientes.
