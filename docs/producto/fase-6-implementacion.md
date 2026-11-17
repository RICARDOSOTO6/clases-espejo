# Fase 6 · Comunidad como red y solicitudes dirigidas — cómo va quedando

> Estado: **en implementación** (empezada el 14 de noviembre de 2026).
> La guía funcional y técnica es
> [`fase-6-comunidad-red-y-solicitudes-dirigidas.md`](fase-6-comunidad-red-y-solicitudes-dirigidas.md).
> Este documento dice qué se hizo, en qué orden y qué se comprobó; se actualiza a
> medida que avanzan los bloques 6.1 a 6.8.

## Qué cambia, en una frase

Un docente sin institución deja de colgar de una **institución técnica temporal** y
pasa a ser **miembro de la Comunidad de Apoyo a Clases Espejo**: una red que no
tiene agente, ni bandera, ni aparece como destino institucional, pero que usa el
mismo panel, las mismas clases y los mismos certificados que cualquier docente.

## Decisiones tomadas al empezar (no estaban cerradas en la guía)

| Decisión | Por qué |
|---|---|
| La red se identifica por **nombre único** (`Comunidad de Apoyo a Clases Espejo`) y por `tipo = "COMUNIDAD"`, **no por un id fijo** | Un id fijo chocaría con las instituciones que ya existen en cualquier base. El nombre es estable y la migración garantiza que haya **una sola** fila (`WHERE NOT EXISTS … tipo = 'COMUNIDAD'`). |
| `pais` de la red = **`Internacional`** y `codigoPais` = `""` | El campo es obligatorio en el modelo, pero la red no enseña país ni bandera: con el código vacío no se pinta ninguna bandera y la interfaz muestra el nombre de la red. |
| La migración de **esquema** solo crea la columna y la fila de la red; el **movimiento de datos** va en un guion aparte, con `--dry-run` | Permite ver exactamente qué va a cambiar antes de tocar datos de personas. |
| Las instituciones temporales **no se borran** | Son el historial de las clases antiguas. Quedan inactivas sus vínculos, no las filas. |
| El predicado `esTemporal` se sustituye por **`esInstitucionReal` / `esPertenenciaIndependiente`** | Antes «sin institución» quería decir «institución temporal»; ahora puede ser también la red. Un solo helper evita repetir la regla en diez servicios. |

## 6.0 · Línea base

Hecho antes de tocar nada, con la evidencia en `.verif/evidencia/`:

| Qué | Resultado |
|---|---|
| Respaldo de la base de demostración | `.verif/respaldos/ClasesconjuntasBD-antes-fase6.dump` (**237 313 bytes**, formato custom) |
| Suite unitaria de partida | **22 suites · 122 pruebas**, en verde |
| Suite e2e de partida | **31 suites · 227 pruebas**, en verde |
| Base de pruebas | recreada desde cero y con las **49 migraciones** aplicadas (estaba desincronizada) |
| Inventario de instituciones temporales | 7 instituciones temporales, 7 docentes vinculados, 6 materias, 6 asignaciones, 2 solicitudes de clase y 4 participaciones (`fase6-inventario.txt`) |

## 6.1 · La Comunidad como red

### Modelo

- `Institucion.tipo` (`INSTITUCION` por defecto, `COMUNIDAD` para la red) y su
  índice. Las filas anteriores quedan como `INSTITUCION` sin tocarlas.
- La migración `20261114120000_fase6_comunidad_tipo` añade la columna y crea la
  fila de la red si no existe.

### Código

| Archivo | Qué aporta |
|---|---|
| [`src/common/comunidad.ts`](../../backend/src/common/comunidad.ts) | Constantes (`NOMBRE_COMUNIDAD`, `TIPO_COMUNIDAD`, `PAIS_COMUNIDAD`), `claseDePertenencia`, `esComunidad`, `esInstitucionReal`, `esPertenenciaIndependiente`, `nombreDePertenencia` y `puedeSerDestinoInstitucional`. Con 8 pruebas propias. |
| [`src/comunidad/comunidad.service.ts`](../../backend/src/comunidad/comunidad.service.ts) | Deja creada la red al arrancar (`onModuleInit`) sin duplicarla, y expone su id. |
| [`scripts/fase6-migrar-comunidad.mjs`](../../backend/scripts/fase6-migrar-comunidad.mjs) | Migración de datos **idempotente** y con `--dry-run`. |

Los diez servicios que preguntaban por `esTemporal` ahora preguntan por la clase
de pertenencia: `auth`, `docente-solitario`, `convocatorias`, `certificados`,
`solicitudes-colaboracion`, `invitaciones-clase`, `instituciones-cace`,
`calendario-ics` e `instituciones`.

### Migración de datos aplicada a la demostración

```
comunidadId 39 · vinculosCreados 7 · vinculosTemporalesDesactivados 7
materiasCreadas 4 · materiasReutilizadas 2 · asignacionesMovidas 6
```

Comprobado en la base después de aplicarla:

