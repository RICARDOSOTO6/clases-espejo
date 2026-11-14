# Fase 6 · Comunidad como red y solicitudes dirigidas

**Estado:** plan de implementación aprobado para ejecución  
**Depende de:** fases 1 a 5  
**Objetivo:** que un docente sin institución sea miembro de la red **Comunidad de Apoyo a Clases Espejo** y pueda recibir y enviar solicitudes dirigidas, con el mismo panel y las mismas herramientas que cualquier docente, sin un agente que administre la red.

## 1. Decisiones cerradas

Estas decisiones no se reabren durante la implementación:

1. **Todas las solicitudes son dirigidas.** No hay solicitudes abiertas ni reparto por “el primero que acepta”.
2. El destino es siempre:
   - una **institución real**, o
   - un **docente concreto**.
3. La Comunidad **no es un destino institucional**. No se envía una solicitud “a la Comunidad” como bloque.
4. Una solicitud a una institución real:
   - la recibe la institución;
   - su agente o secretaría la asigna a un docente;
   - el docente confirma;
   - se crea la clase.
5. Una solicitud directa a un docente:
   - la recibe el docente;
   - el docente decide;
   - su institución solo queda informada;
   - no hay aprobación ni bloqueo institucional.
6. La Comunidad es una **red de docentes independientes**:
   - no tiene agente;
   - no tiene bandera;
   - no aparece como institución destino;
   - no cuenta para el máximo de dos docentes por institución;
   - sus integrantes cuentan como independientes para las reglas de participación.
7. La afinidad entre materias es una **sugerencia**, nunca un filtro.
8. Las materias se crean y asignan por **autoservicio** del docente, con clave normalizada.
9. El mercado de propuestas de clase queda **fuera de esta fase**.
10. No se agrega correo saliente nuevo. Las notificaciones son internas.

### Consecuencia aceptada

En una solicitud directa a un docente institucional ya no hay dos verificaciones humanas. Hay:

- una validación automática;
- la decisión del docente destino.

La institución solo recibe un aviso visible. Esto es intencional para reducir burocracia.

## 2. Fuera de alcance

No se implementa en esta fase:

- publicación abierta de propuestas;
- postulaciones;
- selección entre varios candidatos;
- primer aceptante;
- subasta o prioridad por afinidad;
- emparejamiento automático;
- correo electrónico de notificación;
- aplicación móvil;
- eliminación del mercado de propuestas existente.

`Buscar par` puede seguir existiendo como canal separado, pero no se amplía ni se mezcla con las solicitudes dirigidas. Su futuro se decide después.

## 3. Invariantes del producto

| Invariante | Comprobación |
|---|---|
| Un docente sin institución usa el mismo `/panel` | No hay panel separado ni redirección a un modo solitario. |
| La Comunidad no tiene bandera | No se renderiza bandera ni país para la red. |
| La Comunidad no es destino institucional | No aparece en el selector de instituciones. |
| Toda solicitud tiene un destinatario concreto | `institucionDestinoId` o `docenteDestinoId`, nunca ambos. |
| La solicitud directa a docente no espera aprobación institucional | La institución solo recibe un aviso. |
| La solicitud a institución sí pasa por asignación | El docente asignado confirma antes de crear la clase. |
| La afinidad no excluye | Un docente sin materia coincidente puede ser elegido y aceptar. |
| La red no bloquea el cupo | Dos o más integrantes de la red pueden formar una clase. |
| No se muestran datos de contacto | El directorio no devuelve correo, teléfono ni documento. |
| No se crea una clase sin confirmación | La solicitud por sí sola no crea el proyecto. |

## 4. Modelo conceptual

```text
Docente
  ├── pertenece a una institución real
  └── o pertenece a la red Comunidad de Apoyo a Clases Espejo

Solicitud dirigida
  ├── destino INSTITUCION REAL
  │     └── agente/secretaría asigna → docente confirma → clase
  └── destino DOCENTE
        ├── docente de la red → decide → clase
        └── docente de institución real → decide → institución solo informada
```

La Comunidad no es un tercer tipo de destino. Es una forma de pertenencia del docente.

## 5. Cambios de modelo de datos

### 5.1 Institución

Agregar un tipo explícito:

```prisma
model Institucion {
  // ...
  /// INSTITUCION o COMUNIDAD
  tipo String @default("INSTITUCION")
  // ...
}
```

