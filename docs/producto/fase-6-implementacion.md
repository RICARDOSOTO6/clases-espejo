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