| Comprobación | Resultado |
|---|---|
| La red existe una sola vez | `id 39 · COMUNIDAD · es_temporal = f · país «Internacional» · código vacío · APROBADA` |
| Docentes de la red | **7** vínculos activos |
| Vínculos institucionales | **5** (siguen intactos) |
| Asignaciones en materias de la red | **6** |
| Historial conservado | 7 instituciones temporales, 7 vínculos inactivos, 6 materias históricas, **8 proyectos** |

**Un fallo encontrado y corregido durante la propia migración:** el primer pase
desactivaba los vínculos temporales *antes* de mover las asignaciones, y como la
consulta de asignaciones filtraba por «vínculo activo», no movía ninguna. Ahora
la consulta mira la **materia** (de dónde viene) y no el estado del vínculo; el
segundo pase movió las 6 asignaciones sin duplicar nada.

### Exclusiones del mismo bloque

La red no se comporta como institución en los dos sitios donde se ofrecería como
tal, y eso se cerró en 6.1 porque el respaldo de datos ya la deja existiendo:

- **Catálogo de instituciones destino** (`GET /instituciones`): filtra
  `tipo = INSTITUCION`. Comprobado contra el servidor nuevo: devuelve **3**
  instituciones reales y **ninguna** llamada «Comunidad».
- **Listado de instituciones de la CACE**: filtra `tipo = INSTITUCION`, así que la
  red no aparece para aprobarla ni archivarla.

### Comprobaciones del bloque

| Comprobación | Resultado |
|---|---|
| Cada docente independiente migrado tiene **un solo** vínculo activo | 7 de 7, todos `COMUNIDAD` |
| Catálogo de destinos sin la red | 3 instituciones, 0 «Comunidad» |
| Servidor en `:3000` con la compilación de la fase 6 | `health` 200 y catálogo correcto |
| `tsc`, `nest build`, `lint:ci` (backend) | limpios |
| Unitarias | **23 suites · 130 pruebas** |
| e2e | **31 suites · 227 pruebas** |
### Pendiente en este bloque

- El alta de un docente sin institución **todavía crea una institución temporal**:
  se cambia en 6.2.
- El frontend sigue usando `docenteIndependiente` para decidir qué enseñar; se
  ajusta en 6.2 y 6.7.

## 6.2 · Registro y panel único

### El alta ya no crea instituciones

`POST /auth/registro-docente-solitario` crea **usuario, docente y vínculo con la
Comunidad**, en una sola transacción, y nada más. Se fue la institución técnica
temporal que existía solo para cumplir el modelo.

**El país pasa a ser un dato de la persona.** Antes vivía en la institución
temporal; la red no tiene país ni bandera, así que `DOCENTE` gana `pais` y
`codigo_pais` (migración `20261114130000_fase6_docente_pais`), que además **copia**
el país de la institución temporal de cada cuenta existente: 7 docentes
conservaron su país (`México`/`Colombia`) con su código.

### Panel único

- `/panel/docente-solitario` sigue redirigiendo a `/panel` (fase 5) y ahora el menú
  del miembro de la red es **el de cualquier docente**: Inicio, Calendario,
  Mis clases espejo, Nueva clase, Buscar par, Solicitudes, Mi perfil y Ayuda.
  Lo que no aparece son las secciones de institución.
- La etiqueta del rol dice **«Docente»** y la **pertenencia** («Comunidad de Apoyo
  a Clases Espejo») ocupa el lugar del país y la bandera: no se pinta ninguna
  bandera. En la ventana de perfil, la fila se llama «Pertenencia» y no lleva
  número de empleado.

### Un hallazgo que obligó a decidir (y su consecuencia)

Con los dos docentes en la **misma** institución (la red), la clase entre dos
miembros tiene **un solo participante** (`PROYECTO_PARTICIPANTE` es único por
proyecto e institución), igual que una clase con dos docentes de la misma
institución. Consecuencia visible: **la lista de alumnos es una sola para la
clase**, no una por docente, como ocurría en la fase 1 con dos instituciones
técnicas.

Es coherente con el modelo de la guía (la red es una institución a efectos de
participación, con varios docentes dentro), pero cambia el comportamiento de la
fase 1. Queda anotado aquí y en el acta: si se quiere una lista por docente, hay
que decidir en 6.6 un participante por persona.

### Comprobaciones del bloque 6.2

| Comprobación | Resultado |
|---|---|
| Alta nueva: ¿crea institución temporal? | **no** (la prueba cuenta 0 instituciones `esTemporal`) |
| Vínculo del alta | `COMUNIDAD`, número interno `SOLO-…`, país y código en el docente |
| `GET /instituciones` para un miembro de la red | 0 instituciones (la red no se ofrece) |
| Panel en navegador a 1366×900 y 390×844 | **9 comprobaciones, 0 fallos** ([`verificar-fase6-panel.mjs`](../../backend/scripts/verificar-fase6-panel.mjs)): abre sin errores, «Docente», pertenencia visible, **0 banderas**, menú con Calendario y Mis clases espejo, sin secciones de institución, sin desbordamiento |
| `tsc`, `ngc`, `lint:ci` (backend y frontend) | limpios |
| Unitarias del backend | **23 suites · 130 pruebas** |
| e2e | **31 suites · 227 pruebas** |
| Pruebas de frontend | **14 archivos · 56 pruebas** |
| `ng build` | correcto (solo el aviso de presupuesto de CSS que ya existía) |