Reglas:

- `tipo = INSTITUCION`: comportamiento actual.
- `tipo = COMUNIDAD`: red de docentes independientes.
- `pais` sigue siendo obligatorio por compatibilidad, pero la Comunidad usa un valor interno que no se muestra.
- `codigoPais = ""` y la interfaz no muestran bandera.
- `esTemporal` se conserva para los registros históricos, pero no se usa para las nuevas altas.
- La Comunidad tiene `estadoCace = APROBADA`, `activa = true`.
- No tiene agente ni secretaría.

### 5.2 Docente e institución

No se crea una nueva tabla de pertenencia.

Se sigue usando `DocenteInstitucion`:

```text
DocenteInstitucion
  docenteId
  institucionId = Comunidad
  numeroEmpleado = identificador interno generado
  activo = true
```

Cada docente independiente tiene **un solo vínculo activo con la Comunidad**.

Los vínculos antiguos con instituciones temporales quedan inactivos y se conservan para el historial.

### 5.3 Materias

La Comunidad usa su propio catálogo de materias:

```text
Materia.institucionId = Comunidad
Materia.clave = claveDeMateria(nombre)
Materia.activa = true
```

Se reutiliza la normalización existente de `claveDeMateria()`:

- quita acentos;
- quita signos;
- colapsa espacios;
- pasa a mayúsculas.

La restricción existente `[institucionId, clave]` evita duplicados exactos.

### 5.4 Asignaciones

Se sigue usando `AsignacionDocente`:

```text
docenteInstitucionId = vínculo del docente con la Comunidad
materiaId = materia del catálogo de la Comunidad
periodoEscolar = periodo actual
```

Restricción existente:

```text
único [docenteInstitucionId, materiaId, periodoEscolar]
```

El docente solo puede crear asignaciones para sí mismo.

### 5.5 Solicitudes

Se mantiene `SolicitudColaboracion` como modelo de las solicitudes nuevas.

Campos relevantes:

```text
destinoTipo             INSTITUCION | DOCENTE
institucionDestinoId    requerido si destinoTipo = INSTITUCION
docenteDestinoId        requerido si destinoTipo = DOCENTE
asignadaAUsuarioId      docente asignado por una institución
estado
proyectoId
institucionNotificadaEn
```

Reglas:

- nunca se llenan los dos destinos;
- la Comunidad no puede aparecer en `institucionDestinoId`;
- para un docente de la red, `institucionNotificadaEn` queda nulo;
- para un docente de institución real, `institucionNotificadaEn` se llena al crear la solicitud;
- la institución no puede aprobar ni rechazar una solicitud directa a su docente.

No se agrega un modo “abierto”. No existe.

### 5.6 Notificación institucional

No se crea una tabla nueva si alcanza con una vista.

La institución necesita una consulta visible:

```text
GET /instituciones/:id/solicitudes-directas
```

Devuelve las solicitudes con:

- `destinoTipo = DOCENTE`;
- docente destino con vínculo activo en esa institución;
- estado y fechas;
- sin datos de contacto.

Es una bandeja **informativa**. No tiene botones de aprobar ni rechazar.

Si más adelante se necesita unread/leído, se agrega una tabla de notificaciones; no es requisito para esta fase.

## 6. API nueva y modificada

### 6.1 Directorio de docentes

```http
GET /docentes/directorio?texto=&institucionId=&materia=&pagina=1
```

Respuesta:

```json
{
  "items": [
    {
      "usuarioId": 12,
      "nombre": "Ana Solo Prueba",
      "tipoPertenencia": "COMUNIDAD",
      "institucion": {
        "id": 40,
        "nombre": "Comunidad de Apoyo a Clases Espejo",
        "tipo": "COMUNIDAD"
      },
      "materias": ["Matemáticas", "Física"],
      "afinidad": "ALTA"
    }
  ],
  "total": 1,
  "pagina": 1
}
```

Reglas:

- solo docentes activos;
- solo correos verificados;
- solo vínculos activos;
- excluye al solicitante;
- no devuelve correo, teléfono, DNI ni dirección;
- `afinidad` es informativa: `ALTA`, `MEDIA`, `BAJA` o `SIN_DATO`;
- la búsqueda es por nombre, materia o institución;
- paginación obligatoria;
- límite de resultados.

