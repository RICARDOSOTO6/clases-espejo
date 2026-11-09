# Operación del servidor — las tres instancias

> **Última medición:** 9 de noviembre de 2026, 09:34 (hora de México).
> **Cómo se obtuvo:** ejecutando [`scripts/verificar-servidor.sh`](../../scripts/verificar-servidor.sh)
> en el servidor, no leyendo informes anteriores.
> **Reemplaza a** [`blue-green-despliegue.md`](blue-green-despliegue.md), que describe
> un mundo de dos instancias y ya no corresponde al servidor.
>
> Todo lo que sigue está medido salvo lo marcado como **pendiente** o **sin verificar**.
> Si algo cambia en el servidor, cambia esta tabla o la guía deja de servir.

---

## 1. Arquitectura real

| | BLUE | GREEN | GREEN-RELEASE |
|---|---|---|---|
| Papel | Reserva histórica | Laboratorio | **Producción** |
| Directorio | `/opt/clasesespejo` | `/opt/clasesespejo-green` | `/opt/clasesespejo-green-release` |
| Servicio | `clasesespejo.service` | `clasesespejo-green.service` | `clasesespejo-green-release.service` |
| Puerto | 3000 | 3001 | **3002** |
| Base de datos | `clasesconjuntas` | `clasesconjuntas_bluegreen_test_20261104_1458` | `clasesconjuntas_produccion` |
| Git | `8ad5c04` (30-oct) | **no es un repositorio** | `fbea9d0` (5-nov) |
| Migraciones aplicadas | 39 | 41 | **41** |
| Arranque automático | `enabled` | **`disabled`** | `enabled` |
| Uploads (medido) | 116 KB | 116 KB (3 archivos) | 732 KB (4 archivos) |

Los tres procesos escuchan **solo en `127.0.0.1`**, comprobado con `ss -tlnp`. No hay
ningún backend expuesto a Internet. Esa restricción **no está en el repositorio**: se
aplica con un parche local en `backend/src/main.ts` de cada instancia. Si un despliegue
reemplaza ese archivo, los backends pasan a escuchar en todas las interfaces y solo UFW
queda como barrera.

Existen además dos bases heredadas de las pruebas, que no pertenecen a ninguna instancia:

- `clasesconjuntas_restauracion_20261104_150652`
- `clasesconjuntas_restore_verificacion_20261106` (dueño `postgres`)

---

## 2. Nginx y TLS

- Nginx sirve **por dirección IP, no por dominio**: `server_name <IP_DEL_SERVIDOR>`.
- El tráfico público va a `proxy_pass http://127.0.0.1:3002` (GREEN-RELEASE).
- Certificado: Let's Encrypt, emitido **para la IP**, en
  `/etc/letsencrypt/live/<IP_DEL_SERVIDOR>-prod/fullchain.pem`.
- **Validez de 6 días.** No es un error de configuración: es el perfil de vida corta de
  Let's Encrypt para direcciones IP. La renovación es automática mediante
  `snap.certbot.renew.timer`, que corre dos veces al día.
- El 9-nov se comprobó con `certbot renew --dry-run`: ambas renovaciones simuladas pasan.
- Existe un certificado residual `TEST_CERT` (sin `-prod`) que no usa Nginx y que se
  renueva dos veces al día sin servir para nada. **Pendiente:** eliminarlo.

Verificación periódica:

```bash
systemctl list-timers --all | grep -i certbot
curl -sS -o /dev/null -w '%{http_code} %{ssl_verify_result}\n' https://<IP_DEL_SERVIDOR>/health
```

`ssl_verify_result=0` significa certificado válido y de confianza. Un `200` obtenido con
`curl -k` no demuestra nada sobre el certificado.

---

## 3. Respaldos

### 3.1 Cómo funciona

`clasesespejo-respaldo.timer` dispara `clasesespejo-respaldo.service` a diario sobre las
02:15. El servicio es `oneshot`, corre como el usuario `clasesespejo` y ejecuta el script
del **checkout de producción**:

```ini
[Service]
WorkingDirectory=/opt/clasesespejo-green-release/backend
ExecStart=
ExecStart=/opt/clasesespejo-green-release/backend/scripts/respaldo-cron.sh
EnvironmentFile=
```

Las tres líneas que importan:

1. **`WorkingDirectory`** determina de dónde salen los `uploads` (por ruta).
2. **`EnvironmentFile=` vacío** es obligatorio. Sin él, systemd inyecta el `.env` de
   BLUE y `dotenv` **no sobrescribe** variables ya presentes: el resultado es un respaldo
   con los archivos de producción y la base de BLUE. Ocurrió el 9-nov a las 10:15.