La comprobación de navegador se hizo contra el servidor de pruebas (`:3001`, base
`_test`) con una cuenta recién registrada, para no dejar cuentas de prueba en la
base de demostración.

## 6.3 · Directorio de docentes y selección de destinatario

El formulario de solicitudes pedía el **número de usuario** del docente destino,
que nadie conoce. Ahora se busca y se elige de una lista.

### API

`GET /docentes/directorio?texto=&materia=&institucionId=&pagina=` (con sesión).
Devuelve `{ items, total, pagina, tamanoPagina }` y cada item tiene **solo**:
`usuarioId`, `nombre`, `tipoPertenencia`, `institucion {id, nombre, tipo}`,
`materias` y `afinidad`. Nunca correo, documento, teléfono ni dirección.

Qué deja fuera: docentes con la cuenta inactiva, con el correo sin confirmar, sin
vínculo activo y al propio solicitante. Se busca por nombre, apellido, nombre de
la institución o nombre de la materia. La página es de **10** y no pasa de la 10.

La **afinidad** se calcula comparando la clave normalizada de las materias
(`claveDeMateria`): `ALTA` si comparten alguna, `BAJA` si tienen materias pero
ninguna en común y `SIN_DATO` si a alguno le faltan. **Nunca filtra**: el docente
aparece igual y se puede elegir.

### Formulario

- Se fue el campo `number` «Número de usuario del docente».
- En su lugar hay un buscador con resultados: nombre, pertenencia, materias y la
  etiqueta de afinidad. Al elegir, el docente queda seleccionado con un botón
  «Cambiar»; el `id` interno viaja en el formulario, no se teclea.
- Si la búsqueda no encuentra a nadie, el texto lo dice y sugiere buscar por área
  o por institución.

**Un fallo encontrado al probarlo en el navegador:** la API respondía con el
`index.html` del SPA porque `main.ts` no tenía `/docentes` en
`PREFIJOS_API_CONOCIDOS` — el mismo tropiezo que ya había pasado con `/anuncios`.
Corregido: la ruta ya devuelve JSON.

### Comprobaciones del bloque 6.3

| Comprobación | Resultado |
|---|---|
| Suite nueva `test/directorio.e2e-spec.ts` | **11 de 11** |
| — busca por nombre, materia e institución | sí |
| — el solicitante no se ve a sí mismo | sí |
| — inactivo o sin correo confirmado no aparece | sí |
| — ningún dato de contacto (se validan las claves exactas de cada fila) | sí |
| — afinidad como etiqueta, sin excluir | sí |
| — página inválida | **400** |
| Navegador (`verificar-fase6-directorio.mjs`, demostración) | **9 comprobaciones, 0 fallos**: 0 campos numéricos, buscador `search`, **9 resultados** con etiqueta de afinidad, **0 correos**, se elige y la lista se cierra, consola limpia, sin desbordamiento a 390×844 |
| e2e completo | **32 suites · 238 pruebas** |
| Unitarias del backend · pruebas del frontend | 130 · 56 |
| `tsc`, `ngc`, `lint:ci`, `nest build`, `ng build` | limpios |


## 6.4 · Solicitudes dirigidas y aviso institucional

### Destinos validados

- **Institución**: tiene que ser real (`tipo = INSTITUCION`), estar activa,
  aprobada por la CACE y **sin archivar**; además necesita al menos un docente
  activo al que asignarle la clase. La **Comunidad nunca es un destino
  institucional**: a la red se le pide a un docente concreto.
- **Docente**: cuenta activa, correo confirmado y un vínculo activo (su
  institución o la red). Un docente inactivo, con el correo sin confirmar o sin
  pertenencia no puede recibir solicitudes.

### Aviso institucional de solo lectura

- Solicitud directa a un docente **con institución**: se marca
  `institucionNotificadaEn`; no se crea aprobación ni asignación institucional.
- Solicitud directa a un miembro de la **red**: `institucionNotificadaEn` queda
  nulo y no se avisa a nadie, porque no hay institución detrás.
- `GET /instituciones/:id/solicitudes/directas`: bandeja **informativa** para el
  agente o la secretaría. Devuelve las solicitudes dirigidas a sus docentes con
  estado y fecha del aviso, sin datos de contacto y **sin ninguna ruta para
  aprobarlas, rechazarlas o asignarlas**.
- El panel del agente gana la tarjeta «Solicitudes directas a mis docentes», con
  la nota de que es de solo lectura y sin botones.

### Comprobaciones del bloque 6.4