### 6.2 Crear solicitud dirigida

Se mantiene:

```http
POST /solicitudes-colaboracion
```

Casos:

#### Destino institución real

```json
{
  "destinoTipo": "INSTITUCION",
  "institucionDestinoId": 14,
  "titulo": "Clase de matemáticas",
  "materia": "Matemáticas",
  "nivelEducativo": "Licenciatura",
  "objetivo": "Comparar estrategias...",
  "fechaInicio": "2027-03-01",
  "fechaFin": "2027-03-15",
  "mensaje": "Mensaje de al menos veinte caracteres."
}
```

Validaciones:

- institución existe, activa, `tipo = INSTITUCION`, no archivada;
- no se acepta la Comunidad;
- la institución tiene al menos un docente activo;
- el solicitante no está bloqueado;
- cumple topes.

Estado inicial: `ENVIADA`.

#### Destino docente

```json
{
  "destinoTipo": "DOCENTE",
  "docenteDestinoUsuarioId": 27,
  "titulo": "Clase de matemáticas",
  "materia": "Matemáticas",
  "nivelEducativo": "Licenciatura",
  "objetivo": "Comparar estrategias...",
  "fechaInicio": "2027-03-01",
  "fechaFin": "2027-03-15",
  "mensaje": "Mensaje de al menos veinte caracteres."
}
```

Validaciones nuevas:

- el docente existe;
- el usuario está activo;
- el correo está verificado;
- el docente tiene un vínculo activo;
- no es el solicitante;
- no está bloqueado;
- no es un destino inválido;
- no se repite el mismo destino en 24 horas.

Estado inicial: `ENVIADA`.

Para un docente de institución real:

- se marca `institucionNotificadaEn`;
- no se crea una asignación institucional;
- no se requiere aprobación.

Para un docente de la Comunidad:

- `institucionNotificadaEn = null`;
- no hay aviso a un agente.

### 6.3 Resolver solicitudes

Se mantienen:

```http
POST /solicitudes-colaboracion/:id/aceptar
POST /solicitudes-colaboracion/:id/confirmar
POST /solicitudes-colaboracion/:id/rechazar
POST /solicitudes-colaboracion/:id/retirar
```

Reglas:

- `aceptar` solo para destino `DOCENTE`;
- `confirmar` solo para el docente asignado de una solicitud a institución;
- `rechazar` según el rol permitido;
- `retirar` solo el solicitante;
- la creación de la clase sigue siendo atómica;
- no se crea clase sin confirmación/aceptación.

### 6.4 Bandeja institucional informativa

```http
GET /instituciones/:id/solicitudes-directas
```

Reglas:

- solo agente, secretaría o miembro activo de esa institución;
- devuelve solicitudes directas a sus docentes;
- no permite aprobar, rechazar ni asignar;
- marca la fecha de notificación si existe;
- no muestra datos de contacto.

### 6.5 Materias del docente

```http
GET    /docente/materias
GET    /docente/materias/catalogo?texto=
POST   /docente/materias
POST   /docente/materias/:id/asignarme
DELETE /docente/materias/:id/asignarme
```

Reglas:

- solo docentes con vínculo activo en la Comunidad;
- el docente solo se asigna a sí mismo;
- la materia debe ser de la Comunidad;
- `clave` se calcula con `claveDeMateria()`;
- si ya existe una materia con la misma clave, se devuelve la existente;
- si el nombre es parecido a otra, se sugiere antes de crear;
- límite diario de materias nuevas;
- periodo escolar actual;
- no se duplican asignaciones.

La creación de materia desde el agente institucional sigue igual para instituciones reales.

## 7. Cambios de interfaz

### 7.1 Panel

- Un solo `/panel`.
- Sin bifurcación por `docenteIndependiente`.
- La Comunidad se muestra como pertenencia, no como país.
- Sin bandera.
- La etiqueta puede ser:
  - `Docente` para el rol;
  - `Comunidad de Apoyo a Clases Espejo` como contexto.
- No se muestran métricas institucionales a un miembro de la red:
  - solicitudes institucionales;
  - docentes de institución;
  - materias de institución;
  - “Mi institución”.
- Se mantienen:
  - Nueva solicitud;
  - Buscar par;
  - Mis clases;
  - Calendario;
  - Perfil;
  - Ayuda.

