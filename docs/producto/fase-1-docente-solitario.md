# Fase 1 · Docente solitario, clase con dos docentes y certificados

**Estado:** especificación funcional y técnica — **implementada en código** (ver
[notas de implementación](#notas-de-implementación-2026-11-10) al final)  
**Depende de:** Fase 0 cerrada  
**Alcance:** primera versión funcional de la ruta de docente sin institución  
**Fuera de alcance:** anuncios, publicación pública de clases, más de dos docentes, cuentas de estudiantes y eliminación del agente

## 1. Objetivo

Permitir que un docente sin institución:

1. se registre sin intervención de la CACE;
2. confirme su correo;
3. complete un perfil mínimo;
4. cree un borrador de clase;
5. genere una URL privada de invitación;
6. se empareje con otro docente;
7. imparta una clase con varias sesiones;
8. cargue la lista de sus alumnos;
9. cierre la clase;
10. emita certificados para alumnos con el sello de la CACE.

La ruta institucional actual no se modifica.

## 2. Decisiones cerradas

- El docente solitario no tiene institución visible.
- No hay agente en esta ruta.
- No hay aprobación previa de la CACE para crear la cuenta.
- El emparejamiento es por URL privada, no por directorio público.
- La clase tiene exactamente dos docentes.
- La clase puede tener varias sesiones.
- No hay cuentas de estudiantes.
- Los certificados son para alumnos.
- Sin institución, el certificado usa el sello/logo de la CACE.
- La CACE no crea cuentas ni empareja docentes.
- La institución técnica temporal queda oculta.
- El flujo institucional existente sigue funcionando.

## 3. Actores y permisos

| Actor | Puede |
|---|---|
| Visitante | Ver el formulario de registro y abrir una URL de invitación |
| Docente solitario | Registrarse, crear clases, invitar, aceptar, cargar listas, cerrar y descargar certificados |
| Docente institucional | Recibir una invitación por URL y participar en una clase mixta |
| CACE | Auditar, consultar, suspender cuentas o clases y anular certificados |
| Agente | No interviene en la ruta solitaria |

Un docente solitario solo puede acceder a:

- su propio perfil;
- las clases que creó;
- las clases a las que fue invitado;
- las sesiones y listas de esas clases.

No puede acceder al catálogo de instituciones, al panel de agente, a reportes institucionales ni a otras clases.

## 4. Rutas de la aplicación

| Ruta | Uso |
|---|---|
| `/docente-solitario/registro` | Alta pública del docente sin institución |
| `/login` | Acceso normal |
| `/confirmar-correo` | Confirmación de correo existente |
| `/panel/docente-solitario` | Inicio del docente solitario |
| `/clases/nueva` | Crear borrador de clase |
| `/clases/:id` | Ver y gestionar la clase |
| `/unirse/:token` | Abrir una invitación privada |
| `/institucion` | Solo ruta institucional, no accesible para solitario |
| `/agente` | Solo ruta institucional, no accesible para solitario |

La URL `/unirse/:token` puede abrirse sin sesión, pero para aceptar hay que iniciar sesión o registrarse.

## 5. Registro del docente solitario

### Campos

- nombres;
- apellido paterno;
- apellido materno;
- correo;
- país;
- materia o área principal;
- grado académico;
- especialidad;
- presentación breve (opcional, máximo 500 caracteres);
- contraseña;
- aceptación del aviso de privacidad.

### Simplificación del documento

El modelo actual exige `dni` único en `Usuario`. Para no añadir fricción en esta primera versión:

- el formulario no pedirá documento;
- el servidor generará un identificador interno único con prefijo `SOLO-`;
- la CACE podrá solicitar identificación antes de emitir un certificado real;
- el identificador no se mostrará como documento oficial.

Esto debe quedar registrado en la ficha del usuario para no confundirlo con un documento verificado.

### Creación transaccional

Al registrarse, en una sola transacción:

1. se crea `Usuario` con `correoVerificado: false`;
2. se crea una `Institucion` temporal;
3. se crea `Docente`;
4. se crea `DocenteInstitucion`;
5. no se crea `AgenteInternacionalizacion`;
6. se envía el correo de confirmación.

Si falla cualquier paso, no queda ningún registro parcial.

### Institución temporal

Campos propuestos:

- `nombre`: `Docente independiente · <nombre del docente>`;
- `pais`;
- `codigoPais`;
- `ciudad`: vacío o la indicada;
- `correoInstitucional`: correo del docente;
- `direccion`: vacía;
- `logoUrl`: logo de la CACE;
- `activa: true`;
- `registroCompleto: true`;
- `estadoCace: APROBADA`;
- `esTemporal: true`.

La institución temporal:

- no aparece en `GET /instituciones`;
- no aparece en el directorio de registro;
- no aparece como destino de una clase normal;
- no se puede administrar desde el panel de agente;
- no puede ser elegida por terceros;
- sí aparece en el panel de la CACE con una etiqueta de temporal.

## 6. Perfil del docente

### Edición

El docente puede editar:

- nombres y apellidos;
- país;
- materia principal;
- grado académico;
- especialidad;
- presentación.

El correo se cambia con el flujo de confirmación existente.

### Datos que no puede editar

- rol;
- institución técnica;
- estado de la cuenta;
- certificados ya emitidos.

### Eliminación

No hay eliminación inmediata. La cuenta se puede desactivar. Si tiene clases o certificados, se conserva por historial.

## 7. Creación de clase

### Borrador

El docente crea un borrador con:

- título;
- materia o tema;
- objetivo;
- país;
- nivel educativo;
- fechas de inicio y fin;
- número de sesiones;
- fecha, hora y duración de cada sesión;
- zona horaria;
- enlace virtual;
- requisitos o preferencias;
- número aproximado de alumnos.

### Validaciones

- título obligatorio, entre 5 y 120 caracteres;
- objetivo obligatorio, entre 20 y 2.000 caracteres;
- materia obligatoria;
- al menos una sesión;
- máximo 12 sesiones en esta fase;
- cada sesión debe tener fecha y hora futuras;
- las sesiones deben estar en orden cronológico;
- la fecha de fin no puede ser anterior al inicio;
- el enlace virtual es opcional;
- no se puede publicar un borrador sin sesiones.

### Materia y asignación

Para reutilizar el modelo actual, al crear la primera clase se crea:

- una `Materia` en la institución temporal;
- una `AsignacionDocente` del docente con esa materia y un periodo escolar.

Si el docente crea otra clase con la misma materia, se reutiliza la materia y la asignación.

## 8. Invitación por URL

### Publicación

Al publicar un borrador:

- se genera un token aleatorio de al menos 32 bytes;
- se guarda solo el hash del token;
- se devuelve una URL con el token en claro;
- el token no se guarda en texto plano en la base;
- la invitación queda en estado `ACTIVA`.

Ejemplo:

```text
https://<host>/unirse/<token>
```

### Reglas

| Regla | Comportamiento |
|---|---|
| Un solo uso | Después de aceptar, la invitación queda `USADA` |
| Caducidad | 7 días desde la publicación |
| Revocación | El creador puede revocarla antes de que se use |
| Clase propia | El creador no puede aceptar su propia invitación |
| Docente inactivo | No puede aceptar |
| Token inválido | 404 |
| Token vencido | 410 |
| Token usado | 410 |
| Clase cancelada | 409 |
| Cupo completo | 409 |

### Flujo del invitado

1. Abre `/unirse/<token>`.
2. Si no tiene sesión, se le pide iniciar sesión o registrarse.
3. Si se registra, se conserva el token durante el registro y la confirmación.
4. Al volver, ve el resumen de la clase: título, docente creador, materia y sesiones.
5. Acepta o rechaza.
6. Si acepta, se crea la clase formal con los dos docentes.

### Seguridad

- No se incluyen correos ni datos personales en la URL.
- El token es de un solo uso.
- Se aplica límite de intentos por IP.
- No se puede enumerar invitaciones.
- La URL no aparece en buscadores: `noindex`.
- La URL no otorga acceso a la clase hasta aceptar.

## 9. Creación formal de la clase

Al aceptar la invitación, en una transacción:

1. se valida el token;
2. se valida que el invitado sea `DOCENTE` y esté activo;
3. se crea la asignación del invitado en su institución;
4. se crea una `SolicitudClaseEspejo` ya aprobada, sin pasar por agentes;
5. se crea el `ProyectoClaseEspejo`;
6. se crean los dos `ProyectoDocente`;
7. se crean las sesiones del borrador;
8. se marca la invitación como usada;
9. se avisa a ambos docentes.

La solicitud y el proyecto usan el flujo actual, pero la ruta solitaria no ejecuta las aprobaciones de agente.

## 10. Sesiones

La clase puede tener varias sesiones.

Cada sesión tiene:

- título;
- fecha y hora;
- duración;
- enlace virtual;
- estado.

Reglas:

- se crean desde el borrador;
- se pueden editar antes de que la clase entre en ejecución;
- después del inicio, se aplican las reglas actuales de evidencias y reportes;
- una sesión cancelada no genera certificado por sí sola;
- el certificado se emite al cerrar la clase, no por sesión.

## 11. Listas de alumnos

Cada docente sube su propia lista.

- La lista pertenece al proyecto y a su institución técnica.
- Solo hay una lista por docente e institución en el proyecto.
- Se reutilizan los formatos actuales: Excel, CSV o pegado.
- Se mantiene el consentimiento y la validación de datos existentes.
- No hay cuenta de alumno.
- El alumno no inicia sesión.
- El docente es responsable de la lista y del consentimiento.

### Validaciones

- no se puede subir una lista antes de que la clase esté formada;
- no se puede emitir certificado sin lista;
- no se puede duplicar un alumno dentro de la misma lista;
- los datos mínimos son los que ya exige el flujo actual;
- si la clase tiene dos docentes solos, cada uno tiene su propia lista.

## 12. Certificados

### Momento de emisión

- La clase debe estar `FINALIZADA`.
- Debe existir al menos una lista.
- La CACE debe tener una plantilla activa.
- El docente que emite debe pertenecer a la clase.

### Identidad institucional

- Docente con institución: se usa el nombre y logo de su institución.
- Docente sin institución: se usa el sello/logo de la CACE y la etiqueta «Docente independiente».
- No se inventa una institución.
- Si ambos docentes son solitarios, se usa un solo sello CACE como aval y se muestran los nombres de ambos docentes.

### Snapshot

El certificado guarda una copia de:

- nombre de la clase;
- docentes;
- instituciones o marca CACE;
- fecha de emisión;
- folio;
- plantilla usada.

Los cambios posteriores no alteran certificados ya emitidos.

### Reglas

- no se emite sin cierre;
- no se emite dos veces para el mismo alumno y clase;
- se puede reemitir con el flujo actual, anulando el anterior;
- la CACE puede anular;
- el logo de la CACE debe existir en el servidor como archivo local para el PDF.

## 13. API propuesta

### Registro y perfil

| Método | Ruta | Acceso | Uso |
|---|---|---|---|
| `POST` | `/auth/registro-docente-solitario` | Público | Crear cuenta y datos mínimos |
| `GET` | `/auth/confirmar-correo` | Público | Confirmar cuenta |
| `GET` | `/docente-solitario/perfil` | Docente solitario | Ver perfil |
| `PATCH` | `/docente-solitario/perfil` | Docente solitario | Editar perfil |

### Clases

| Método | Ruta | Acceso | Uso |
|---|---|---|---|
| `GET` | `/docente-solitario/clases` | Docente solitario | Listar sus clases |
| `POST` | `/docente-solitario/clases` | Docente solitario | Crear borrador |
| `GET` | `/docente-solitario/clases/:id` | Docente participante | Ver clase |
| `PATCH` | `/docente-solitario/clases/:id` | Creador | Editar borrador |
| `POST` | `/docente-solitario/clases/:id/publicar` | Creador | Generar URL |
| `POST` | `/docente-solitario/clases/:id/revocar` | Creador | Invalidar URL |
| `DELETE` | `/docente-solitario/clases/:id` | Creador | Cancelar borrador |

### Invitaciones

| Método | Ruta | Acceso | Uso |
|---|---|---|---|
| `GET` | `/invitaciones-clase/:token` | Público autenticado | Ver resumen |
| `POST` | `/invitaciones-clase/:token/aceptar` | Docente | Unirse |
| `POST` | `/invitaciones-clase/:token/rechazar` | Docente | Rechazar |

### Clase en ejecución

Se reutilizan los endpoints actuales de:

- proyecto;
- sesiones;
- planificación;
- listas de alumnos;
- certificados.

## 14. Modelo de datos propuesto

### Cambio en `Institucion`

```prisma
esTemporal Boolean @default(false)
```

Uso:

- ocultar la institución técnica en catálogos;
- identificarla en el panel de la CACE;
- evitar que se use como destino normal.

### Nueva tabla `InvitacionClase`

```prisma
model InvitacionClase {
  id               Int       @id @default(autoincrement())
  tokenHash        String    @unique
  creadorUsuarioId Int
  docenteCreadorId Int
  estado           String
  expiraEn         DateTime
  usadaEn          DateTime?
  titulo           String
  materia          String
  objetivo         String
  pais             String
  nivelEducativo   String
  fechaInicio      DateTime
  fechaFin         DateTime
  sesionesJson     Json
  solicitudId      Int?
  proyectoId       Int?
  creadoEn         DateTime  @default(now())
  actualizadoEn    DateTime  @updatedAt
}
```

Estados:

- `ACTIVA`;
- `USADA`;
- `REVOCADA`;
- `VENCIDA`;
- `CANCELADA`.

### Tablas que no se vuelven opcionales

En esta fase se mantiene:

- `DocenteInstitucion.institucionId` obligatorio;
- `ListaAlumnos.institucionId` obligatorio;
- `SolicitudClaseEspejo.institucionDestinoId` obligatorio.

La institución técnica cubre esos requisitos y evita un rediseño completo.

## 15. Correos

### Confirmación de cuenta

- asunto claro;
- enlace de confirmación;
- aviso de que la cuenta es de docente independiente.

### Invitación aceptada

- al creador: «<docente> aceptó tu clase»;
- al invitado: «Ya formas parte de la clase».

### Recordatorios

No se añaden recordatorios nuevos en esta fase. Se reutilizan los del calendario si ya existen.

## 16. Auditoría

Registrar:

- creación de cuenta;
- creación y publicación de clase;
- generación, uso y revocación de URL;
- aceptación de invitación;
- creación de la clase;
- cierre;
- emisión y anulación de certificados.

La CACE puede consultar:

- cuentas temporales;
- clases;
- invitaciones;
- estado de certificados.

## 17. Casos de error

| Caso | Respuesta |
|---|---|
| Correo ya registrado | 409 |
| Contraseña débil | 400 |
| Correo sin confirmar | 403 al operar |
| Enlace inválido | 404 |
| Enlace vencido | 410 |
| Enlace usado | 410 |
| Enlace revocado | 410 |
| Clase no encontrada | 404 |
| Clase ajena | 403 |
| Clase ya completa | 409 |
| Docente ya participa | 409 |
| Intento de aceptar su propia clase | 400 |
| Lista antes de formar la clase | 409 |
| Certificado sin clase cerrada | 409 |
| Certificado sin lista | 409 |
| Exceso de intentos de invitación | 429 |

## 18. Criterios de aceptación

### Registro

- Un docente sin institución se registra sin que la CACE cree la cuenta.
- Recibe correo de confirmación.
- Al confirmar, inicia sesión con rol `DOCENTE`.
- No se crea un agente.
- No aparece ninguna pantalla de institución.

### Clase

- Puede crear un borrador.
- Puede agregar varias sesiones.
- Puede publicar y obtener una URL.
- La URL abre el resumen de la clase.
- Otro docente puede registrarse desde la URL.
- Al aceptar, la clase queda con dos docentes.
- La URL no se puede usar dos veces.
- La URL vencida falla.

### Sesiones

- La clase conserva todas las sesiones.
- Los dos docentes las ven.
- Se puede editar antes del inicio.

### Listas y certificados

- Cada docente sube su lista.
- No se puede emitir certificado antes del cierre.
- Al cerrar, se emiten certificados para alumnos.
- El certificado de un docente solitario usa la CACE y no una institución inventada.
- El certificado es descargable y conserva su folio y validez interna; en esta fase no imprime una URL de verificación en línea.

### Regresión

- La ruta institucional sigue funcionando.
- Un agente no ve la ruta solitaria.
- Un docente solitario no ve rutas de agente.
- La institución temporal no aparece en el directorio.
- Las pruebas e2e y unitarias existentes siguen pasando.

## 19. Fuera de alcance

- Tablón de anuncios.
- Publicación pública de clases.
- Búsqueda de pares.
- Más de dos docentes.
- Cuentas de estudiantes.
- Eliminación del agente.
- Conversión definitiva a institución opcional.
- Cuenta de mantenimiento.
- Verificación de identidad avanzada.
- Videollamada integrada.

## 20. Plan de implementación

| Semana | Entregable |
|---|---|
| 1 | Migración, institución temporal y modelo de invitación |
| 2 | Registro, confirmación, perfil y panel |
| 3 | Borrador de clase, sesiones y publicación de URL |
| 4 | Unión del segundo docente y creación formal de la clase |
| 5 | Listas, cierre y certificados CACE |
| 6 | Seguridad, pruebas con dos cuentas, despliegue y estabilización |

Cada semana debe terminar con algo probado. No se avanza si la anterior no está estable.

## 21. Validaciones antes del primer uso real

Antes de entregar a los docentes:

- probar con dos cuentas reales, una de ellas la persona poco tecnológica;
- revisar el correo de confirmación en un buzón real;
- revisar el certificado con el logo CACE;
- revisar que la institución temporal no aparezca en catálogos;
- revisar que la URL no se pueda reutilizar;
- revisar que no se pueda acceder a clases ajenas;
- probar el flujo en móvil y escritorio;
- tener respaldo de base y plan de reversión.

## Notas de implementación (2026-11-10)

Lo que sigue no cambia la especificación: dice **cómo** quedó implementada y
dónde se apartó de lo propuesto, con el motivo. Se escribió al terminar la
verificación descrita al final.

### Qué se construyó

- **Backend**: dos módulos nuevos, `docente-solitario` (registro público, perfil
  y clases propias) e `invitaciones-clase` (resumen, aceptar y rechazar). La
  creación formal de la clase reutiliza el flujo actual: solicitud ya aprobada,
  proyecto, dos `ProyectoDocente`, dos `ProyectoParticipante` y las sesiones.
- **Frontend**: cinco pantallas — registro (`/docente-solitario/registro`),
  invitación (`/unirse/:token`), panel (`/panel/docente-solitario`), borrador y
  detalle de clase (`/clases/nueva` y `/clases/:id`). El acceso enlaza al
  registro de docente independiente y el panel tiene su propio menú
  (`DOCENTE_SOLITARIO` en el esqueleto).
- **Base**: migraciones `20261110200621_docente_solitario_invitacion_clase` y
  `20261110203103_nivel_educativo_e_indice_docente`.

### Decisiones de implementación

- **Una sola tabla para el borrador y la invitación** (`INVITACION_CLASE`), como
  proponía la especificación. Para que el borrador exista antes de publicarse,
  `token_hash` es **anulable** y el estado incluye `BORRADOR` (además de
  `ACTIVA`, `USADA`, `REVOCADA`, `VENCIDA` y `CANCELADA`). El estado `VENCIDA`
  se calcula al leer y no se escribe en cada visita, para no ensuciar la
  auditoría.
- **`Usuario.dni`**: el docente sin institución recibe un identificador interno
  `SOLO-<hex>` con `tipoDocumento = IDENTIFICADOR_INTERNO`. El perfil lo
  devuelve con un aviso explícito de que no es un documento.
- **Datos nuevos en el modelo**: `Institucion.esTemporal`,
  `Docente.materiaPrincipal`, `Docente.presentacion` y
  `Sesion.duracionMinutos` (por defecto 60, que es lo que el calendario `.ics`
  asumía antes). El `.ics` usa ahora la duración real de cada sesión.
- **Publicar de nuevo**: después de revocar (o cuando el enlace venció) el
  creador puede publicar otra vez; se genera un token nuevo y el anterior deja
  de valer. El token en claro no se puede volver a consultar nunca.
- **Rechazar no quema el enlace**: se responde con un acuse y la invitación
  sigue activa, para que el creador pueda compartirla con otra persona.
- **Límite de intentos propio para las invitaciones** (30 por minuto y por IP,
  frente a los 10 del acceso): un enlace se abre varias veces y en una
  institución muchas personas comparten dirección.
- **Certificado**: las instituciones técnicas no se imprimen; en su lugar va
  **un solo sello de la CACE** con la etiqueta «Docente independiente» (si los
  dos docentes son independientes, hay un único aval, no dos). El logo que se
  usa es el **vigente de la CACE** (`/cace-logo/…`, que el PDF ya sabe
  incrustar) y, si la presidencia no ha subido ninguno, el que tenga guardado la
  institución técnica. El nombre de la institución técnica (que lleva el nombre
  de la persona) no se imprime en ningún certificado, correo ni calendario.
- **Correo**: la confirmación de cuenta avisa de que es un docente independiente;
  al aceptar una invitación se avisa a los dos docentes. Los envíos siguen
  siendo directos (no pasan por la cola `ENVIO_CORREO`, que es para certificados
  y calendario).

### Dónde no se cumplió la letra de la especificación

- **«Se muestran los nombres de ambos docentes» en el certificado (§12)**: no se
  hace. El diseño del certificado vive **fuera** de la aplicación y la app solo
  estampa cuatro datos (nombre del alumno, folio, franja de participantes y QR).
  La franja imprime logos y el nombre de la institución, no de los docentes. Se
  cumple el criterio verificable —**el sello es la CACE y no una institución
  inventada**—, pero poner los dos nombres exigiría un campo nuevo en la
  plantilla y un diseño nuevo; queda como deuda para cuando se rehaga el diseño.
- **«Tablón de anuncios», «búsqueda de pares», «más de dos docentes»**: fuera de
  alcance, como pedía la especificación.

### Lo que quedó sin verificar

- **El correo de verdad**: no hay SMTP en el entorno de pruebas (el servidor de
  verificación apunta a un puerto muerto), así que se comprobó lo que sí se
  puede: que la cuenta nace con `correoVerificado = false`, que el login
  responde 403 hasta confirmar y que el enlace de confirmación (con su token)
  pone la cuenta en `true`. Revisar un buzón real sigue pendiente.
- **El certificado de alumno de una clase solitaria**: la suite e2e crea una
  lista directamente y emite un certificado con el sello CACE; no se probó el
  importador de Excel/CSV ni la descarga desde el navegador.
- **Pantallas en móvil**: se midió en escritorio (1366×900, sin desbordes
  horizontales). Falta la pasada en móvil.
- **La etiqueta visual de la CACE**: se implementó y el frontend compila, pero
  no se revisó visualmente en el navegador.
- **`/agente` y `/institucion`**: no existen como rutas propias en esta versión
  (el panel institucional se sirve en `/panel`); un docente sin institución no
  las alcanza porque no tiene rol de agente, y su ruta no las enlaza.

### Verificación hecha

- `backend`: `tsc --noEmit`, `nest build`, `npm run lint:ci` y 76 pruebas
  unitarias en verde (18 suites).
- `frontend`: `tsc`, `ngc` (plantillas), `eslint --max-warnings=0` y `ng build`.
- **e2e completas** contra `clasesconjuntasbd_test`: **27 suites y 191 pruebas**
  en verde, incluida la suite permanente `docente-solitario.e2e-spec.ts` y toda
  la ruta institucional de regresión.
- **Sello CACE**: PDF de prueba generado con `assets/cace/logo-cace.png` como
  respaldo; el documento contiene una imagen y el texto «Docente independiente».
- **Comprobación manual previa**: la documentación anterior registró 79
  comprobaciones en el puerto 3001. No se repitieron allí por la restricción del
  entorno; la verificación actual se hizo con la suite e2e en proceso y la base
  `_test`.
- **Navegador**: se documentó una revisión previa en Chrome, pero esta
  finalización no repitió la pasada visual.

## Verificación de cierre (12 de noviembre de 2026)

Pasada hecha en una base **desechable** (`clasesconjuntas_f1_test`, servidor en
`:3003`), no en la de demostración, porque el recorrido crea una clase con lista,
cierre y certificado. Guiones:
[`verificar-cierre-fase1.mjs`](../../backend/scripts/verificar-cierre-fase1.mjs)
(**24 comprobaciones, 0 fallos**) y
[`verificar-cierre-fase1-navegador.mjs`](../../backend/scripts/verificar-cierre-fase1-navegador.mjs)
(**7 comprobaciones, 0 fallos**). Capturas en
[`capturas-fase-1/`](capturas-fase-1/).

Lo que quedó comprobado:

- **alta pública** de dos docentes sin institución (201) y primer acceso;
- **clase creada y publicada** con su enlace privado;
- **otra cuenta acepta el enlace** y la clase queda con dos docentes (proyecto
  creado); el enlace ya usado responde **410**;
- **lista desde Excel**: la plantilla vacía se rechaza con un mensaje claro y la
  plantilla rellenada con tres alumnos se previsualiza y se guarda (origen
  `EXCEL`, consentimiento declarado);
- **cierre**: reporte de la sesión declarado y **confirmado por los dos
  docentes**, evaluación final registrada, `POST /proyectos/:id/cerrar` → 201 y
  estado **FINALIZADO**;
- **certificado**: tres emitidos con su folio, PDF de 71 KB con firma `%PDF`, y
  `GET /verificar/<folio>` sin sesión → **200 · VALIDO**;
- **navegador**: panel del docente independiente, formulario de clase y ficha de
  la clase a 1366×900 y 390×844, sin desbordamiento y con la consola limpia.

Lo que **no** está comprobado o queda pendiente (está en el
[acta de cierre](acta-de-cierre-fases-1-3.md)):

- las contraseñas de las cuentas de demostración de docente sin institución y de
  secretaría de institución no están documentadas — limitación L-2 (transversal);
- la firma de la fase, que la pone la persona responsable.

La **recepción** del correo de confirmación, que antes figuraba aquí como
pendiente, **la confirmó la persona responsable el 12-11-2026**: el mensaje llegó a
su buzón. Con eso la limitación L-3 del acta queda cerrada.