| Comprobación | Resultado |
|---|---|
| Suite nueva `test/solicitudes-directas.e2e-spec.ts` | **10 de 10** |
| — la red no es destino institucional | **400** |
| — institución archivada / docente inactivo / correo sin confirmar | **400** |
| — directa a docente con institución: aviso sí, aprobación no | sí |
| — la institución no puede asignar ni revisar una directa | **403** |
| — directa a la red: sin aviso (`institucionNotificadaEn` nulo) | sí |
| — el docente acepta y se crea la clase | sí |
| — la bandeja informativa no trae correos ni teléfonos | sí |
| — nadie resuelve una solicitud ajena | **403** |
| Panel del agente en navegador ([`verificar-fase6-avisos.mjs`](../../backend/scripts/verificar-fase6-avisos.mjs)) | **8 comprobaciones, 0 fallos**: la API responde 200; la tarjeta existe, dice «solo lectura», **0 botones** de decisión, 0 correos, sin desbordamiento a 1366×900 ni 390×844, consola limpia |
| e2e completo | **33 suites · 248 pruebas** |
| Unitarias backend · pruebas frontend | 130 · 56 |
| `tsc`, `ngc`, `lint:ci`, `nest build`, `ng build` | limpios |


## 6.5 · Materias de autoservicio

Un miembro de la Comunidad administra sus materias **sin agente**: las ve, busca
en el catálogo de la red, crea la que falta, se la asigna o se la quita.

### API (`/docente/materias`)

| Ruta | Qué hace |
|---|---|
| `GET /docente/materias` | Las materias asignadas y el periodo escolar actual |
| `GET /docente/materias/catalogo?texto=` | Catálogo de la red, con `asignada` por materia |
| `POST /docente/materias` | Crea una materia en el catálogo de la red |
| `POST /docente/materias/:id/asignarme` | Se la asigna (idempotente) |
| `DELETE /docente/materias/:id/asignarme` | Se la quita |

Reglas: solo para docentes con **vínculo activo en la red** (un docente
institucional recibe **403** con un mensaje claro: su agente administra sus
materias); la clave se calcula con `claveDeMateria`; si ya existe **la misma
clave** se devuelve la existente (`creada: false`) en vez de duplicarla; si hay
una **parecida** responde **409 con sugerencias** y solo crea con
`confirmar: true`; hay un tope de **5 materias nuevas al día**; el periodo escolar
es el actual y la asignación no se duplica.

### Pantalla «Mis materias» (`/mis-materias`)

Tres bloques: «Las que tengo» (con botón Quitar), «Catálogo de la red» (buscador y
botón Asignármela) y «Crear una materia que falte», que ante una parecida enseña
las sugerencias con «Es esta» o el botón «Ninguna es la mía: crearla igual». La
entrada de menú aparece para los miembros de la red.

### Comprobaciones del bloque 6.5

| Comprobación | Resultado |
|---|---|
| Suite nueva `test/docente-materias.e2e-spec.ts` | **13 de 13** |
| — ver materias y periodo · catálogo con `asignada` | sí |
| — asignar una existente · asignarla dos veces no duplica | sí |
| — crear con la misma clave devuelve la existente | sí |
| — «Química Orgánica» y «quimica organica» no se duplican | sí |
| — parecida: 409 con sugerencias, y con `confirmar` sí crea | sí |
| — quitar una asignada · quitar una que no tiene (404) | sí |
| — materia de otra institución (404) · docente institucional (403) | sí |
| — sin sesión (401) · tope diario | sí |
| Pantalla en navegador ([`verificar-fase6-materias.mjs`](../../backend/scripts/verificar-fase6-materias.mjs), `:3001`) | **9 comprobaciones, 0 fallos**: abre, el menú la trae, **2** materias en el catálogo, se asigna y confirma, crear una existente avisa, sin desbordamiento a 1366×900 ni 390×844, consola limpia |
| e2e completo | **34 suites · 261 pruebas** |
| Unitarias backend · pruebas frontend | 130 · 56 |
| `tsc`, `ngc`, `lint:ci`, `nest build`, `ng build` | limpios |


## 6.6 · Cupo, reportes y certificados de la red

### La red no bloquea el cupo

La regla de «máximo dos docentes por institución» se aplicaba a todos, y como los
miembros de la Comunidad comparten **una sola** institución (la red), el tercero
habría chocado con el tope. Ahora `sumarDocente` mira la clase de pertenencia de
quien entra y, si es la red (o una institución temporal), la cuenta como
independiente: **tres y cuatro miembros de la Comunidad pueden formar una clase**.
La institución real sigue limitada a dos.

### Certificados

`institucionesDelCertificado` ya trataba a la red como independiente y usaba el
sello de la CACE, pero el sello **llevaba el país y el código de la red**
(`Internacional`): ahora salen vacíos, y una institución técnica histórica
conserva el país de su docente. La consulta de participantes del flujo de emisión
no pedía `tipo`, así que el código no reconocía la red: se añadió.

### Reportes

El reporte de la CACE (`GET /cace/desempeno`) listaba **todas** las instituciones,
incluida la red, lo que inflaba las «instituciones participantes». Ahora filtra
`tipo = INSTITUCION`.

### Comprobaciones del bloque 6.6

