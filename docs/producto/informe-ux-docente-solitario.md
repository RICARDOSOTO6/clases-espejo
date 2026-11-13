# Informe de experiencia · docente sin institución

**Fecha:** 13 de noviembre de 2026  
**Alcance:** revisión de uso real con una cuenta de docente independiente. No se modificó código.  
**Cuenta:** `solo.prueba.a@clasesespejo.mx`  
**Navegador:** Chrome headless, escritorio 1366 × 1400 y móvil 390 × 844.  
**Servidor:** `http://localhost:3000`

## 1. Resumen ejecutivo

El panel único ya existe y el docente sin institución puede llegar a las tres
tareas principales: crear una clase, buscar par y pedir colaboración. La
planificación también es la misma: `/proyectos/:id` abre con las herramientas
completas tanto en una clase entre dos docentes independientes como en una clase
mixta con institución.

La experiencia todavía no se siente como la de un **docente independiente**. El
panel conserva información, entradas de menú y secciones propias del docente
institucional, y la planificación presenta a las instituciones técnicas ocultas
como si fueran instituciones participantes. El segundo problema es el más grave:
contradice la promesa de que la institución es opcional y puede hacer que el
docente crea que sigue atado a una institución.

La creación de clase desde la interfaz funcionó. El formulario de solicitud a una
institución funcionó y devolvió un error claro al repetir el mismo destino en 24
horas. La solicitud a un docente concreto sigue siendo poco usable porque exige
su **número interno de usuario**.

## 2. Cómo se probó

| Paso | Qué se hizo | Resultado |
|---|---|---|
| Registro | Se abrió `/docente-solitario/registro`, se llenó y se envió el formulario | La cuenta se creó y la aplicación volvió al acceso con el mensaje de confirmación por correo. No se recibió el correo. |
| Panel | Se abrió `/panel` con la cuenta independiente | Se ven las acciones nuevas, pero también el panel institucional. |
| Crear clase | Se llenó `/clases/nueva` y se creó un borrador desde la interfaz | Se creó la clase y se abrió su pantalla de borrador. |
| Buscar par | Se abrió `/buscar-par` con y sin filtros | El tablero y su estado vacío cargan; no había publicaciones. |
| Solicitar colaboración | Se abrió `/solicitudes` y se intentó enviar a una institución | El formulario funciona; el servidor respondió que ya había una solicitud al mismo destino en 24 horas. |
| Planificar sin institución | Se creó una clase entre dos docentes independientes y se abrió `/proyectos/32` | Las herramientas de planificación cargan completas. |
| Planificar con institución | Se creó una clase entre una docente independiente y una docente institucional y se abrió `/proyectos/33` | Las herramientas cargan completas y se distinguen los roles. |
| Navegación entre pantallas | Panel, buscar par, solicitudes, clase y proyecto | Los enlaces principales llegan a su pantalla; no se encontró un enlace muerto. |
| Móvil | Panel, solicitudes y proyecto mixto a 390 px | No hay desbordamiento horizontal visible, pero el anuncio y el encabezado del proyecto se ven mal. |

## 3. Capturas

Las capturas están en
[`capturas-fase-5/`](capturas-fase-5/). Las principales:

> Nota: los títulos de las clases de prueba se cargaron desde un script con un
> carácter mal codificado (`Matem�ticas`). Es un defecto de los datos de prueba,
> no de la aplicación.

### Panel de inicio

![Panel del docente independiente](capturas-fase-5/01-panel-escritorio.png)

### Registro

![Registro de docente independiente](capturas-fase-5/02-registro-escritorio.png)

### Crear clase

![Formulario de nueva clase](capturas-fase-5/03-nueva-clase-escritorio.png)

### Buscar par

![Tablero de buscar par](capturas-fase-5/05-buscar-par-escritorio.png)

### Solicitudes directas

![Bandeja de solicitudes](capturas-fase-5/06-solicitudes-escritorio.png)

### Planificación entre dos docentes independientes

![Planificación solo con docentes independientes](capturas-fase-5/07-planificacion-solo-escritorio.png)

### Planificación mixta

![Planificación con una institución](capturas-fase-5/08-planificacion-mixta-escritorio.png)

### Móvil

![Panel en móvil](capturas-fase-5/09-panel-movil.png)

![Solicitudes en móvil](capturas-fase-5/10-solicitudes-movil.png)