### 7.2 Formulario de solicitud

Reemplazar el campo numérico por:

```text
¿A quién?
  ○ Una institución
  ○ Un docente

[ Buscar docente... ]

Resultados:
  Ana Solo Prueba
  Comunidad de Apoyo a Clases Espejo
  Matemáticas · Afinidad alta

  Beto Solo Prueba
  Comunidad de Apoyo a Clases Espejo
  Ingeniería · Afinidad baja
```

- El docente se selecciona de la lista.
- La afinidad se muestra como etiqueta, no como bloqueo.
- No se puede escribir un identificador interno.
- Si no hay resultados, se explica que puede buscar por área o institución.

### 7.3 Bandeja del docente

- Recibidas.
- Enviadas.
- Asignadas a mí.
- Estados claros.
- Sin datos de contacto.
- La solicitud directa a un docente no muestra “aprobación institucional pendiente”.

### 7.4 Panel del agente

Agregar una pestaña:

```text
Solicitudes directas a mis docentes
```

- Solo lectura.
- Muestra quién solicita, a qué docente, materia, fechas y estado.
- No tiene botones de aprobar/rechazar.
- Enlaza al detalle de la solicitud.
- No muestra correos ni teléfonos.

### 7.5 Mis materias

Nueva pantalla para docentes de la Comunidad:

- buscador de materias;
- lista de materias asignadas;
- crear materia;
- asignarme;
- quitar mi asignación;
- sugerencias de afinidad;
- aviso de duplicados.

### 7.6 Planificación

No se cambia `/proyectos/:id`.

Solo se ajusta:

- la sección de instituciones para no contar la red como institución;
- el origen de los participantes;
- los textos de cupo;
- los certificados y reportes.

## 8. Flujos completos

### 8.1 Solicitud a institución real

```text
Docente A
  → /solicitudes
  → elige institución
  → completa datos
  → envía

Institución
  → ve la solicitud en su bandeja
  → asigna a Docente B
  → queda ASIGNADA

Docente B
  → ve "Asignadas a mí"
  → confirma
  → se crea la clase

Docente A y B
  → planifican en /proyectos/:id
```

### 8.2 Solicitud directa a docente institucional

```text
Docente A
  → busca a Docente B
  → envía solicitud dirigida

Institución de B
  → recibe un aviso informativo
  → no aprueba, no bloquea

Docente B
  → acepta
  → se crea la clase
```

### 8.3 Solicitud directa a docente de la Comunidad

```text
Docente A
  → busca en el directorio
  → elige a Docente B de la Comunidad
  → envía

Docente B
  → acepta
  → se crea la clase
```

No hay agente ni bandeja institucional de la Comunidad.

## 9. Fases de implementación

### Fase 6.0 · Preparación y línea base

**Objetivo:** no romper nada antes de tocar datos.

Tareas:

1. Congelar un respaldo de la base de demostración.
2. Ejecutar la suite actual completa y guardar el resultado.
3. Revisar `docs/producto/fase-5-implementacion.md`.
4. Identificar todas las instituciones `esTemporal = true`.
5. Identificar todos los docentes vinculados a ellas.
6. Identificar clases y proyectos que las referencian.
7. Definir la institución Comunidad con un ID fijo o por nombre único.
8. Crear una bandera de migración si el despliegue lo requiere.

Criterio de salida:

- respaldo disponible;
- suite base verde;
- inventario de instituciones temporales y referencias.

### Fase 6.1 · Modelo Comunidad como red

**Objetivo:** que la Comunidad exista como red sin comportarse como institución real.

Tareas:

1. Agregar `Institucion.tipo`.
2. Crear la Comunidad:
   - `tipo = COMUNIDAD`;
   - `pais` interno no visible;
   - `codigoPais = ""`;
   - `estadoCace = APROBADA`;
   - `activa = true`.
3. Migrar los docentes independientes:
   - crear o reactivar `DocenteInstitucion` con la Comunidad;
   - desactivar vínculos con instituciones temporales;
   - conservar los vínculos antiguos para historial.
4. Crear la materia inicial de cada docente, si existe, en el catálogo de la Comunidad.
5. Migrar asignaciones activas cuando sea seguro.
6. Actualizar todos los lugares que hoy usan `esTemporal` para distinguir:
   - institución real;
   - red.