| Comprobación | Resultado |
|---|---|
| Suite nueva `test/fase6-cupo-red.e2e-spec.ts` | **4 de 4** |
| — cupo inválido (9) al publicar | **400** |
| — **tres** integrantes de la red forman una clase | la segunda aceptación **201** y la clase queda con **3 docentes** y **1 participante** (la red) |
| — certificado de una clase de la red | sello «Docente independiente», **sin** país ni `codigoPais`, y sin la palabra «Internacional» |
| — reporte de la CACE | la red **no** aparece en la lista de instituciones |
| Prueba unitaria nueva en `cupo.spec.ts` | la red no choca con el tope (2 y 3 dentro) y la institución real sí |
| Unitarias del backend | **131** (antes 130) |
| e2e completo | **35 suites · 265 pruebas** |
| `tsc`, `lint:ci`, `nest build` | limpios |

## 6.7 · Retiro del flujo antiguo

- **El frontend ya no lee `docenteIndependiente`**: el payload de sesión trae
  `perteneceALaComunidad`, que dice lo mismo que el modelo —el docente pertenece a
  la red— en vez de «es independiente». El campo viejo se sigue enviando para no
  romper a nadie, pero la interfaz usa el nuevo en sus 13 archivos.
- Las respuestas del alta y del perfil del docente de la red también dicen
  `perteneceALaComunidad`.
- **Se borró el panel antiguo** (`features/docente-solitario/panel/`): ya no estaba
  en ninguna ruta desde la fase 5; `/panel/docente-solitario` sigue redirigiendo a
  `/panel` para los enlaces guardados y los correos ya enviados.
- No se crean instituciones temporales (desde 6.2) y la URL privada de clase se
  conserva para los enlaces históricos, sin promocionarla en la red.

### Comprobaciones del bloque 6.7

| Comprobación | Resultado |
|---|---|
| Navegador ([`verificar-fase6-panel-unico.mjs`](../../backend/scripts/verificar-fase6-panel-unico.mjs), `:3001`) | **10 comprobaciones, 0 fallos** |
| — el payload trae `perteneceALaComunidad` | sí |
| — `/panel/docente-solitario` redirige a `/panel` | sí |
| — menú del miembro de la red | **12 entradas**, con «Mis materias», «Nueva clase» y «Solicitudes» |
| — secciones de institución | no aparecen |
| — pertenencia y bandera | «Comunidad de Apoyo a Clases Espejo» y **0** banderas |
| — consola y desbordamiento a 1366×900 | limpia y 1351 ≤ 1366 |
| Unitarias del backend | **131** |
| e2e completo | **35 suites · 265 pruebas** |
| Frontend: pruebas · `tsc` · `ngc` · `lint:ci` · `ng build` | 56 · limpios |

**Un fallo encontrado al comprobarlo en el navegador:** el panel del docente tenía
`rol="DOCENTE"` **fijo**, así que un miembro de la red veía el menú normal y sin
«Mis materias». Ahora el rol se decide con `perteneceALaComunidad` y el menú de la
red aparece en el mismo panel.

## 6.8 · Verificación y puesta en marcha

### Regresión

| Qué | Resultado |
|---|---|
| Unitarias del backend | **131** en 23 suites |
| e2e del backend (base `_test` recreada con las 51 migraciones) | **35 suites · 265 pruebas** |
| Pruebas del frontend | **56** en 14 archivos, incluidas **2 nuevas de accesibilidad** |
| `tsc`, `ngc`, `lint:ci`, `nest build`, `ng build` | limpios |


### Accesibilidad de las pantallas nuevas

Añadidas al `accesibilidad.spec.ts` con axe-core: **«Mis materias»** y **la
bandeja de solicitudes con el buscador de docentes**, sin violaciones graves ni
críticas (el contraste se mide aparte, como el resto de pantallas).

### Rollback comprobado

El respaldo previo a la fase 6 (`.verif/respaldos/ClasesconjuntasBD-antes-fase6.dump`)
se restauró en una base temporal y se comprobó que:

- vuelve con **18 usuarios, 11 instituciones, 12 docentes, 8 proyectos y 23
  certificados** (el estado anterior);
- la columna nueva **no existe** en esa copia (`INSTITUCION.tipo` = 0 columnas),
  así que es de verdad el esquema anterior;
- después se borró la base temporal.

Procedimiento de rollback, si hiciera falta: parar el servidor, restaurar ese
volcado sobre la base de demostración y volver a una compilación anterior. Las
instituciones temporales y el historial siguen ahí, porque la fase 6 no borró
ninguna fila.

### Lo que queda fuera de esta verificación

- **Cuentas antiguas**: los docentes independientes migrados conservan su país, su
  vínculo con la red y sus clases (comprobado en la base: 7 de 7 con un solo
  vínculo activo y los 8 proyectos intactos), pero **no se ha iniciado sesión con
  ellas** porque no tienen contraseña documentada (limitación L-2 del acta de
  cierre de las fases 1 a 3).
- **Una lista por docente**: sigue pendiente de decisión de producto. Hoy la red es
  un solo participante y la lista es una sola por clase (ver §6.2).
- **Prueba con datos reales de la demostración**: las pantallas nuevas se
  recorrieron contra el servidor de pruebas (`:3001`, base `_test`) con cuentas
  creadas para la prueba.

### Una lista de alumnos por docente en la red (decisión del 15 de noviembre)

