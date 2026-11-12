# Guía para cerrar las fases 1, 2 y 3

**Objetivo:** cerrar formalmente las fases anteriores antes de abrir la fase 4.  
**Regla:** esta guía **no agrega funciones**. Solo comprueba, corrige y documenta lo que ya existe.  
**No se considera cerrada una fase por tener código compilado**: hace falta evidencia funcional, de navegador y de correo.

## 1. Qué significa “cerrada”

Una fase se cierra cuando:

1. Sus criterios de aceptación están verificados.
2. No tiene errores P0 ni P1 abiertos.
3. Las pruebas automatizadas y la regresión están en verde.
4. Se revisó en navegador de escritorio y en móvil.
5. El correo real funciona en los flujos que lo necesitan.
6. No quedan datos de prueba en la base de demostración.
7. La documentación refleja el estado real.
8. Hay una persona que firma el cierre y una fecha.

Si algo no se pudo verificar, se anota como limitación **aprobada**. No se disimula como si estuviera hecho.

## 2. Punto de partida comprobado

Estado técnico al **12 de noviembre de 2026**:

| Comprobación | Resultado |
|---|---|
| Backend, pruebas unitarias | **103 pruebas**, 20 suites |
| Backend, e2e | **213 pruebas**, 29 suites |
| Frontend, pruebas | **46 pruebas**, 12 archivos |
| Backend `tsc`, lint y build | Correcto |
| Frontend `tsc`, `ngc`, lint y build | Correcto |
| Fase 2, alta de publicación | Corregida una pantalla en blanco en `/buscar-par/nueva` |
| Fase 2, tablero | Carga; el tablero vacío es normal si no hay publicaciones |
| Fase 3, anuncios | Implementada; banda solo en el inicio y rotación cada 6 segundos |
| Servidor local | Responde en `:3000` |
| Puerto `:3001` | No se usa |

Lo que estas cifras **no** demuestran:

- que el correo salga de verdad;
- que las pantallas se vean bien en móvil;
- que la importación de listas desde Excel/CSV se haya recorrido entera;
- que existan pruebas de frontend específicas para las fases 2 y 3.

## 3. Inventario de pendientes

### Fase 1 · Docente solitario

| Pendiente | Prioridad | Evidencia que falta |
|---|---|---|
| SMTP real y recepción de confirmación | P1 | Correo en un buzón real |
| Registro, confirmación y primer acceso en navegador | P1 | Captura y sesión real |
| Carga de lista Excel/CSV desde la interfaz | P1 | Archivo real y lista visible |
| Cierre de una clase solitaria | P1 | Proyecto cerrado |
| Emisión y descarga del certificado | P0 | PDF con sello CACE |
| Revisión móvil del panel solitario | P1 | Medición a 390 px |
| Enlace privado revocado, vencido y usado | P1 | Casos negativos |

### Fase 2 · Buscar par

| Pendiente | Prioridad | Evidencia que falta |
|---|---|---|
| Publicar desde el formulario | P0 | Hecho: formulario corregido y publicación creada |
| Ver la publicación en el tablero | P0 | Hecho con una publicación temporal |
| Postularse con otra cuenta | P1 | Flujo de dos sesiones |
| Aceptar y crear la clase | P1 | Clase con dos docentes |
| Rechazar y retirar postulación | P1 | Estados correctos |
| Revisión de escritorio y móvil | P1 | Capturas y medidas |
| Correo de postulación/aceptación | P2 | Buzón real |
| Pruebas de frontend del tablero y formulario | P1 | Specs nuevas |

### Fase 3 · Anuncios

| Pendiente | Prioridad | Evidencia que falta |
|---|---|---|
| Crear anuncio como secretaría | P0 | Panel y botón visibles |
| Crear, publicar y ver el anuncio | P0 | Flujo de navegador |
| Detalle expandible | P1 | Ver más y contenido |
| Rotación solo en el inicio | P0 | Verificado en navegador |
| Revisión móvil | P1 | Medición a 390 px |
| Lector de pantalla | P2 | Prueba manual |
| Correo o avisos de anuncio | P2 | No implementado; decidir si aplica |