![Planificación mixta en móvil](capturas-fase-5/11-planificacion-mixta-movil.png)

## 4. Recorrido y hallazgos

### 4.1 Registro

**Lo que funciona**

- La propuesta se entiende desde el primer párrafo: «Sin institución y sin
  aprobación previa».
- El formulario no pide documento y explica por qué.
- «Materia o área principal» y «Especialidad» son texto libre, no listas cerradas.
  Esto evita el problema de los programas educativos incompletos.
- El mensaje posterior al alta explica que hay que confirmar el correo.
- La pantalla es clara y está bien jerarquizada en escritorio.

**Hallazgos**

| Prioridad | Hallazgo | Impacto |
|---|---|---|
| P0 | El alta queda bloqueada hasta confirmar el correo y en este entorno no se recibió ningún correo. | Un docente nuevo no puede entrar. Es un bloqueo operativo, no solo visual. |
| P1 | No hay marcas de campos obligatorios; el usuario descubre qué falta al enviar. | Aumenta el ensayo y error en un formulario largo. |
| P2 | El país se elige en una lista nativa muy larga, sin búsqueda. | En móvil es incómodo. |
| P2 | La pantalla no muestra un resumen de lo que sigue después de crear la cuenta. | El usuario no sabe si ya terminó o si debe esperar el correo. |

### 4.2 Panel del docente

**Lo que funciona**

- El botón **Nueva clase** está visible y lleva al formulario correcto.
- El botón **Solicitar colaboración** lleva a `/solicitudes`.
- La identidad visual y el anuncio de la CACE se mantienen.
- La cuenta se reconoce como docente y el país se muestra con bandera.

**Hallazgos**

| Prioridad | Hallazgo | Impacto |
|---|---|---|
| P1 | El badge dice **Docente**, no **Docente independiente**. | El usuario no ve confirmada su condición; puede pensar que sigue en el flujo institucional. |
| P1 | Las métricas **Solicitudes, Pendientes, Aprobadas e Instituciones** son del panel institucional. | Un docente sin institución ve «4 Instituciones» y métricas que no puede usar. |
| P1 | El menú muestra **Mis solicitudes** y **Solicitudes** como dos entradas distintas. | Dos nombres casi iguales para conceptos distintos: solicitudes institucionales y solicitudes directas. |
| P1 | El panel conserva **Mis clases espejo** y una sección de recordatorios con lenguaje institucional. | El docente independiente no sabe qué parte del panel le corresponde. |
| P2 | El anuncio de la CACE ocupa la primera pantalla antes del saludo y las acciones. | En móvil empuja las acciones útiles hacia abajo. |
| P2 | La sección **Comunidad CACE** es muy larga y aparece antes de terminar las tareas del docente. | Aumenta el desplazamiento y diluye el foco. |

### 4.3 Crear una clase

**Lo que funciona**

- El formulario explica que el borrador no lo ve nadie y que el enlace privado se
  genera al publicar.
- Los campos principales están agrupados: datos, fechas, sesiones.
- Se puede elegir cupo de 2, 3 o 4 docentes, coherente con la fase 4.
- La creación desde la interfaz funcionó y llevó al estado de borrador.
- El estado de borrador dice cuántos docentes faltan.

**Hallazgos**

| Prioridad | Hallazgo | Impacto |
|---|---|---|
| P1 | El formulario es largo y no tiene marcas de obligatorio ni un resumen de progreso. | Es fácil perder qué falta, sobre todo con sesiones. |
| P1 | La fecha y hora de la sesión no explican con claridad la zona horaria en el formulario. | El docente puede dudar si la hora se guarda en su hora local. |
| P2 | «Alumnos aproximados» aparece con `0` por defecto. | Un cero puede parecer un dato válido y no una ausencia. |
| P2 | El botón **Quitar** de la sesión está visible sin confirmación. | Se puede borrar una sesión por accidente. |

### 4.4 Buscar par

**Lo que funciona**

- La explicación de privacidad es clara: no se publican correos ni teléfonos.
- Los filtros se entienden: texto, país, nivel, modalidad, fechas y orden.
- El estado vacío es visible y ofrece publicar una clase.
- El botón **Publicar una clase** aparece en la cabecera y en el estado vacío.

**Hallazgos**