7. Crear helpers:
   - `esComunidad(institucion)`;
   - `esInstitucionReal(institucion)`.
8. Impedir que la Comunidad aparezca en:
   - selector de instituciones;
   - bandeja institucional;
   - reportes de instituciones reales;
   - certificados como institución participante.

Criterio de salida:

- un docente independiente inicia sesión y sigue viendo sus clases;
- la Comunidad no aparece como destino institucional;
- no se borró ningún historial;
- las instituciones temporales siguen existiendo como archivo.

Pruebas:

- migración de un docente con clases;
- migración de un docente sin clases;
- docente con materias previas;
- no duplicar vínculos;
- no romper proyectos existentes.

### Fase 6.2 · Registro y panel único

**Objetivo:** que el alta cree miembros de la red, no instituciones temporales.

Tareas:

1. Cambiar el alta de docente independiente:
   - crear docente;
   - crear vínculo con la Comunidad;
   - no crear institución temporal.
2. Mantener el correo de confirmación.
3. Mantener la misma ruta de registro para no romper enlaces.
4. Eliminar la bifurcación de panel:
   - `/panel/docente-solitario` redirige a `/panel`;
   - no hay componentes diferentes por tipo.
5. Ajustar el layout:
   - sin bandera para la Comunidad;
   - contexto “Comunidad” sin métricas institucionales.
6. Ocultar del panel de la red:
   - “Mi institución”;
   - “Docentes” de institución;
   - “Materias” de institución;
   - métricas de aprobación institucional.
7. Mantener:
   - Nueva solicitud;
   - Mis clases;
   - Buscar par;
   - Calendario;
   - Perfil.
8. Migrar los enlaces antiguos.

Criterio de salida:

- un alta nueva no crea institución temporal;
- el docente nuevo entra directo a `/panel`;
- no ve bandera;
- no ve acciones de agente;
- sus clases se listan igual que las de cualquier docente.

Pruebas:

- alta nueva;
- confirmación de correo;
- login;
- panel;
- menú;
- perfil;
- enlaces antiguos.

### Fase 6.3 · Directorio y selección de destinatario

**Objetivo:** eliminar el número interno de usuario.

Tareas:

1. Crear `GET /docentes/directorio`.
2. Implementar búsqueda por:
   - nombre;
   - materia;
   - institución o Comunidad.
3. Devolver solo datos públicos:
   - nombre;
   - pertenencia;
   - materias;
   - afinidad.
4. Excluir:
   - al solicitante;
   - inactivos;
   - no verificados;
   - bloqueados;
   - vínculos inactivos.
5. Agregar paginación y límite.
6. Reemplazar el campo numérico del formulario por un buscador.
7. Mostrar la afinidad como sugerencia.
8. Permitir elegir un docente sin materia coincidente.
9. Validar el destino otra vez al crear la solicitud.
10. Manejar errores:
    - destino ya no disponible;
    - destino inactivo;
    - destino de la misma persona;
    - destino inválido.

Criterio de salida:

- se puede buscar por nombre;
- se puede elegir un docente;
- no se pide un ID;
- un docente sin afinidad puede ser elegido;
- no se filtran datos de contacto.

Pruebas:

- búsqueda por nombre;
- búsqueda por materia;
- búsqueda por institución;
- docente de la Comunidad;
- docente institucional;
- docente inactivo;
- auto-selección;
- solicitud a destino válido;
- solicitud a destino inválido.

### Fase 6.4 · Solicitudes dirigidas y aviso institucional

**Objetivo:** implementar el flujo definitivo.

Tareas:

1. Confirmar que no existe ningún modo de solicitud abierta.
2. Validar institución real:
   - activa;
   - no Comunidad;
   - no archivada.
3. Validar docente:
   - activo;
   - verificado;
   - vínculo activo;
   - no bloqueado.
4. Al crear una solicitud directa a un docente institucional:
   - marcar `institucionNotificadaEn`;
   - no crear aprobación;
   - no crear asignación institucional.
5. Al crear una solicitud directa a un docente de la Comunidad:
   - no notificar a ningún agente;
   - `institucionNotificadaEn = null`.
6. Crear la consulta de avisos institucionales:
   - `GET /instituciones/:id/solicitudes-directas`.
