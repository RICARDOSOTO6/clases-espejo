# Fase 7 · Buscar par como directorio de docentes

**Estado:** implementado y verificado el 17 de noviembre de 2026  
**Depende de:** fase 6 (red, directorio y solicitudes dirigidas)

## Qué cambió

`/buscar-par` deja de ser un tablero para publicar clases y pasa a ser un
**directorio de docentes**.

La pantalla ahora:

- muestra a los docentes activos en tarjetas;
- deja buscar por nombre, materia o institución;
- muestra la afinidad como sugerencia, no como filtro;
- permite elegir a una persona y abrir una **solicitud dirigida**;
- reutiliza el formulario de `/solicitudes`, sin crear un segundo sistema;
- no publica correos ni teléfonos.

## Lo que se retiró de la experiencia

- El botón **Publicar una clase**.
- La entrada **Mis publicaciones**.
- El formulario de publicación desde Buscar par.
- Las tarjetas de clases publicadas en esa pantalla.

Las rutas antiguas se conservan como redirección:

```text
/buscar-par/nueva  → /buscar-par
/buscar-par/mias   → /buscar-par
```

El backend de convocatorias y los datos históricos no se borraron. Las clases
antiguas siguen teniendo su detalle por URL, pero ya no hay una vía nueva para
publicarlas desde Buscar par.

## Flujo de la tarjeta

```text
Buscar par
  → tarjeta de docente
  → Solicitar colaboración
  → /solicitudes?docente=…&nombre=…
  → formulario con el destino ya elegido
  → enviar solicitud
```

No se crea ninguna solicitud desde la tarjeta. La tarjeta solo elige el
destinatario.

## Implementación

| Pieza | Cambio |
|---|---|
| `DirectorioDocentesComponent` | Nueva pantalla de tarjetas, filtros y paginación. |
| `DirectorioService` | Se reutiliza el endpoint existente `/docentes/directorio`. |
| `app.routes.ts` | `/buscar-par` apunta al directorio; las rutas de publicación redirigen. |
| `SolicitudesColaboracionComponent` | Lee `docente`, `nombre`, `tipo` e `institucion` de la URL y precarga el destinatario. |
| Formulario | No se duplica: sigue siendo el mismo de solicitudes. |

## Verificación

| Qué | Resultado |
|---|---|
| Frontend: `tsc`, `ngc`, lint y build | limpios |
| Frontend: pruebas | **58 pruebas**, 14 archivos |
| Backend: lint y build | limpios |
| Backend: suite completa | **283 pruebas**, 40 archivos |
| Directorio API | Responde con docentes activos y sin datos de contacto |
| Rutas antiguas | Redirigen a `/buscar-par` |

No se modificó el modelo de datos ni se borraron clases históricas.

## Limitaciones

- No hay todavía una pantalla de perfil público ampliada; la tarjeta muestra
  nombre, pertenencia, materias y afinidad.
- Las publicaciones históricas conservan su detalle, pero no se ofrece el flujo
  de publicación desde Buscar par.
- El mercado de propuestas sigue fuera de esta fase.