| Prioridad | Hallazgo | Impacto |
|---|---|---|
| P2 | Sin filtros, el estado vacío dice «No hay clases con esos filtros». | Suena a que el usuario aplicó filtros cuando no lo hizo. |
| P2 | Hay dos botones **Publicar una clase** muy próximos. | No es grave, pero compite consigo mismo. |
| P2 | No se explica si el tablero muestra solo clases públicas o también las de la propia institución. | El alcance no queda claro para un docente independiente. |

### 4.5 Solicitar colaboración

**Lo que funciona**

- La pantalla explica la diferencia entre pedir a una institución y pedir a un
  docente.
- La bandeja separa **Recibidas**, **Asignadas a mí** y **Enviadas**.
- El aviso de privacidad está presente: nadie ve datos de contacto.
- El intento de enviar a la misma institución en 24 horas devolvió un mensaje
  comprensible y no creó un duplicado.

**Hallazgos**

| Prioridad | Hallazgo | Impacto |
|---|---|---|
| P0 | Para pedir a un docente concreto hay que escribir su **número de usuario**. | El docente normalmente no lo conoce. El flujo queda bloqueado en la práctica. |
| P1 | No hay buscador de docentes ni selector por institución/materia. | La opción «A un docente» no es usable sin conocer un identificador interno. |
| P1 | No hay marcas de campos obligatorios; el botón se puede pulsar con el formulario vacío. | El usuario no sabe qué falta hasta que intenta enviar. |
| P2 | El formulario y la bandeja comparten la misma pantalla y compiten por la atención. | En móvil hay que recorrer un formulario muy largo antes de ver la bandeja. |
| P2 | El selector de institución es nativo y no permite buscar. | Con muchas instituciones será incómodo. |

### 4.6 Planificación sin institución

**Lo que funciona**

- `/proyectos/32` abre para una clase entre dos docentes independientes.
- Se ven las mismas herramientas que en una clase con institución: datos,
  docentes, alumnos, chat, calendario y cierre.
- Los docentes se identifican como **Docente independiente**.
- El objetivo, las fechas, las sesiones y los participantes están visibles.
- **Volver al panel** funciona.

**Hallazgos**

| Prioridad | Hallazgo | Impacto |
|---|---|---|
| P1 | La sección **Instituciones participantes** dice «2 institución(es)» y muestra a los docentes independientes como instituciones. | Contradice el modelo de institución opcional y expone las instituciones técnicas internas. |
| P1 | Aparece **Invitar otra institución** en una clase que solo tiene docentes independientes. | Ofrece una acción que no corresponde al contexto. |
| P2 | La entrada **Inicio** del menú sigue activa dentro del proyecto. | No se sabe si el proyecto es una sección distinta o parte de Inicio. |
| P2 | El panel derecho de alumnos tiene un bloque de instrucciones muy extenso antes de la zona de carga. | Aumenta la carga cognitiva. |

### 4.7 Planificación mixta

**Lo que funciona**

- `/proyectos/33` muestra correctamente a la docente independiente y a la
  institución real.
- La institución aparece en el encabezado y en **Docentes participantes**.
- Las herramientas de planificación son las mismas.
- La docente institucional se identifica con su institución real.

**Hallazgos**

| Prioridad | Hallazgo | Impacto |
|---|---|---|
| P1 | **Instituciones participantes** sigue contando la institución técnica de la docente independiente. | La cifra no coincide con las instituciones reales. |
| P1 | La lista mezcla una institución real con una fila etiquetada «Docente independiente». | Es confuso y puede parecer que la docente independiente pertenece a una institución. |
| P2 | En móvil, el encabezado «Docente independiente · Ana… → Instituto…» se parte en varias líneas y compite con las tarjetas de datos. | La relación entre las partes se entiende con esfuerzo. |

### 4.8 Navegación entre pantallas

| Desde | Hacia | Resultado |
|---|---|---|
| Panel | Nueva clase | Correcto. |
| Panel | Solicitar colaboración | Correcto. |
| Panel | Buscar par | Correcto. |
| Panel | Solicitudes | Correcto. |
| Buscar par | Publicar una clase | Correcto. |
| Proyecto | Volver al panel | Correcto. |
| Menú | Mis solicitudes / Solicitudes | Ambas llevan a destinos distintos, pero los nombres no lo explican. |
| Proyecto | Inicio | El menú marca Inicio; no hay una entrada propia de proyecto. |