Hasta aquí la clase de la red tenía **un solo participante** y **una sola lista**
de alumnos: los dos docentes editaban los mismos alumnos y el certificado perdía de
quién era cada uno. Se decidió separarlas.

**Modelo** (migración `20261115120000_fase6_lista_por_docente`):

- `PROYECTO_PARTICIPANTE.es_red`. La unicidad deja de ser una regla fija y pasa a
  dos **índices parciales**: por `(proyecto, institución)` cuando el participante
  es una institución real, y por `(proyecto, docente)` cuando es la red.
- `LISTA_ALUMNOS.docente_institucion_id`. Igual: una lista por institución en las
  clases institucionales y **una por docente** en las de la red.

**Qué cambia en el comportamiento:**

- En una clase de la red hay **un participante por docente** y cada uno sube **su**
  lista; ninguno ve ni puede editar ni borrar los alumnos del otro (la lista se
  busca por docente, no por institución).
- Los certificados se emiten solo con los alumnos de **la lista de quien emite**.
- Las clases institucionales **no cambian**: siguen con una lista por institución,
  aunque entren dos docentes de la misma.

**Las clases que ya existían no se tocan**: conservan su participante y su lista.

| Comprobación | Resultado |
|---|---|
| Suite nueva `test/fase6-lista-por-docente.e2e-spec.ts` | **5 de 5** |
| — dos docentes de la red: dos participantes, cada uno con su docente | sí |
| — cada uno carga su lista y ve solo la suya | sí |
| — editar o borrar el alumno del otro | **404** (antes de corregirlo daba 200: era un fallo real) |
| — certificados: solo los alumnos de la lista de quien emite | sí, y los dos emiten sin cruzarse |
| — clase institucional: cero participantes marcados como red | sí |
| e2e completo | **36 suites · 270 pruebas** |
| Unitarias del backend · pruebas del frontend | 131 · 56 |

### Verificación final del bloque 6.8

| Qué | Resultado |
|---|---|
| e2e del backend | **37 suites · 275 pruebas** |
| Unitarias del backend | **131** |
| Pruebas del frontend | **58** en 14 archivos (56 + 2 de accesibilidad) |
| `tsc`, `ngc`, `lint:ci` (backend y frontend), `nest build`, `ng build` | limpios |
| Navegador · una lista por docente (`verificar-fase6-lista-por-docente.mjs`) | **12 comprobaciones, 0 fallos** |
| — dos docentes de la red, cada uno sube su lista | 200 / 200 |
| — cada uno ve **solo** su alumno en pantalla | sí, y el del otro no aparece |
| — consola y desbordamiento a 1366×900 | limpia · 1351 ≤ 1366 |
| Navegador · panel único y enlace antiguo (`verificar-fase6-panel-unico.mjs`) | **10 comprobaciones, 0 fallos** |
| Rollback | el respaldo previo a la fase 6 se restaura en una base temporal y **no** trae la columna nueva |
| Migraciones | 52 aplicadas en la base de prueba y en la de demostración |

### La cuenta antigua, con una prueba de verdad

El criterio de salida de la guía pide que **la cuenta antigua siga funcionando**.
Las cuentas antiguas de la demostración no tienen contraseña documentada
(limitación L-2 del acta de cierre de las fases 1 a 3), así que se reprodujo el
camino completo de la fase 1 en la base de prueba:
`test/fase6-cuenta-antigua.e2e-spec.ts`, **5 de 5**.

| Comprobación | Resultado |
|---|---|
| Dos docentes, cada uno con su **institución temporal**, se encuentran por invitación privada | clase creada |
| La cuenta antigua entra con su contraseña | sí |
| Su señal: `perteneceALaComunidad = false` y `docenteIndependiente = true` | sí |
| Sigue viendo su clase | sí |
| Su participación **no** se marca como red | 2 participantes, `esRed = false` |
| Su lista de alumnos sigue siendo **de la institución** | `docenteInstitucionId = null` |
| No aparece en el directorio como miembro de la red | sí |

## Criterios de salida de la guía

| Criterio | Cómo se comprobó | Resultado |
|---|---|---|
| Todas las pruebas pasan | 37 suites e2e · 275 pruebas · 131 unitarias · 58 de frontend | verde |
| No se perdió historial | migración en la demostración + rollback probado desde el respaldo previo | sin pérdidas |
| La cuenta antigua sigue funcionando | `fase6-cuenta-antigua.e2e-spec.ts` con el camino de la fase 1 | 5 de 5 |
| La cuenta nueva no crea institución temporal | `fase6-panel`, `docente-solitario` y `comunidad-paises` | sin instituciones temporales nuevas |
| La institución real sigue administrando sus solicitudes | `solicitudes-asignacion`, `solicitudes-directas`, `convocatorias` | verde |
| La red no necesita agente | la Comunidad no tiene agente ni secretaría; `comunidad` y panel único | sí |

**Un pendiente de forma, no de fondo:** las capturas de las pantallas nuevas de la
red (directorio, mis materias, aviso de solo lectura) no se actualizaron en
`docs/producto/`. El sistema funciona y está probado; las capturas son material
para la revisión de experiencia.