3. **El script debe tener permiso de ejecución.** Sin `chmod +x` el servicio falla con
   `status=203/EXEC`. En el repositorio ya está en `100755`; en el servidor se corrigió
   el 9-nov.

Cada respaldo deja `base.dump`, `uploads.tar.gz` y un `respaldo.json` con el nombre de la
base respaldada.

### 3.2 Verificación obligatoria

**El código de salida no prueba nada.** Dos veces el 9-nov el servicio terminó con
`status=0/SUCCESS` habiendo respaldado la base equivocada. La única comprobación válida
es leer el artefacto:

```bash
cat "$(ls -dt /var/backups/clasesespejo/2026-* | head -1)/respaldo.json"
```

Debe decir:

```json
"base": "clasesconjuntas_produccion"
```

Si dice `clasesconjuntas`, el respaldo es de BLUE y **no sirve como respaldo de
producción**. El `tamanoBase` de la base de BLUE ronda los 181.868 bytes; el de
producción, los 183.000. No es un criterio fiable por sí solo: el campo `base` sí lo es.

### 3.3 Restauración — la trampa de permisos

Los respaldos viven en `/var/backups/clasesespejo`, con permisos `750` y dueño
`clasesespejo`. **El usuario `postgres` no puede leerlos ni atravesar la carpeta.** Por eso
`pg_restore` como `postgres` falla con `Permission denied`.

La solución es que sea **root** quien abra el archivo y lo entregue por la entrada estándar:

```bash
DUMP=/var/backups/clasesespejo/<carpeta>/base-produccion.dump
PRUEBA=clasesconjuntas_restore_prueba_$(date +%Y%m%d_%H%M%S)

sudo -u postgres createdb -O clasesespejo "$PRUEBA"
sudo -u postgres pg_restore --exit-on-error --no-owner --no-privileges \
  --role=clasesespejo -d "$PRUEBA" < "$DUMP"

sudo -u postgres psql -d "$PRUEBA" -tAc \
  "SELECT 'tablas='||count(*) FROM information_schema.tables
   WHERE table_schema='public' AND table_type='BASE TABLE';"

sudo -u postgres dropdb "$PRUEBA"
```

Esperado: **43 tablas** y los conteos `AGENTE_INTERNACIONALIZACION=1`,
`CONFIGURACION_CACE=1`, `INSTITUCION=1`, `INVITACION_AGENTE=2`, `MIEMBRO_CACE=1`,
`USUARIO=2`, `CERTIFICADO=0`.

No aflojar los permisos del directorio para «arreglar» esto: expone credenciales de
producción en disco de forma innecesaria.

### 3.4 Estado

- Respaldo manual de producción del **9-nov 09:50**, restaurado con éxito en base
  temporal: **verificado**.
- Respaldo automático del **9-nov 10:21**: apunta ya a `clasesconjuntas_produccion`.
- **Pendiente:** copia externa. Todo lo anterior vive en el mismo disco que los datos: si
  se pierde el VPS, se pierden ambos. La copia a OneDrive llegaba, según el informe del
  3-nov, hasta el 4-nov, y su restauración no está demostrada.
- **Disco dedicado:** considerar que un respaldo en la misma partición no protege de un
  fallo de disco ni de un borrado accidental.

---

## 4. Actualización de la próxima versión

El flujo previsto, con lo que hoy se sabe:

1. **Respaldar** producción y **verificar** el campo `base` del `respaldo.json`.
2. Probar en GREEN. Ojo: GREEN **no es un repositorio git**, así que no se puede
   actualizar con `git pull`; hay que sincronizar el código a mano o recrear el checkout.
3. Revisar las migraciones de Prisma nuevas. Las migraciones **no son reversibles por
   Nginx**: volver el tráfico no deshace un cambio de esquema.
4. Publicar: cambiar `proxy_pass` al puerto que corresponda, `nginx -t`,
   `systemctl reload nginx`.
5. Verificar: `/health` en local, HTTPS con validación de certificado, y una sesión real.
6. Conservar la instancia anterior sin tocar.

**Base de pruebas:** la que tiene hoy GREEN es una foto del 4 de noviembre y no refleja
el estado local. Antes de probar la próxima versión hay que **crear en el servidor una
base de pruebas a partir de la base local** (`ClasesconjuntasBD`, según la guía del
proyecto) y apuntar GREEN a ella. Probar contra la foto vieja valida el código nuevo
sobre datos que ya no son los del desarrollo, y las diferencias aparecen tarde, en
producción, que es el peor sitio donde aparecen.