### Transversal

| Pendiente | Prioridad |
|---|---|
| Limpiar publicaciones, anuncios y cuentas de prueba | P0 |
| Revisar permisos 401/403 por rol | P1 |
| Revisar datos de contacto en textos públicos | P1 |
| Revisar concurrencia de aceptaciones | P1 |
| Comprobar respaldo antes de tocar datos | P1 |
| Actualizar índice y notas de implementación | P1 |
| Definir etiqueta de versión y notas de entrega | P2 |

## 4. Prioridades

### P0 · Bloquea el cierre

- excepción de servidor o pantalla en blanco;
- pérdida de datos;
- error de permisos que permita ver o modificar datos ajenos;
- certificado roto o sin sello;
- publicación que no se pueda crear;
- anuncio que no se pueda crear o publicar;
- datos de prueba visibles en la demostración.

### P1 · Debe resolverse antes de firmar

- correo real en registro y avisos importantes;
- flujo completo de lista y certificado;
- revisión móvil;
- pruebas faltantes de las pantallas principales;
- enlaces vencidos/revocados;
- concurrencia de aceptación.

### P2 · Puede quedar documentado

- lector de pantalla;
- correo de anuncios, si se decide que no aplica;
- mejoras visuales menores;
- textos de ayuda.

## 5. Plan de trabajo

Se puede hacer en cuatro semanas, con dos personas o una si se trabaja por bloques.

| Semana | Trabajo |
|---|---|
| 1 | Inventario, reproducir fallos, corregir P0 y preparar datos |
| 2 | Flujo completo fase 1 y fase 2; lista, cierre y certificado |
| 3 | Flujo fase 3, correo real, móvil y pruebas que falten |
| 4 | Regresión completa, limpieza, documentación y firma |

### Pista A · Flujos de clase

- fase 1: registro, confirmación, clase, lista, cierre, certificado;
- fase 2: publicar, postular, aceptar, crear clase;
- concurrencia y estados.

### Pista B · Anuncios y comunicación

- fase 3: crear, publicar, pausar, archivar;
- banda y detalle;
- correo real;
- móvil y accesibilidad.

Las dos pistas no deben tocar los mismos archivos a la vez. La pista A no modifica anuncios; la pista B no modifica clases ni certificados.

## 6. Matriz de pruebas

### Roles

- docente independiente;
- docente institucional;
- agente;
- secretaría de institución;
- secretaría de la CACE;
- presidencia de la CACE.

### Rutas mínimas

| Ruta | Qué comprobar |
|---|---|
| `/login` | Acceso y error de credenciales |
| `/panel/docente-solitario` | Docente independiente |
| `/panel/docente` | Docente institucional |
| `/buscar-par` | Tablero y filtros |
| `/buscar-par/nueva` | Formulario sin pantalla en blanco |
| `/buscar-par/mias` | Publicaciones propias |
| `/anuncios` | Anuncios visibles |
| `/panel` | CACE con la banda debajo de la cabecera |
| `/panel/cace/anuncios` | Crear y publicar |
| `/clases/nueva` | Clase solitaria |
| `/unirse/:token` | Invitación privada |

### Navegador

- escritorio: 1366 × 900;
- tableta: 768 × 1024;
- móvil: 390 × 844;
- sin desbordamiento horizontal;
- consola sin errores;
- botones y campos alcanzables con teclado.

### Correo

Probar con un buzón real:

1. confirmación de alta;
2. invitación a un docente;
3. aviso de postulación;
4. aceptación de postulación;
5. certificado al alumno, si aplica;
6. recuperación de contraseña.

Si no hay SMTP, **la fase no se cierra completa**: queda como “cerrada con correo pendiente”, y eso debe aprobarlo quien reciba la entrega.

## 7. Comandos de comprobación

Usar la base de pruebas, nunca la de producción.

```bash
cd backend

# Unitarias
npm test -- --runInBand

# Compilación y lint
npx tsc -p tsconfig.json --noEmit
npm run lint:ci
npx nest build

# E2E contra la base de pruebas
# TEST_DATABASE_URL=postgresql://postgres:root@localhost:5432/clasesconjuntasbd_test?schema=public
node node_modules/jest/bin/jest.js --config ./test/jest-e2e.json --runInBand
```