## Fase 7 · Un solo formulario de solicitud y las materias en el perfil

Cambios pedidos después de cerrar la fase 6:

1. **Un solo camino para pedir una clase.** Los botones «Nueva clase» y «Solicitar
   colaboración» desaparecen; queda **«Nueva solicitud»**, el mismo formulario para
   un docente con institución y para un miembro de la red.
2. **La red entre los destinos.** El selector de institución incluye la **Comunidad
   de Apoyo a Clases Espejo**. Si se elige, hay que **elegir al docente**: la red no
   tiene agente ni secretaría que asigne. Si se elige una institución real, sigue
   siendo el instituto quien asigna.
3. **«Mis materias» se unifica con «Mi perfil».** Las materias se editan dentro del
   perfil; la pantalla suelta desaparece y `/mis-materias` redirige al panel.

### Cómo quedó cada caso

| Quien pide | Destino elegido | Qué pasa |
|---|---|---|
| Docente de una institución | Otra institución | Solicitud institucional: la decide el agente del destino, que asigna al docente (flujo de la fase 4, sin cambios) |
| Docente de una institución o de la red | La **red** + un docente | Solicitud **directa**: le llega al docente elegido y él decide; la red no aprueba nada |
| Cualquiera | La red **sin** elegir docente | Se rechaza con un mensaje que lo explica |

La decisión cerrada de la fase 6 se respeta: la red **no** es un destino
institucional —no se le pide una clase «a la Comunidad»—; lo que se elige es a una
persona, y la petición se guarda como solicitud directa.

### Comprobaciones

| Comprobación | Resultado |
|---|---|
| Suite nueva `backend/test/fase7-solicitud-unica.e2e-spec.ts` | **4 de 4** |
| — `GET /instituciones` no incluye la red; `?conRed=1` sí, sin país ni bandera | sí |
| — pedir a la red sin docente | **400** con explicación |
| — pedir a la red con docente | **201** y aparece en la bandeja del docente elegido como directa |
| — institución real | **201**, sin asignación todavía: la asigna su agente |
| e2e completo | **38 suites · 279 pruebas** |
| Unitarias del backend · pruebas del frontend | 131 · 58 |
| `tsc`, `ngc`, `lint:ci`, `nest build`, `ng build` | limpios |

### Comprobación en el navegador (fase 7)

Script [`verificar-fase7-solicitud-unica.mjs`](../../backend/scripts/verificar-fase7-solicitud-unica.mjs),
con un miembro de la red en el servidor de pruebas (`:3001`): **16 comprobaciones,
0 fallos**.

- el panel muestra **un solo** «Nueva solicitud» y ya no están «Nueva clase» ni
  «Solicitar colaboración»; el menú tampoco los tiene, ni «Mis materias»;
- el selector de destino ofrece «Comunidad de Apoyo a Clases Espejo — elegir
  docente»;
- el buscador de docentes está **oculto** hasta elegir la red; al elegirla aparece y
  lista a los docentes de la red;
- sin docente, el formulario **avisa** y no se cierra;
- con docente, se cierra y la solicitud aparece en la **bandeja del elegido**;
- «Mi perfil» abre con la sección de materias y su catálogo;
- consola limpia.

**Un fallo real que encontró esa prueba:** el «¿el destino es la red?» estaba como
`computed`, y el valor de un formulario no es una señal: se quedaba con la primera
respuesta y **el buscador de docentes no aparecía** al cambiar el destino. Ahora es
un método, y el flujo funciona en pantalla.

### Dos fallos de la simulación de clases (16 de noviembre)

Al simular clases aparecieron dos huecos reales:

**1. La propuesta de la red a una institución no llegaba nunca.** La solicitud se
creaba en `PENDIENTE`, y el destino no la ve hasta que el **origen** la aprueba…
pero el origen es la red, que **no tiene agente**: nadie podía aprobarla, así que
ni aparecía en «Solicitudes de clase espejo» del agente ni podía convertirse en
clase. Ahora, cuando quien propone es un miembro de la red, la solicitud nace
**`APROBADA_POR_ORIGEN`**: el origen es la propia persona que la manda y su agente
no existe. La institución destino la recibe y su agente asigna al docente, como
siempre.

**2. El docente de la red no veía las solicitudes que le llegaban.** Su bandeja
(`/solicitudes`) sí las tenía, pero el panel —donde el docente mira— solo listaba
las **propuestas que él hizo**. Ahora el panel trae arriba «Solicitudes directas
para ti (N)», con el título, quién la manda y un botón para responder.

**3. El buscador de docentes pasa a ser una lista colapsable.** Con muchos
docentes, una lista de botones abierta no se puede recorrer: ahora hay un
desplegable con el número de coincidencias y cada docente se abre para ver sus
materias y elegirlo.

