# Guía de la fase 2 · Publicar clases y buscar par

**Estado:** implementada y verificada (11 de noviembre de 2026)  
**Depende de:** fase 1 del docente solitario terminada  
**Objetivo:** que un docente o una institución publique una clase y encuentre a otro docente interesado sin depender de la CACE para emparejarlos.

> **Trabajo paralelo:** esta fase puede avanzar al mismo tiempo que la fase 3
> ([tablón de anuncios](fase-3-tablon-anuncios.md)) siguiendo las reglas de
> propiedad y de integración de la sección 19.

## 1. Qué agrega esta fase

La fase 1 permite crear una clase y compartir una URL privada con alguien que ya conoces.

La fase 2 agrega:

- un tablero de clases publicadas;
- búsqueda y filtros para encontrar un par;
- postulaciones de docentes interesados;
- aceptación o rechazo del publicador;
- creación automática de la clase cuando se acepta una postulación.

Se mantiene la URL privada de la fase 1 como segunda vía.

### Fuera de alcance

- Tablón de anuncios de la CACE. Va en la fase 3.
- Más de dos docentes por clase.
- Cuentas de estudiantes.
- Eliminación del agente o de las instituciones.
- Pagos, videollamadas integradas o chat privado.

## 2. Decisión de acceso

Para reducir la burocracia:

- puede publicar cualquier `DOCENTE` activo y con correo verificado;
- no se exige aprobación previa de la institución ni de la CACE;
- la institución aparece en la publicación solo si el docente tiene una institución real;
- un docente solitario aparece con su nombre, país y materia;
- la CACE puede revisar, ocultar o cerrar publicaciones después;
- no se muestran correos ni teléfonos en el tablero.

Si una institución quiere controlar las publicaciones de sus docentes, se puede agregar después una aprobación interna, pero no será requisito de la fase 2.

## 3. Flujo del publicador

1. Entra a **Buscar par**.
2. Pulsa **Publicar clase**.
3. Completa el borrador:
   - título;
   - materia o tema;
   - nivel educativo;
   - objetivo;
   - país;
   - idioma;
   - modalidad;
   - fechas y sesiones;
   - alumnos aproximados;
   - requisitos o preferencias;
   - vigencia de la publicación.
4. Guarda el borrador.
5. Lo publica.
6. La clase aparece en el tablero durante su vigencia.
7. Recibe postulaciones.
8. Revisa el perfil del interesado y su mensaje.
9. Acepta una postulación o la rechaza.
10. Al aceptar, se crea la clase formal con los dos docentes.
11. La publicación queda cerrada y deja de recibir postulaciones.

El publicador puede:

- editar mientras esté en borrador;
- cerrar la publicación antes de que venza;
- cancelar el borrador;
- ver el historial de sus publicaciones;
- reabrir una publicación vencida como nueva, generando otro identificador.

No puede:

- aceptar más de una postulación por publicación;
- postularse a su propia publicación;
- publicar datos de contacto de terceros;
- cambiar la clase después de aceptada desde la publicación.

## 4. Flujo del docente interesado

1. Entra a **Buscar par**.
2. Filtra por país, materia, nivel, fecha o modalidad.
3. Abre una publicación.
4. Revisa la propuesta y el perfil público del publicador.
5. Pulsa **Me interesa**.
6. Escribe un mensaje breve.
7. Envía la postulación.
8. Espera la decisión.
9. Si es aceptado, entra a la clase; si es rechazado, puede seguir viendo otras publicaciones.

Un docente no puede:

- postularse dos veces a la misma publicación;
- postularse si ya pertenece a la clase;
- ver el correo del publicador;
- ver las postulaciones de otras personas.

## 5. Flujo de la CACE

La CACE no empareja ni aprueba previamente.

Puede:

- consultar publicaciones y postulaciones;
- ocultar una publicación por reporte o abuso;
- cerrar una publicación;
- suspender una cuenta;
- auditar quién publicó, quién se postuló y cuándo.

No puede:

- crear publicaciones por los docentes;
- aceptar postulaciones en su nombre;
- cambiar la clase sin dejar auditoría.

## 6. Estados de una publicación

```text
BORRADOR
  ↓ publicar
PUBLICADA
  ↓ recibe postulaciones
CON_POSTULACIONES
  ↓ aceptar una
EMPAREJADA
  ↓
CERRADA

PUBLICADA → VENCIDA
PUBLICADA → CANCELADA
```

Reglas:

- `BORRADOR`: solo la ve el publicador.
- `PUBLICADA`: aparece en el tablero.
- `CON_POSTULACIONES`: tiene al menos una postulación pendiente.
- `EMPAREJADA`: ya se creó la clase con dos docentes.
- `CERRADA`: el publicador la cerró sin aceptar.
- `VENCIDA`: pasó su fecha de vigencia.
- `CANCELADA`: el publicador la canceló.