```bash
cd frontend

npx tsc -p tsconfig.app.json --noEmit
npx ngc -p tsconfig.app.json --noEmit
npm run lint:ci
npx ng test --watch=false
npx ng build
```

No se levanta el puerto **3001**. La aplicación se revisa en `:3000`.

## 8. Criterios para firmar cada fase

### Fase 1

- [ ] registro con correo real;
- [ ] confirmación desde el buzón;
- [ ] clase creada y publicada;
- [ ] enlace privado aceptado por otra cuenta;
- [ ] lista cargada;
- [ ] clase cerrada;
- [ ] certificado emitido con sello CACE;
- [ ] móvil revisado;
- [ ] sin P0/P1.

### Fase 2

- [ ] formulario abre;
- [ ] publicación se crea y aparece en el tablero;
- [ ] segunda cuenta se postula;
- [ ] aceptación crea la clase;
- [ ] rechazo y retiro no crean clase;
- [ ] publicación llena o cerrada sale del tablero;
- [ ] permisos de agente y no autenticado;
- [ ] móvil revisado;
- [ ] sin P0/P1.

### Fase 3

- [ ] presidencia crea;
- [ ] secretaría crea;
- [ ] publicar;
- [ ] ver en el inicio;
- [ ] rotación de 6 segundos;
- [ ] no aparece en secciones internas;
- [ ] detalle expandible;
- [ ] pausar y archivar;
- [ ] permisos ajenos a la CACE;
- [ ] móvil revisado;
- [ ] sin P0/P1.

## 9. Limpieza de datos

Antes de firmar:

- revisar publicaciones de prueba;
- revisar anuncios de prueba;
- revisar cuentas de docente creadas para QA;
- revisar imágenes subidas;
- revisar clases y certificados de prueba;
- conservar los datos de demostración que sí se quieran enseñar;
- no borrar datos reales;
- no tocar el respaldo bueno.

Toda eliminación debe ser de registros identificados como prueba, con su nombre o identificador anotado.

## 10. Documentación de cierre

Actualizar:

- [`fase-1-docente-solitario.md`](fase-1-docente-solitario.md);
- [`fase-2-convocatorias-clase-espejo.md`](fase-2-convocatorias-clase-espejo.md);
- [`fase-2-implementacion.md`](fase-2-implementacion.md);
- [`fase-3-tablon-anuncios.md`](fase-3-tablon-anuncios.md);
- [`fase-3-anuncios-implementacion.md`](fase-3-anuncios-implementacion.md);
- [`INDICE.md`](../INDICE.md).

Cada documento debe indicar:

- estado real;
- qué se comprobó;
- qué no se comprobó;
- fecha;
- responsable.

## 11. Acta de cierre

| Fase | Responsable | Fecha | Evidencia | Estado |
|---|---|---|---|---|
| Fase 1 |  |  |  | Pendiente |
| Fase 2 |  |  |  | Pendiente |
| Fase 3 |  |  |  | Pendiente |
| Transversal |  |  |  | Pendiente |

Una fase solo pasa a `Cerrada` cuando la persona responsable firma la fila.

## 12. Después del cierre

1. Etiquetar la versión.
2. Guardar las notas de entrega.
3. Asegurar el respaldo.
4. Abrir la fase 4 con la guía [`fase-4-mas-de-dos-docentes.md`](fase-4-mas-de-dos-docentes.md).
5. No empezar a modificar clases para la fase 4 hasta que la fase 1 y la fase 2 estén firmadas.

La fase 4 puede diseñarse en paralelo, pero **no implementarse** mientras se está cerrando la aceptación de clases de la fase 2: ambas tocan la creación de proyectos y participantes.

## 13. Regla final

No se cierra una fase porque “ya se ve bien”.

Se cierra cuando:

- el flujo principal funciona;
- los casos negativos responden con el error correcto;
- el correo real funciona o la limitación está aprobada;
- el móvil se revisó;
- no quedan datos de prueba;
- la documentación coincide con la realidad;
- alguien firma.