| Comprobación | Resultado |
|---|---|
| `backend/test/fase7-bandejas-diagnostico.e2e-spec.ts` | **2 de 2** |
| — el agente de destino ve la propuesta de la red | sí, en `APROBADA_POR_ORIGEN` |
| Navegador (`verificar-fase7-bandejas.mjs`) | **12 comprobaciones, 0 fallos** |
| — el docente ve el bloque «Solicitudes directas para ti» con su solicitud y el botón | sí |
| — el buscador es un desplegable cerrado, con una opción por docente y sin botones sueltos | sí |
| Texto duplicado en la documentación | corregido: el bloque se había insertado una vez por cada aparición de la tabla |

### Las materias del perfil son solo de la red (y con su estilo)

Un docente **con institución** no elige sus materias: se las asigna la institución.
Así que la sección «Materias» del perfil quedó **solo para los miembros de la
Comunidad** (se decide con la pertenencia, no con el rol).

También cambió el aspecto: la sección venía con tarjetas y títulos grandes, que
competían con el resto del perfil. Ahora es una sección más —título `h3`, nota en
gris, filas separadas por una línea y el botón a la derecha—, y lo que se usa de vez
en cuando (buscar en el catálogo y crear una materia) va **plegado** en dos
desplegables.

| Comprobación | Resultado |
|---|---|
| Navegador (`verificar-fase7-materias-perfil.mjs`) | **11 comprobaciones, 0 fallos** |
| — un docente de la red ve la sección | sí, con título `h3` «Materias» |
| — sin tarjetas ni `h2` dentro de la sección | 0 y 0 |
| — dos desplegables (catálogo y crear) | sí |
| — un docente **con institución** no la ve | sí, no aparece |
| — sin desbordamiento a 1366×900 y consola limpia | sí |
| Pruebas del frontend · `ngc` · `lint` · `ng build` | 58 · limpios |

### La materia de una propuesta a la red (fallo del 16 de noviembre)

En «Nueva solicitud», el selector «Materia de origen (tu asignación)» mostraba una
entrada que parecía una clase. La causa: cuando la propuesta va a la **red** y no se
elegía materia destino, se guardaba con `materia: 'Clase espejo'`. Al aceptarla, el
flujo de la clase creaba esa materia en el catálogo de la red **y una asignación**
para el docente, así que a partir de ahí aparecía en su lista de materias.

Ahora la propuesta usa una materia de verdad: la que se eligió como destino y, si no
hay, la de la **asignación de origen**. Aceptarla ya no crea materias ni asignaciones
nuevas. Además la etiqueta del selector muestra la clave —`Historia (HISTORIA) ·
2026`— para que no se confunda una materia con otra cosa.

| Comprobación | Resultado |
|---|---|
| `backend/test/fase7-materia-propuesta.e2e-spec.ts` | **2 de 2** |
| — la propuesta sin materia destino toma la de la asignación de origen | «Historia» |
| — aceptarla no crea materias nuevas en el catálogo de la red | el catálogo queda igual |
| — sin asignaciones con materias inventadas | 0 |

**Limpieza de la base de demostración (autorizada):** con
[`backend/scripts/limpiar-materias-demo.cjs`](../../backend/scripts/limpiar-materias-demo.cjs)
(sin `--apply` solo enseña el inventario) se dejó el catálogo de la red en orden:

| Materia | Qué se hizo | Por qué |
|---|---|---|
| «Clase espejo» (57) | **renombrada** a «Metodologías Ágiles de Software» (clave `METODOLOGIAS-AGILES-DE-SOFTWARE`) | la usa la clase 68 (proyecto 35, en curso): borrarla la habría roto |
| «ii» (52) | **borrada** con su asignación | ninguna clase ni solicitud la usaban |
| «Matemáticas» / `MATEM-TICAS` (54) | **borrada** con su asignación | duplicado de «Matematicas» / `MATEMATICAS` (55), que se queda |

El catálogo de la red quedó con tres materias —Estadística, Matematicas y
Metodologías Ágiles de Software— y la clase 68 sigue entera, con su proyecto en
curso y la asignación de `solo.prueba.a` apuntando a la materia renombrada.

### Las solicitudes directas tienen su propia tarjeta

Antes vivían dentro de la tarjeta «Mis solicitudes de clase espejo», y eso rompía el
ritmo del panel: dos títulos y dos listas en el mismo contenedor. Ahora son una
tarjeta más, **entre la comunidad y mis solicitudes**:

- cabecera con el título y el número como insignia (no pegado al texto);
- una nota corta que explica que las decide el docente, sin institución de por medio;
- una fila por solicitud, con el título, quién la manda y la materia a la izquierda y
  el botón «Responder» a la derecha;
- en pantallas de menos de 520 px la fila se apila y el botón ocupa el ancho.

| Comprobación | Resultado |
|---|---|
| Navegador (`verificar-fase7-directas-panel.mjs`) | **13 comprobaciones, 0 fallos** |
| — tarjeta propia, fuera de «Mis solicitudes» y de «Mis proyectos» | sí |
| — contador como insignia y título sin el número | «1» · «Solicitudes directas para ti» |
| — una fila por solicitud, con el botón a la derecha | sí |
| — sin desbordamiento a 1366 px ni a 390 px | sí |
| Pruebas del frontend · `ngc` · `lint` · `ng build` | 58 · limpios |