7. Crear la pestaña de solo lectura en el panel del agente.
8. Asegurar que la institución no pueda:
   - aprobar;
   - rechazar;
   - asignar;
   - bloquear.
9. Mantener la creación atómica de la clase.
10. Impedir que el docente destino sea el mismo solicitante.
11. Mantener 3 pendientes, 30 días y 24 horas.

Criterio de salida:

- una solicitud a institución sigue el flujo con asignación;
- una solicitud directa a un docente institucional crea aviso visible;
- la institución no puede bloquearla;
- una solicitud a un docente de la Comunidad no genera aviso a nadie;
- la clase se crea solo al aceptar/confirmar.

Pruebas:

- solicitud a institución;
- asignación;
- confirmación;
- rechazo;
- retirada;
- vencimiento;
- directa a docente institucional;
- aviso visible al agente;
- directa a docente de la Comunidad;
- no duplicado;
- tope de pendientes;
- nadie resuelve la solicitud de otro.

### Fase 6.5 · Materias de autoservicio

**Objetivo:** que el docente administre sus materias sin agente.

Tareas:

1. Crear controlador de materias del docente.
2. Crear consulta de catálogo de la Comunidad.
3. Implementar “asignarme”.
4. Implementar “quitar mi asignación”.
5. Implementar creación de materia:
   - validar nombre;
   - calcular clave;
   - buscar duplicado exacto;
   - devolver existente si coincide;
   - sugerir similares;
   - crear activa;
   - registrar autor.
6. Aplicar límite diario.
7. Usar periodo escolar actual.
8. Respetar la restricción única de asignación.
9. Mantener la creación automática de materia/asignación al aceptar una clase como respaldo.
10. Agregar pantalla **Mis materias**.

Criterio de salida:

- el docente ve sus materias;
- se asigna a una existente;
- crea una nueva;
- no duplica una materia existente;
- no puede asignar a otro;
- no depende del agente.

Pruebas:

- crear materia nueva;
- crear materia con acento distinto y misma clave;
- asignarme;
- quitar asignación;
- duplicado;
- límite diario;
- materia inactiva;
- materia de otra institución;
- docente de institución real no usa este flujo.

### Fase 6.6 · Cupo, reportes y certificados de la red

**Objetivo:** que la red no se comporte como una institución normal.

Tareas:

1. Ajustar la regla de participación:
   - integrantes de la Comunidad cuentan como independientes;
   - no se aplica máximo de dos por institución a la red.
2. Verificar que se permite una clase de 3 o 4 integrantes de la Comunidad.
3. Verificar que sigue existiendo al menos dos participantes.
4. Ajustar `ProyectoParticipante`:
   - la red no se cuenta como institución real;
   - no se muestra bandera;
   - no se muestra país.
5. Ajustar reportes:
   - no contar la red como institución;
   - no inflar “instituciones participantes”.
6. Ajustar certificados:
   - no usar la red como institución emisora;
   - usar el sello CACE cuando corresponda;
   - no mostrar bandera.
7. Ajustar textos de cupo.
8. Actualizar pruebas unitarias de `cupo.ts`.

Criterio de salida:

- dos integrantes de la red pueden formar clase;
- tres o cuatro integrantes de la red también;
- la red no aparece como institución en reportes;
- los certificados no muestran bandera de la red;
- las clases mixtas siguen funcionando.

Pruebas:

- 2 integrantes de la red;
- 3 integrantes;
- 4 integrantes;
- red + institución real;
- dos instituciones reales;
- clase completa;
- certificado;
- reporte;
- cupo inválido.

### Fase 6.7 · Retiro del flujo antiguo

**Objetivo:** dejar una sola experiencia.

Tareas:

1. Confirmar que ya no se crean instituciones temporales.
2. Retirar el uso de `docenteIndependiente` en frontend.
3. Retirar el panel separado.
4. Retirar la redirección heredada o dejarla solo por compatibilidad.
5. Retirar las acciones de “Nueva solicitud” institucional en el panel de la red.
6. Revisar la URL privada de clase:
   - conservarla para enlaces históricos;
   - no promocionarla en la red;
   - decidir su retiro en una fase posterior.
7. No eliminar `Buscar par`; queda como canal separado.
8. Revisar enlaces viejos.
9. Actualizar la documentación y el índice.
10. Actualizar capturas y guía de usuario.

