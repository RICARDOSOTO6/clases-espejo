# Guía de la fase 3 · Tablón de anuncios de la CACE

**Estado:** implementada y verificada (11 de noviembre de 2026); **revisada para el
cierre el 12 de noviembre de 2026** (ver el
[acta de cierre](acta-de-cierre-fases-1-3.md#2-fase-3--anuncios) y el apartado 8 de
[`fase-3-anuncios-implementacion.md`](fase-3-anuncios-implementacion.md)).  
**Depende de:** ninguna fase funcional; puede desarrollarse en paralelo con la fase 2  
**Objetivo:** que la presidencia y las secretarías de la CACE publiquen anuncios vigentes para toda la comunidad, con una banda en el inicio de cada panel y un tablero de consulta.

## 1. Qué agrega esta fase

- Un módulo de anuncios administrado por la CACE.
- Anuncios con imagen, título, texto, enlace, vigencia y prioridad.
- Una banda de inicio con todos los anuncios vigentes, rotación automática y detalle expandible.
- Una página de todos los anuncios vigentes.
- Un historial de anuncios vencidos para la CACE.

### Fuera de alcance

- Publicar clases o buscar pares. Eso es la fase 2.
- Modificar clases, sesiones o certificados.
- Más de dos docentes por clase.
- Cuentas de estudiantes.
- Comentarios, reacciones o notificaciones push.
- Anuncios creados por docentes o instituciones.
- Analítica avanzada de lectura.

## 2. Actores y permisos

| Actor | Puede |
|---|---|
| Presidencia de la CACE | Crear, editar, publicar, pausar y archivar anuncios |
| Secretaría de la CACE | Las mismas acciones si tiene la capacidad de anuncios |
| Docente | Ver anuncios vigentes |
| Agente | Ver anuncios vigentes |
| Secretaría de institución | Ver anuncios vigentes |

La capacidad nueva propuesta es `publicarAnuncios`, asignada a presidencia y secretaría de la CACE. Las cuentas de institución no la reciben.

No se usan las capacidades de aprobación de instituciones ni de personalización para publicar anuncios.

## 3. Flujo de la CACE

1. Entra a **CACE → Anuncios**.
2. Pulsa **Nuevo anuncio**.
3. Completa:
   - título;
   - resumen corto;
   - texto del anuncio;
   - imagen 16:9;
   - texto alternativo de la imagen;
   - enlace de destino;
   - fecha y hora de inicio;
   - fecha y hora de fin;
   - prioridad: alta, media o baja.
4. Guarda como borrador.
5. Previsualiza cómo se verá en la banda y en el tablero.
6. Publica.
7. Puede pausarlo, editarlo o archivarlo.

No se borra un anuncio publicado: se archiva. Los vencidos quedan en el historial.

## 4. Reglas de visibilidad

- Solo usuarios autenticados ven los anuncios.
- Un anuncio aparece desde su fecha de inicio hasta su fecha de fin.
- El estado `VENCIDO` se calcula al leer; no es necesario un proceso que actualice filas cada minuto.
- La banda de inicio aparece en el inicio de cada panel autenticado, no en sus secciones internas, si hay al menos un anuncio vigente.
- Si no hay anuncios vigentes, la banda no deja hueco.
- En el tablero se muestran todos los anuncios vigentes.
- El anuncio vigente con mayor prioridad ocupa el lugar principal.
- Si hay empate de prioridad, se muestra primero el que vence antes.
- Los anuncios vencidos solo los ve la CACE en su historial.

## 5. Prioridad

Orden de prioridad:

1. `ALTA`
2. `MEDIA`
3. `BAJA`

La banda de inicio muestra todos los anuncios vigentes, ordenados por prioridad,
y rota automáticamente cada 6 segundos. La prioridad decide el orden inicial; no
impide que los anuncios de prioridad media o baja lleguen a verse.

La prioridad no cambia la fecha de vigencia ni permite saltarse el inicio o el fin.

## 6. Estados del anuncio

```text
BORRADOR
  ↓ publicar
PUBLICADO
  ↓ fin de vigencia
VENCIDO

PUBLICADO → PAUSADO
PAUSADO → PUBLICADO
PUBLICADO → ARCHIVADO
```

- `BORRADOR`: solo lo ve la CACE.
- `PUBLICADO`: visible si está dentro de la vigencia.
- `PAUSADO`: no se muestra aunque esté dentro de las fechas.
- `VENCIDO`: pasó la fecha de fin.
- `ARCHIVADO`: retirado por la CACE y conservado en el historial.

## 7. Campos del anuncio

| Campo | Obligatorio | Regla |
|---|---|---|
| Título | Sí | 5–120 caracteres |
| Resumen | Sí | 20–240 caracteres |
| Texto | No | Máximo 5.000 caracteres, sin HTML |
| Imagen | Sí | PNG, JPG o WEBP; máximo 2 MB; proporción recomendada 16:9 |
| Texto alternativo | Sí | 5–180 caracteres |
| Enlace | No | Solo `http://` o `https://` |
| Inicio | Sí | Fecha y hora |
| Fin | Sí | Posterior al inicio |
| Prioridad | Sí | `ALTA`, `MEDIA` o `BAJA` |
| Estado | Sí | Controlado por la API |

La imagen se guarda en una carpeta propia, por ejemplo `uploads/anuncios`. Al reemplazarla se borra la anterior si no está en uso.

## 8. Banda de inicio

La banda:

- es un componente compartido con su propio contenedor;
- se muestra solo en el inicio de cada panel, no en las secciones internas;
- aparece cuando hay al menos un anuncio vigente;
- rota automáticamente cada 6 segundos entre todos los anuncios;
- permite pausar la rotación al pasar el ratón o al navegar con el teclado;
- permite avanzar y retroceder a mano, y saltar con puntos;
- permite expandir el anuncio para ver su detalle, fechas, prioridad y enlace;
- en el panel de la CACE se coloca debajo de la cabecera, no encima;
- no muestra datos personales;
- no deja hueco cuando no hay anuncios.

No se permite cerrar la banda de forma permanente en esta fase: si el anuncio está vigente, se muestra. Se puede añadir un cierre temporal después, si se decide.

## 9. Página de anuncios

Ruta propuesta: `/anuncios`.

Muestra:

- anuncio destacado;
- lista de anuncios vigentes;
- filtro simple por prioridad;
- fecha de vigencia;
- enlace al destino;
- estados vacíos claros.

La página no muestra anuncios vencidos ni borradores.

## 10. Panel de la CACE

Ruta propuesta: `/panel/cace/anuncios`.

Incluye:

- listado con estado y vigencia;
- filtro por estado;
- crear;
- editar;
- previsualizar;
- publicar;
- pausar;
- archivar;
- historial de vencidos;
- confirmación antes de archivar.

La CACE no edita anuncios de otras instituciones porque no existen: los anuncios son globales de la CACE.

## 11. Modelo de datos propuesto

### `AnuncioCace`

```prisma
model AnuncioCace {
  id                 Int       @id @default(autoincrement())
  titulo             String
  resumen            String
  contenido          String    @default("")
  imagenUrl          String
  imagenAlt          String
  enlaceUrl          String    @default("")
  prioridad          String
  estado             String    @default("BORRADOR")
  iniciaEn           DateTime
  terminaEn          DateTime
  publicadoEn        DateTime?
  pausadoEn          DateTime?
  archivadoEn        DateTime?
  creadoPorUsuarioId Int
  actualizadoPorId   Int?
  creadoEn           DateTime  @default(now())
  actualizadoEn      DateTime  @updatedAt
}
```

Índices:

- `estado`, `iniciaEn`, `terminaEn`;
- `prioridad`;
- `creadoPorUsuarioId`.

No se crea una tabla de lectura por usuario en esta fase.

## 12. API propuesta

### Lectura autenticada

| Método | Ruta | Uso |
|---|---|---|
| `GET` | `/anuncios` | Anuncios vigentes |
| `GET` | `/anuncios/:id` | Detalle de un anuncio vigente |

### Administración CACE

| Método | Ruta | Uso |
|---|---|---|
| `GET` | `/cace/anuncios` | Listado completo e historial |
| `POST` | `/cace/anuncios` | Crear borrador |
| `PATCH` | `/cace/anuncios/:id` | Editar |
| `POST` | `/cace/anuncios/:id/publicar` | Publicar |
| `POST` | `/cace/anuncios/:id/pausar` | Pausar |
| `POST` | `/cace/anuncios/:id/archivar` | Archivar |
| `POST` | `/cace/anuncios/imagen` | Subir imagen |

Reglas de autorización:

- lectura: cualquier usuario autenticado;
- escritura: presidencia y secretaría de la CACE con `publicarAnuncios`;
- imagen: mismas capacidades;
- no hay rutas públicas sin sesión.

## 13. Pantallas y componentes

### Fase 3

- `frontend/src/app/features/cace/anuncios/`
- `frontend/src/app/features/anuncios/`
- `frontend/src/app/shared/components/anuncio-banda/`
- ruta `/anuncios`;
- ruta `/panel/cace/anuncios`.

### Integración mínima en archivos compartidos

- `layout.component.html`: una sola inclusión de la banda.
- `app.routes.ts`: dos rutas nuevas.
- `cace.component.html`: un acceso a «Anuncios».
- `app.module.ts`: un módulo backend nuevo.

Todo lo demás debe quedar dentro de los módulos de la fase 3.

## 14. Accesibilidad y seguridad

- Texto alternativo obligatorio.
- Contraste suficiente en la banda y en las tarjetas.
- Enlace con foco visible.
- Imagen sin texto incrustado como única información.
- Enlace externo con `rel="noopener noreferrer"`.
- No se acepta HTML en el contenido.
- Validación de tipo y tamaño de archivo.
- No se muestran correos ni datos personales.
- La CACE puede archivar sin borrar el historial.
- Se registra quién creó, publicó, pausó y archivó.

## 15. Criterios de aceptación

1. La CACE puede crear un anuncio en borrador.
2. La CACE puede subir una imagen 16:9 con texto alternativo.
3. La CACE puede publicar un anuncio.
4. Un usuario autenticado ve el anuncio vigente.
5. La banda aparece solo en el inicio de cada panel, si hay anuncios vigentes.
6. La banda rota automáticamente cada 6 segundos entre todos los anuncios.
7. Cada anuncio se puede expandir para ver su detalle.
8. El anuncio vencido desaparece del tablero público.
9. El anuncio vencido permanece en el historial de la CACE.
10. La CACE puede pausar, editar y archivar.
11. Un usuario sin capacidad de CACE recibe 403 al intentar escribir.
12. La ruta de anuncios no altera clases, convocatorias ni certificados.
13. La fase 1 y la fase 2 siguen funcionando.

## 16. Plan de implementación

| Semana | Trabajo |
|---|---|
| 1 | Modelo, migración, permisos y API de lectura/administración |
| 2 | Formulario, subida de imagen, previsualización y estados |
| 3 | Banda de inicio, página de anuncios y panel CACE |
| 4 | Accesibilidad, pruebas, correo/avisos si aplica y estabilización |

## 17. Trabajo en paralelo con la fase 2

La fase 2 es **publicar clases y buscar par**. La fase 3 es **anuncios**. Son dominios distintos y pueden avanzar a la vez si se respetan estas reglas.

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
| `frontend/src/app/shared/components/layout/` | Solo integración | Solo integración |
| `frontend/src/app/app.routes.ts` | Solo su ruta | Solo su ruta |
| `backend/src/app.module.ts` | Solo su módulo | Solo su módulo |
| `backend/prisma/schema.prisma` | Solo modelos de fase 2 | Solo modelos de fase 3 |
| `docs/INDICE.md` | Un integrador | Un integrador |

### Ramas

- `feature/fase-2-convocatorias`.
- `feature/fase-3-anuncios`.
- No trabajar las dos fases en la misma rama.
- Cada rama actualiza desde `master` antes del PR.
- El merge se hace en una rama de integración.

### Migraciones

- Fase 2: `ConvocatoriaClase`, `PostulacionConvocatoria`.
- Fase 3: `AnuncioCace`.
- Cada fase crea su propia migración con fecha distinta.
- Una sola persona ejecuta `prisma migrate dev`.
- El integrador une `schema.prisma`, regenera Prisma una vez y aplica migraciones en orden.
- No se modifica una migración de la otra fase.

### Archivos compartidos

Solo se tocan en la integración:

- `app.module.ts`;
- `app.routes.ts`;
- `layout.component.ts` y `layout.component.html`;
- menú lateral;
- estilos globales;
- `docs/INDICE.md`;
- configuración de tests.

La fase 2 registra «Buscar par» y sus rutas. La fase 3 registra «Anuncios», la banda y sus rutas. Ninguna reordena ni borra lo de la otra.

### Permisos

- Fase 2 usa las capacidades existentes de docente.
- Fase 3 añade `publicarAnuncios` para presidencia y secretaría de la CACE.
- Si se toca `common/capacidades.ts`, lo hace una sola fase; la otra no lo edita.

### Pruebas

- Fase 2: `convocatorias.e2e-spec.ts`.
- Fase 3: `anuncios.e2e-spec.ts`.
- No editar `base-e2e.ts` sin coordinar.
- En paralelo, usar bases separadas:
  - `clasesconjuntasbd_f2_test`;
  - `clasesconjuntasbd_f3_test`.
- La regresión completa se ejecuta una vez en integración.
- El build de `backend/public` se hace una sola vez después del merge.

### Orden de integración

1. Integrar la fase 2, porque toca clases y permisos de docente.
2. Hacer rebase de la fase 3 sobre la integración.
3. Resolver `schema.prisma`, rutas, módulo y menú.
4. Generar Prisma una vez.
5. Ejecutar la suite completa.
6. Hacer un solo build y reiniciar.

### Regla de oro

Si una fase necesita tocar un archivo de la otra:

- no se edita directamente;
- se anota el cambio de integración;
- lo resuelve quien integra;
- se revisa en el PR conjunto.

Así las dos fases avanzan sin bloquearse y sin conflictos silenciosos.

## 18. Estado de implementación y verificación

Implementada en:

- `backend/src/anuncios/`;
- `frontend/src/app/features/anuncios/`;
- `frontend/src/app/features/cace/anuncios/`;
- `frontend/src/app/shared/components/anuncio-banda/`;
- rutas `/anuncios` y `/panel/cace/anuncios`;
- migración `fase3_anuncios_cace`.

Verificado el **11 de noviembre de 2026**:

- suite `anuncios.e2e-spec.ts`: **10 pruebas correctas**;
- regresión completa: **213 pruebas e2e**, 29 suites;
- backend: `tsc`, lint, `nest build`, **103 pruebas unitarias**;
- frontend: `tsc`, `ngc`, lint y build;
- API servida en `:3000` respondiendo para la CACE;
- rutas `/anuncios` y `/panel/cace/anuncios` sirviendo la aplicación.

Verificado además el **12 de noviembre de 2026** (revisión de cierre, con la base
de demostración limpia y la aplicación en `:3000`):

- **navegador**: la banda aparece en el inicio de cada panel (169 px en escritorio,
  debajo de la cabecera en la CACE), rota cada **6 s**, se detiene con el ratón
  encima, se expande («Ver más» → «Ver menos», `aria-expanded`), y **no** aparece en
  `/anuncios`, `/panel/personalizacion`, `/panel/cace/anuncios` ni `/buscar-par`;
- **móvil y tableta**: 390×844 y 768×1024 sin desbordamiento horizontal y con la
  consola limpia (en la fase 3 y en el tablero de «buscar par»);
- **teclado**: los 8 controles de la banda se alcanzan y enfocan;
- **permisos**: matriz de 26 comprobaciones por API (401 sin sesión; 403 en
  `/cace/anuncios` para docente y agente; 200 y alta para presidencia y secretaría
  CACE; seis validaciones con 400);
- **secretaría de la CACE**: entra al panel y ve «Nuevo anuncio»;
- **limpieza**: 6 anuncios de prueba y 58 imágenes huérfanas borradas; queda el
  anuncio de demostración «Jornada de internacionalización».

La evidencia, las capturas y lo que **no** se comprobó están en el
[acta de cierre](acta-de-cierre-fases-1-3.md) y en el apartado 8 de
[`fase-3-anuncios-implementacion.md`](fase-3-anuncios-implementacion.md). Sigue sin
hacerse la prueba con un **lector de pantalla real** (P2) y no hay correo de
anuncios porque la decisión del acta es que **no aplica** en esta fase.
