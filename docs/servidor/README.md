# Servidor de producción — Contabo

> ## ⚠️ Esto NO es documentación del proyecto
>
> Todo lo que hay en esta carpeta describe **una máquina concreta**: el VPS de Contabo
> donde corre Clases Espejo. No describe cómo funciona la aplicación, ni qué código
> hay que escribir, ni en qué estado está el proyecto.
>
> **Si estás trabajando en el código, cierra esta carpeta.** Nada de aquí te sirve para
> decidir qué implementar. Lo único que te puede pasar es confundir el estado de una
> instalación con el estado del desarrollo.
>
> Los datos de esta carpeta envejecen solos: son mediciones de un momento, no verdades
> permanentes. Cada documento lleva su fecha. Si algo no tiene fecha, no lo creas.

---

## Por qué está separada

Una guía de operación del servidor llegó a vivir en `docs/guias/`, junto a la
documentación de uso del producto. Otras instancias y asistentes que trabajan en el
proyecto la leyeron como si fuera documentación del proyecto y se hicieron una idea
equivocada del estado real: la guía describía dos instancias cuando el servidor tenía
tres, y hablaba de una publicación que ya había ocurrido. El resultado fue trabajo hecho
sobre premisas falsas.

De ahí la separación: **el servidor se documenta aquí y solo aquí**, y se marca de forma
explícita para que nadie lo confunda con el proyecto.

---

## Qué hay dentro

| Archivo | Qué es | Vigencia |
|---|---|---|
| [`operacion-tres-instancias.md`](operacion-tres-instancias.md) | **La guía de operación vigente.** Las tres instancias, Nginx y TLS, respaldos, actualización y reversión, con datos medidos el 9-nov-2026 | **Vigente** |
| [`guia-de-despliegue.md`](guia-de-despliegue.md) | Puesta en marcha desde un Ubuntu recién instalado: Node, PostgreSQL, base, `.env`, migraciones, systemd, Nginx, HTTPS, cortafuegos | Vigente para montar un servidor nuevo |
| [`respaldo-y-restauracion.md`](respaldo-y-restauracion.md) | Respaldo de la base y restauración | Vigente, con matices: la guía de operación corrige la trampa de permisos |
| [`blue-green-despliegue.md`](blue-green-despliegue.md) | Documento **histórico**: describe dos instancias (BLUE y GREEN). Ya no refleja el servidor | **Obsoleto — no seguir** |
| [`informe-despliegue-2026-11-03.md`](informe-despliegue-2026-11-03.md) | Informe del despliegue del 3-nov | Histórico |
| [`verificar-servidor.sh`](verificar-servidor.sh) | Script de **solo lectura** que inventaría el servidor. Se ejecuta en el servidor, no en tu equipo | Herramienta |

Antes de ejecutar cualquier cosa de esta carpeta, mira la fecha del documento. Las tres
instancias actuales no existían hace una semana.

---

## Reglas de esta carpeta

1. **Solo se escribe con mediciones.** Un dato del servidor entra aquí después de haberlo
   leído de la máquina, no de otro informe. Si no se midió, se dice «sin verificar».
2. **Todo lleva fecha.** Sin fecha no se puede saber si sigue siendo cierto.
3. **No se copian credenciales, claves ni la dirección del servidor.** La IP aparece como
   `<IP_DEL_SERVIDOR>`. Los valores reales viven en el `.env` del servidor y en las notas
   locales de quien administra.
4. **Nada de esta carpeta se importa al desarrollo.** Ni constantes, ni rutas, ni nombres
   de base de datos.

---

## Rutas antiguas

Los documentos históricos de [`../descarte/`](../descarte/),
[`../tesis/`](../tesis/) y [`../informes/`](../informes/) pueden seguir citando estas
guías en sus ubicaciones anteriores (`docs/guias/`). Son registros de lo que había en su
momento y **no se reescriben** para que no pierdan su valor histórico. Se leen sabiendo
que la ruta ya no existe.

---

## Cómo actualizar esta carpeta

```bash
# En el servidor. Solo lectura: no modifica nada.
sudo bash verificar-servidor.sh --dominio <IP_DEL_SERVIDOR> | tee ~/verificacion-$(date +%F).txt
```

Después se contrasta la salida con `operacion-tres-instancias.md` y se corrigen las
diferencias **con la fecha actualizada**. Una guía de operación desactualizada es más
peligrosa que no tener guía: da instrucciones con apariencia de autoridad.