Una publicación vencida no se borra: queda en el historial del publicador y de la CACE.

## 7. Estados de una postulación

```text
ENVIADA → ACEPTADA
ENVIADA → RECHAZADA
ENVIADA → RETIRADA
ENVIADA → VENCIDA
```

- `ENVIADA`: espera decisión.
- `ACEPTADA`: se creó la clase.
- `RECHAZADA`: el publicador no la eligió.
- `RETIRADA`: el interesado la retiró antes de la decisión.
- `VENCIDA`: la publicación venció antes de decidir.

Una postulación rechazada no se borra: queda para auditoría.

## 8. Reglas de negocio

- Solo docentes activos y verificados.
- Cada publicación tiene un máximo de **3 publicaciones activas por docente**.
- La vigencia por defecto es de **30 días**.
- Una publicación puede recibir varias postulaciones.
- Solo se acepta una.
- La clase se crea con exactamente dos docentes: publicador y aceptado.
- Si el publicador es institucional, su institución cuenta como participante.
- Si es solitario, se usa su institución técnica y el sello de la CACE.
- El aceptado puede ser solitario o institucional.
- El enlace privado de la fase 1 sigue existiendo para quien ya tiene par.
- No se permiten datos de contacto en el texto público; se usan los mensajes dentro de la plataforma.
- La publicación se cierra automáticamente al aceptar.
- Las postulaciones pendientes al cerrar quedan como `VENCIDA` o `RECHAZADA` según el motivo.
- La CACE puede ocultar una publicación sin borrar el historial.

## 9. Filtros del tablero

- texto libre: título, materia, tema;
- país;
- idioma;
- nivel educativo;
- modalidad;
- rango de fechas;
- docente o institución;
- solo publicaciones con cupo;
- orden por:
  - más recientes;
  - próximas a vencer;
  - fecha de inicio.

El tablero solo muestra publicaciones `PUBLICADA` o `CON_POSTULACIONES` y vigentes.

## 10. Datos que se muestran en una publicación

Público:

- título;
- materia o tema;
- nivel;
- objetivo;
- país e idioma;
- modalidad;
- fechas y sesiones;
- alumnos aproximados;
- requisitos;
- nombre del docente;
- país del docente;
- institución, si tiene una real;
- cantidad de postulaciones;
- fecha de publicación y vencimiento.

No público:

- correo;
- teléfono;
- documento;
- dirección;
- nombre de alumnos;
- datos de la institución técnica;
- postulaciones de otras personas.

## 11. Modelo de datos propuesto

### `ConvocatoriaClase`

```prisma
model ConvocatoriaClase {
  id                Int       @id @default(autoincrement())
  docenteCreadorId  Int
  institucionId     Int?
  titulo            String
  materia           String
  nivelEducativo    String
  objetivo          String
  pais              String
  idioma            String
  modalidad         String
  fechaInicio       DateTime
  fechaFin          DateTime
  sesionesJson      Json
  alumnosAproximados Int
  requisitos        String
  estado            String    @default("BORRADOR")
  publicadaEn       DateTime?
  expiraEn          DateTime?
  cerradaEn         DateTime?
  creadoEn          DateTime  @default(now())
  actualizadoEn     DateTime  @updatedAt
}
```

### `PostulacionConvocatoria`

```prisma
model PostulacionConvocatoria {
  id                 Int      @id @default(autoincrement())
  convocatoriaId     Int
  docenteSolicitanteId Int
  mensaje            String
  estado             String   @default("ENVIADA")
  creadoEn           DateTime @default(now())
  resueltaEn         DateTime?
  @@unique([convocatoriaId, docenteSolicitanteId])
}
```

La creación de la clase reutiliza el flujo de `InvitacionClase`, `SolicitudClaseEspejo` y `ProyectoClaseEspejo` de la fase 1. No se crea un proyecto distinto para las clases públicas.

## 12. API propuesta

### Publicaciones

| Método | Ruta | Acceso | Uso |
|---|---|---|---|
| `GET` | `/convocatorias` | Docente | Tablero con filtros |
| `POST` | `/convocatorias` | Docente | Crear borrador |
| `GET` | `/convocatorias/:id` | Docente | Detalle |
| `PATCH` | `/convocatorias/:id` | Creador | Editar borrador |
| `POST` | `/convocatorias/:id/publicar` | Creador | Publicar |
| `POST` | `/convocatorias/:id/cerrar` | Creador | Cerrar |
| `DELETE` | `/convocatorias/:id` | Creador | Cancelar borrador |
| `GET` | `/convocatorias/mias` | Docente | Historial propio |

### Postulaciones