Criterio de salida:

- no hay dos paneles;
- no hay dos flujos de solicitud para la red;
- no hay referencias visuales a una institución temporal;
- los enlaces antiguos no rompen.

### Fase 6.8 · Verificación y puesta en marcha

**Objetivo:** demostrar que el cambio es seguro.

Tareas:

1. Ejecutar migración en base de prueba.
2. Ejecutar suite backend.
3. Ejecutar suite frontend.
4. Ejecutar regresión de fases 1 a 5.
5. Probar con una cuenta nueva.
6. Probar con una cuenta antigua con clases.
7. Probar con una institución real.
8. Probar con la red.
9. Revisar móvil.
10. Revisar accesibilidad básica.
11. Revisar que no se filtren datos de contacto.
12. Respaldar y migrar la base de demostración.
13. Verificar el rollback.

Criterio de salida:

- todas las pruebas pasan;
- no se perdió historial;
- la cuenta antigua sigue funcionando;
- la cuenta nueva no crea institución temporal;
- la institución real sigue administrando sus solicitudes;
- la red no necesita agente.

## 10. Matriz de pruebas

| Área | Caso | Resultado esperado |
|---|---|---|
| Registro | Alta de docente sin institución | Miembro de la Comunidad, sin institución temporal |
| Registro | Correo sin confirmar | No puede entrar |
| Panel | Docente de la red | Mismo panel, sin bandera ni métricas institucionales |
| Directorio | Buscar por nombre | Devuelve docentes activos |
| Directorio | Buscar por materia | Devuelve sugerencias |
| Directorio | Docente inactivo | No aparece |
| Directorio | Datos de contacto | Nunca aparecen |
| Solicitud | A institución | Asignación + confirmación |
| Solicitud | A docente institucional | Aviso a institución, sin aprobación |
| Solicitud | A docente de la red | Sin aviso institucional |
| Solicitud | Destino inválido | Error claro |
| Solicitud | Auto-solicitud | Bloqueada |
| Solicitud | Duplicado 24 h | Bloqueado |
| Solicitud | 3 pendientes | Bloqueado el cuarto |
| Solicitud | 30 días | Vence |
| Materias | Crear nueva | Activa y asignada al docente |
| Materias | Duplicado por acento | Devuelve la existente |
| Materias | Asignar a otro | Prohibido |
| Cupo | 3 integrantes de la red | Permitido |
| Cupo | Máximo 4 | Permitido |
| Cupo | 5 | Rechazado |
| Planificación | Clase de red | Mismo `/proyectos/:id` |
| Planificación | Clase mixta | Funciona |
| Reportes | Red | No cuenta como institución |
| Certificados | Red | Sin bandera |
| Seguridad | Solicitud de otro | Prohibido |
| Privacidad | Respuesta del directorio | Sin correo/teléfono |
| Migración | Docente con clase antigua | Conserva acceso e historial |
| Regresión | Fases 1-5 | Sin cambios inesperados |

## 11. Migración detallada

### 11.1 Inventario previo

Antes de migrar, obtener:

- instituciones `esTemporal = true`;
- docentes con vínculo a ellas;
- materias de esas instituciones;
- asignaciones;
- invitaciones;
- solicitudes;
- proyectos;
- certificados.

Guardar el inventario en un archivo de evidencia.

### 11.2 Crear la Comunidad

- Una sola fila.
- Nombre estable.
- `tipo = COMUNIDAD`.
- `estadoCace = APROBADA`.
- Sin agente.
- Sin bandera visible.

### 11.3 Mover integrantes

Para cada docente independiente:

1. Crear o reactivar `DocenteInstitucion` con la Comunidad.
2. Asignar número de empleado interno.
3. Desactivar el vínculo temporal anterior.
4. Conservar el vínculo anterior para historial.

No borrar la institución temporal.

### 11.4 Materias

1. Agrupar materias por clave normalizada.
2. Elegir una materia canónica por clave.
3. Crear la materia canónica en la Comunidad.
4. Reasignar las asignaciones activas.
5. Mantener las materias antiguas para las clases históricas.
6. No borrar asignaciones antiguas.

### 11.5 Clases y proyectos

No se tocan los proyectos existentes.