No se encontró un enlace muerto en el recorrido. El problema es de **claridad**,
no de rutas.

## 5. Experiencia visual

### Escritorio

La interfaz mantiene una identidad coherente: barra superior, menú lateral,
tarjetas blancas y acento morado. La jerarquía de títulos y botones es buena. Los
formularios son legibles y los estados vacíos están bien construidos.

Los problemas visuales son de **pertenencia**: el panel independiente sigue
pareciendo el panel institucional, con métricas, secciones y etiquetas que no
corresponden. La planificación es la pantalla más lograda, salvo la sección de
instituciones.

### Móvil

- El formulario de solicitudes se apila correctamente y no se sale del ancho.
- El panel sí presenta un problema serio: la imagen del anuncio de la CACE se
  recorta y ocupa casi toda la primera pantalla; el texto «CERTIFICADO
  PARTICIPACIÓN» aparece cortado.
- El anuncio empuja el saludo y las acciones **Nueva clase** y **Solicitar
  colaboración** hacia abajo.
- El encabezado del proyecto mixto se parte en columnas estrechas y se lee con
  esfuerzo.
- El menú lateral se sustituye por el botón de hamburguesa; funciona, pero no se
  probó la apertura del panel con teclado.

## 6. Prioridades recomendadas

### P0 · Antes de considerar cerrada la experiencia

1. **Permitir elegir un docente sin conocer su número interno.** Agregar un
   buscador o un selector por nombre, institución y materia. Si no se puede
   exponer el directorio, al menos permitir solicitar a una institución y que
   ella asigne.
2. **Resolver la confirmación de correo del registro.** Sin correo real, el
   docente nuevo no puede entrar. Debe existir un mecanismo verificable o un
   aviso operativo claro.

### P1 · Para que el docente independiente se sienta independiente

1. Cambiar el badge a **Docente independiente**.
2. Ocultar o reetiquetar las métricas institucionales del panel.
3. Unificar **Mis solicitudes** y **Solicitudes** en una entrada clara, o
   renombrarlas para distinguir «solicitudes institucionales» de «solicitudes
   directas».
4. Excluir las instituciones técnicas de **Instituciones participantes** y contar
   solo instituciones reales.
5. Ocultar **Invitar otra institución** cuando la clase no tenga instituciones o
   ya esté completa.
6. Corregir el anuncio en móvil: imagen contenida, altura limitada y texto
   prioritario.
7. Marcar campos obligatorios y mostrar errores junto a cada campo.

### P2 · Pulido

- Cambiar el estado vacío de Buscar par cuando no hay filtros.
- Evitar el doble botón de publicación.
- Explicar la zona horaria de las sesiones.
- Quitar el `0` por defecto de alumnos aproximados.
- Revisar el foco y la navegación con teclado.
- Reducir el texto de instrucciones del bloque de alumnos en planificación.

## 7. Lo que no se pudo comprobar

- **Correo de confirmación:** no se recibió; el alta quedó creada pero sin
  confirmar. No se probó el enlace de confirmación.
- **Solicitud nueva a una institución:** el destino ya tenía una solicitud en las
  últimas 24 horas; se comprobó el mensaje de rechazo, no la creación de una
  solicitud nueva.
- **Solicitud a un docente concreto:** no se completó porque exige el número
  interno.
- **Flujo de agente institucional:** fuera del alcance de esta revisión.
- **Accesibilidad completa:** solo se revisó visualmente; no se hizo una auditoría
  formal con lector de pantalla.
- **Cupo de 3 o 4:** la clase de prueba se creó con dos docentes; no se probó una
  planificación con tres o cuatro.

## 8. Conclusión

El docente sin institución **ya puede recorrer el producto**: registro, panel,
creación de clase, búsqueda de par, solicitud de colaboración y planificación. La
fase 5 cumple el objetivo funcional de que la institución no sea un requisito.

Lo que falta es que el producto **se lo comunique**. Hoy el docente independiente
entra por la misma puerta, pero encuentra señales del panel institucional y una
sección de instituciones que presenta como participantes a instituciones técnicas
ocultas. Eso genera la sensación de que la institución sigue siendo obligatoria.

La corrección de mayor impacto no es visual: es **permitir solicitar colaboración
a un docente sin conocer un identificador interno**. Después de eso, limpiar el
panel y la sección de instituciones haría que la experiencia se sintiera tan
simple como el modelo que se diseñó.