| Método | Ruta | Acceso | Uso |
|---|---|---|---|
| `POST` | `/convocatorias/:id/postulaciones` | Docente | Enviar interés |
| `GET` | `/convocatorias/:id/postulaciones` | Creador | Ver interesados |
| `POST` | `/convocatorias/:id/postulaciones/:pid/aceptar` | Creador | Aceptar y crear clase |
| `POST` | `/convocatorias/:id/postulaciones/:pid/rechazar` | Creador | Rechazar |
| `DELETE` | `/convocatorias/:id/postulaciones/:pid` | Solicitante | Retirar postulación |

### Moderación CACE

| Método | Ruta | Acceso | Uso |
|---|---|---|---|
| `GET` | `/cace/convocatorias` | CACE | Revisar publicaciones |
| `POST` | `/cace/convocatorias/:id/ocultar` | CACE | Ocultar por abuso |
| `POST` | `/cace/convocatorias/:id/cerrar` | CACE | Cerrar con motivo |

## 13. Pantallas

### Docente

- `/buscar-par`: tablero y filtros.
- `/buscar-par/nueva`: crear publicación.
- `/buscar-par/:id`: detalle y botón **Me interesa**.
- `/buscar-par/mias`: publicaciones propias y postulaciones recibidas.

### CACE

- `/panel/cace/convocatorias`: revisión y moderación.

La ruta `/panel/docente-solitario` conserva **Nueva clase** para la URL privada y añade **Buscar par** para la publicación.

## 14. Notificaciones

- Al recibir una postulación: aviso al publicador.
- Al aceptar: aviso al aceptado y a su institución si aplica.
- Al rechazar: aviso al interesado.
- Al vencer: no se manda correo; se oculta del tablero.
- Las notificaciones no incluyen correos de terceros.

Se puede usar la cola de correo existente para los avisos importantes.

## 15. Seguridad y privacidad

- Solo usuarios autenticados ven el tablero.
- No se muestran datos personales de contacto.
- Límite de publicaciones activas por docente.
- Límite de postulaciones por minuto.
- No se puede postular a la propia publicación.
- No se puede aceptar una postulación de una cuenta inactiva o no verificada.
- La CACE puede ocultar y auditar.
- Los datos de alumnos no forman parte de la publicación.
- Las publicaciones cerradas o vencidas no se borran.

## 16. Criterios de aceptación

1. Un docente solitario puede crear y publicar una clase.
2. Un docente institucional puede hacer lo mismo.
3. El tablero solo muestra publicaciones vigentes.
4. Los filtros funcionan por país, materia, nivel y fecha.
5. Un docente puede postularse una sola vez.
6. El publicador ve las postulaciones recibidas.
7. El publicador acepta una y se crea la clase con dos docentes.
8. La publicación queda cerrada y no recibe más postulaciones.
9. El rechazo no crea clase.
10. Un docente no puede postularse a su propia publicación.
11. Una publicación vencida desaparece del tablero.
12. La CACE puede ocultar una publicación y queda auditoría.
13. Los certificados de la clase siguen las reglas de la fase 1.
14. La URL privada de la fase 1 sigue funcionando.
15. La ruta institucional existente no se rompe.

## 17. Plan de implementación

| Semana | Trabajo |
|---|---|
| 1 | Tablas, migración y API de publicaciones |
| 2 | API de postulaciones, aceptación y creación de clase |
| 3 | Tablero, detalle, formulario y mis publicaciones |
| 4 | CACE, notificaciones, filtros y pruebas |
| 5 | Seguridad, correo real, navegador y estabilización |

La fase se entrega cuando pasan los criterios de aceptación, no cuando termina el calendario.

## 18. Decisiones que quedan cerradas

- La fase 2 es **publicar y buscar par**, no el tablón de anuncios.
- No hay aprobación previa para publicar.
- La CACE modera después.
- Solo dos docentes por clase.
- La clase pública y la URL privada comparten el mismo flujo de clase y certificado.
- La institución es opcional para publicar.
- No se exponen correos ni teléfonos.
- La publicación se cierra al aceptar una postulación.

## 19. Trabajo en paralelo con la fase 3

La fase 3 es el tablón de anuncios de la CACE. Se puede desarrollar al mismo tiempo que la fase 2, pero **no se debe editar libremente el mismo archivo**.

### Propiedad de cada fase