Las clases históricas siguen mostrando sus instituciones originales. La red se usa para clases nuevas.

### 11.6 Solicitudes

- Las solicitudes existentes se conservan.
- Las nuevas usan el modelo dirigido.
- Las solicitudes directas a docentes de la red no generan aviso institucional.

### 11.7 Rollback

Antes de la migración:

- respaldo completo;
- script de reversión;
- lista de IDs creados.

Si falla:

- restaurar respaldo;
- desactivar la Comunidad;
- reactivar vínculos antiguos;
- no borrar datos nuevos.

## 12. Riesgos y mitigaciones

| Riesgo | Mitigación |
|---|---|
| Duplicar materias | Clave normalizada, restricción única y búsqueda previa. |
| Perder historial al borrar instituciones temporales | No borrar; archivar y conservar referencias. |
| La red bloquee el cupo | Tratarla como independiente y probar 3/4 integrantes. |
| El agente no vea el aviso | Bandeja explícita de solicitudes directas. |
| El directorio filtre datos personales | Proyección limitada y pruebas de privacidad. |
| Se envíe una solicitud a un docente inactivo | Validación doble: al buscar y al crear. |
| El docente no encuentre a nadie | Búsqueda por área, institución y nombre; no filtro de afinidad. |
| Dos caminos de solicitud | Ocultar el flujo institucional antiguo para la red. |
| Migración parcial | Inventario, respaldo y rollback. |
| La red aparezca como institución en certificados | Excluirla por tipo y probar el PDF. |

## 13. Criterios de aceptación de la fase

La fase se considera terminada cuando:

1. Un docente nuevo sin institución se registra y entra al panel único.
2. No se crea ninguna institución temporal nueva.
3. La Comunidad no tiene bandera ni aparece como destino institucional.
4. El docente puede buscar y elegir a otro docente sin conocer un ID.
5. Una solicitud a una institución sigue el flujo de asignación y confirmación.
6. Una solicitud directa a un docente institucional genera un aviso visible en la institución.
7. La institución no puede aprobar ni bloquear esa solicitud directa.
8. Una solicitud a un docente de la Comunidad no genera aviso a ningún agente.
9. La afinidad se muestra como sugerencia y no impide elegir.
10. El docente puede crear y asignarse materias.
11. No se duplican materias por acentos o mayúsculas.
12. Tres o cuatro integrantes de la Comunidad pueden formar una clase.
13. La red no cuenta como institución en reportes ni certificados.
14. Las clases históricas siguen abriendo.
15. Las fases 1 a 5 siguen funcionando.
16. No se muestran correos, teléfonos ni documentos.
17. La institución puede ver las solicitudes directas a sus docentes en modo lectura.
18. La documentación y las capturas están actualizadas.

## 14. Orden de commits sugerido

1. `Fase 6: modelo de comunidad como red`
2. `Fase 6: migración de docentes independientes`
3. `Fase 6: registro y panel único de la comunidad`
4. `Fase 6: directorio y validación de destinatarios`
5. `Fase 6: solicitudes dirigidas y aviso institucional`
6. `Fase 6: materias de autoservicio`
7. `Fase 6: cupo, reportes y certificados de la red`
8. `Fase 6: retiro del flujo antiguo`
9. `Fase 6: verificación y documentación`

Cada commit debe dejar el proyecto compilando y con sus pruebas correspondientes.

## 15. Estimación de trabajo

| Bloque | Días aproximados |
|---|---:|
| Modelo y migración | 2 |
| Registro y panel | 1 |
| Directorio y formulario | 2 |
| Solicitudes y aviso institucional | 2 |
| Materias de autoservicio | 2 |
| Cupo, reportes y certificados | 1 |
| Retiro y limpieza | 1 |
| Pruebas y cierre | 2 |
| **Total** | **13 días** |

La estimación es de trabajo técnico; no incluye revisión de producto ni correcciones por retroalimentación.

## 16. Primera tarea recomendada

Empezar por la **Fase 6.1**, pero antes cerrar dos verificaciones:

1. confirmar el inventario de instituciones temporales;
2. decidir el nombre y el identificador estable de la Comunidad.

Después de eso, el primer cambio debe ser solo de modelo y migración, sin tocar todavía las pantallas. Así se puede comprobar que el historial no se rompe antes de cambiar la experiencia.