**Antes de la primera actualización hay que resolver los parches locales**, porque el
próximo `git pull` chocará con ellos:

- `backend/src/main.ts` — escucha restringida a `127.0.0.1` (seguridad).
- `backend/package.json` — `allowScripts` (instalación de Prisma y bcrypt).

Ninguno de los dos está en el repositorio. Conviene que escuchen en `process.env.HOST` y
que la configuración de scripts se versione, para que el servidor sea un clon limpio.

---

## 5. Reversión: qué significa de verdad

Volver el tráfico a BLUE es cuestión de minutos, pero **no es volver a la versión
anterior de la misma aplicación**:

- BLUE corre código del 30 de octubre; producción, del 5 de noviembre.
- BLUE tiene **39 migraciones aplicadas frente a 41**: su esquema está dos migraciones
  atrás.
- BLUE usa otra base (`clasesconjuntas`), con otro contenido: incluye una institución
  registrada por error que no está en producción.
- El `.env` de BLUE no define `NODE_ENV`, `PORT`, `HSTS`, `RECORDATORIOS_HABILITADOS` ni
  `ENVIOS_INTERVALO_MS`. Volver a BLUE cambia también el comportamiento de la aplicación.

Por tanto, la reversión sirve como emergencia de minutos, no como plan. Todo lo escrito
en producción desde el 6-nov se queda en `clasesconjuntas_produccion` y no aparece en
BLUE.

Comando de reversión, si hiciera falta:

```bash
sudo cp /var/backups/clasesespejo/nginx-pre-green-release-20261106/clasesespejo \
        /etc/nginx/sites-available/clasesespejo
sudo nginx -t && sudo systemctl reload nginx
```

---

## 6. Trampas conocidas

1. **`EnvironmentFile` heredado.** Si un servicio se reapunta de instancia, la variable
   del unit viejo gana sobre el `.env` nuevo. Vaciar con `EnvironmentFile=`.
2. **Permiso de ejecución.** Los `.sh` deben estar en `100755` en git, no solo en disco.
3. **`gitignore` no protege lo ya rastreado.** Ni el historial. Solo el contenido
   saneado y los permisos del repositorio resuelven eso.
4. **El código de salida miente.** En respaldos, verificar siempre el artefacto.
5. **`dotenv` no sobrescribe.** Si la variable ya está en el entorno, el archivo se ignora
   en silencio.
6. **Los uploads de producción cambian durante el día.** No sincronizar con `--delete`
   desde GREEN: borraría contenido real.
7. **GREEN no arranca solo** (`disabled`) y no tiene historial git. No confundirlo con un
   entorno reproducible.
8. **Reiniciar no es estar listo.** El backend tarda unos **8 segundos** en abrir el
   puerto: el 9-nov el servicio arrancó a las 10:35:07 y escuchaba a las 10:35:15.
   `systemctl restart` retorna mucho antes, así que un `curl` inmediato devuelve `000`
   y parece una caída. Esperar consultando `/health`, no con un `sleep` a ojo:

   ```bash
   systemctl restart clasesespejo-green
   for i in $(seq 1 30); do
     curl -sf -o /dev/null http://127.0.0.1:3001/health && break
     sleep 1
   done
   ```

---

## 7. Seguridad — pendientes del 9-nov

Medido, no supuesto:

- `permitrootlogin yes` y `passwordauthentication yes`, puerto 22 abierto al mundo.
- **54.723 intentos fallidos de acceso en 7 días** (unos 7.800 al día).
- Sin `fail2ban`.
- UFW activo con política por defecto `deny (incoming)`; solo 22, 80 y 443 permitidos.
- ~~`JWT_SECRET` compartido entre GREEN y GREEN-RELEASE.~~ **Resuelto el 9-nov a las
  10:35.** Se rotó el secreto de **GREEN** y se comprobó que los hashes ya difieren.
  Se rotó el de GREEN y no el de producción a propósito: rotar el de GREEN-RELEASE
  habría expulsado de su sesión a todos los usuarios reales. Nunca arreglar esto
  rotando el secreto de producción.

---

## 8. Verificación periódica

Una vez por semana, o antes de cualquier cambio:

```bash
sudo bash scripts/verificar-servidor.sh --dominio <IP_DEL_SERVIDOR> \
  | tee ~/verificacion-$(date +%F).txt
```

Es de solo lectura. Contrasta servicios, puertos, Nginx, TLS, bases, migraciones, estado
de Git, uploads, respaldos, seguridad y recursos. Sirve para detectar que la realidad se
desvió de esta guía, no para arreglarla.