| Zona | Fase 2 | Fase 3 |
|---|---|---|
| `backend/src/convocatorias/` | Dueña | No tocar |
| `backend/src/docente-solitario/` | Dueña | No tocar |
| `backend/src/solicitudes/` | Dueña | No tocar |
| `backend/src/proyectos/` | Dueña | No tocar |
| `backend/src/certificados/` | Dueña | No tocar |
| `backend/src/anuncios/` | No tocar | Dueña |
| `frontend/src/app/features/docente-solitario/` | Dueña | No tocar |
| `frontend/src/app/features/cace/anuncios/` | No tocar | Dueña |
| `frontend/src/app/shared/components/anuncio-banda/` | No tocar | Dueña |
| `frontend/src/app/shared/components/layout/` | Solo integración acordada | Solo integración acordada |
| `frontend/src/app/app.routes.ts` | Solo su ruta | Solo su ruta |
| `backend/src/app.module.ts` | Solo su módulo | Solo su módulo |
| `backend/prisma/schema.prisma` | Solo modelos de fase 2 | Solo modelos de fase 3 |
| `docs/INDICE.md` | Un integrador | Un integrador |

### Reglas de ramas

- Rama de fase 2: `feature/fase-2-convocatorias`.
- Rama de fase 3: `feature/fase-3-anuncios`.
- No trabajar las dos fases en la misma rama de trabajo.
- Antes de abrir el PR, cada rama se actualiza desde `master` y resuelve sus propios conflictos.
- El merge se hace en una rama de integración, no directamente en las dos ramas.

### Reglas de migraciones

- Fase 2 es dueña de `ConvocatoriaClase` y `PostulacionConvocatoria`.
- Fase 3 es dueña de los modelos de anuncios.
- Cada fase crea su propia migración con fecha distinta.
- **Una sola persona ejecuta `prisma migrate dev`**; las dos no pueden generar migraciones a la vez.
- El integrador une `schema.prisma`, regenera el cliente una vez y aplica las migraciones en orden.
- No se edita una migración ya creada por la otra fase.

### Archivos compartidos

Estos archivos solo se tocan en la integración:

- `app.module.ts`;
- `app.routes.ts`;
- `layout.component.ts` y `layout.component.html`;
- menú lateral;
- estilos globales;
- `docs/INDICE.md`;
- configuración de tests compartida.

La fase 2 registra su módulo y sus rutas. La fase 3 registra los suyos. Ninguna reordena ni borra lo de la otra.

### Puntos de integración

- **Menú del docente:** fase 2 añade «Buscar par»; fase 3 no lo toca.
- **Menú de la CACE:** fase 3 añade «Anuncios»; fase 2 no lo toca.
- **Inicio:** fase 3 añade la banda de anuncio; fase 2 no la toca.
- **Clases:** fase 2 modifica creación, postulaciones y clase; fase 3 no toca clases.
- **Permisos:** fase 2 usa las capacidades existentes de docente; fase 3 usa las de CACE para anuncios. Si una fase necesita una capacidad nueva, se acuerda antes y se agrega una sola vez.

### Pruebas

- Fase 2 usa su propia suite `convocatorias.e2e-spec.ts`.
- Fase 3 usa su propia suite `anuncios.e2e-spec.ts`.
- No editar los fixtures compartidos de `base-e2e.ts` sin coordinar.
- Mientras se desarrolla en paralelo, usar bases separadas:
  - `clasesconjuntasbd_f2_test`;
  - `clasesconjuntasbd_f3_test`.
- La regresión completa se corre una sola vez en la rama de integración, no en las dos a la vez.
- El build final de `backend/public` se hace una sola vez después del merge.

### Orden de integración

1. Integrar fase 2 primero, porque toca clases y permisos de docente.
2. Rebase de fase 3 sobre la integración.
3. Resolver `schema.prisma`, rutas, módulo y menú.
4. Generar Prisma una vez.
5. Correr la suite completa.
6. Hacer un solo build y reiniciar la aplicación.

### Regla de oro

Si una tarea de fase 2 necesita tocar un archivo de fase 3, o al revés:

- no se edita directamente;
- se anota el cambio de integración;
- lo resuelve quien integra;
- se revisa en el PR conjunto.

Así las dos fases avanzan sin bloquearse y sin producir conflictos silenciosos.

## 20. Estado de implementación y verificación

Implementada en:

- `backend/src/convocatorias/`;
- `frontend/src/app/features/convocatorias/`;
- rutas `/buscar-par`, `/buscar-par/nueva`, `/buscar-par/mias`,
  `/buscar-par/:id` y `/panel/cace/convocatorias`;
- migraciones `convocatorias_buscar_par` y `convocatorias_motivo_cierre`.

Verificado el **11 de noviembre de 2026**:

- suite `convocatorias.e2e-spec.ts`: **12 pruebas correctas**;
- regresión completa: **213 pruebas e2e**, 29 suites;
- backend: `tsc`, lint, `nest build`, **103 pruebas unitarias**;
- frontend: `tsc`, `ngc`, lint y build;
- API servida en `:3000` respondiendo para docente autenticado;
- rutas `/buscar-par` y `/buscar-par/mias` sirviendo la aplicación.

No verificado en esta pasada:

- revisión visual en navegador y móvil;
- notificaciones de correo reales;
- uso de la interfaz con datos de producción.
