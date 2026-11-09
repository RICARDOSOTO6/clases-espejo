#!/usr/bin/env bash
# ============================================================================
# verificar-servidor.sh — Inventario de SOLO LECTURA del servidor Clases Espejo
# ============================================================================
#
# PARA QUÉ SIRVE
#   Contrasta lo que dicen los informes con lo que el servidor mide de verdad.
#   No arregla nada, no arranca nada, no borra nada: solo lee y reporta.
#
# CÓMO SE USA (en el servidor, como root)
#
#   sudo bash verificar-servidor.sh --dominio TU_DOMINIO | tee ~/verificacion-$(date +%F).txt
#
#   El --dominio es opcional: si se omite, se intenta deducir del `server_name`
#   de Nginx. Se usa para comprobar el HTTPS *validando el certificado* (sin
#   `-k`), que es justo lo que el informe del 7-nov no verificó.
#
# QUÉ NO HACE, A PROPÓSITO
#   - No imprime el contenido de ningún `.env`: solo los NOMBRES de sus variables.
#     Los valores (DATABASE_URL con contraseña, JWT_SECRET) se quedan en el servidor.
#   - No ejecuta `git fetch`, `git pull`, `git status` con bloqueo, ni migraciones.
#   - No lanza respaldos ni restauraciones. Solo comprueba los que ya existen.
#
# SI GIT SE QUEJA DE "dubious ownership"
#   Es normal al ejecutar como root sobre directorios de otro usuario. El script
#   ya pasa `-c safe.directory='*'`, así que no debería ocurrir.
#
# ============================================================================

set -uo pipefail

DOMINIO=""
while [ $# -gt 0 ]; do
  case "$1" in
    --dominio) DOMINIO="${2:-}"; shift 2 ;;
    --dominio=*) DOMINIO="${1#*=}"; shift ;;
    *) echo "Argumento ignorado: $1"; shift ;;
  esac
done

GIT="git -c safe.directory=* --no-optional-locks"

sec() { printf '\n\n========== %s ==========\n' "$1"; }
nota() { printf '  (%s)\n' "$1"; }

if [ "$(id -u)" -ne 0 ]; then
  echo "AVISO: no se está ejecutando como root."
  echo "        ss -p, ufw, sshd -T y la lectura de /proc quedarán incompletos."
  echo "        Ejecuta con: sudo bash $0"
fi

# ---------------------------------------------------------------------------
sec "0. IDENTIDAD Y FECHA DE ESTA MEDICIÓN"
# ---------------------------------------------------------------------------
echo "fecha de la medición : $(date -Is)"
echo "hostname             : $(hostname)"
echo "uptime               : $(uptime -p 2>/dev/null || uptime)"
echo "distribución         : $(. /etc/os-release 2>/dev/null && echo "$PRETTY_NAME")"
echo "kernel               : $(uname -r)"
echo "node / npm / pnpm    : $(node -v 2>/dev/null || echo 'node ausente') / $(npm -v 2>/dev/null || echo 'npm ausente') / $(pnpm -v 2>/dev/null || echo 'pnpm ausente')"

# ---------------------------------------------------------------------------
sec "1. INSTANCIAS: ¿existe el directorio, el servicio, el puerto y el PID?"
# ---------------------------------------------------------------------------
# formato: ETIQUETA|DIRECTORIO|SERVICIO|PUERTO|BASE_DE_DATOS
INSTANCIAS=(
  "BLUE|/opt/clasesespejo|clasesespejo|3000|clasesconjuntas"
  "GREEN|/opt/clasesespejo-green|clasesespejo-green|3001|clasesconjuntas_bluegreen_test_20261104_1458"
  "GREEN-RELEASE|/opt/clasesespejo-green-release|clasesespejo-green-release|3002|clasesconjuntas_produccion"
)

for fila in "${INSTANCIAS[@]}"; do
  IFS='|' read -r etiqueta dir svc puerto bd <<< "$fila"
  echo ""
  echo "--- $etiqueta ---"
  echo "directorio existe : $([ -d "$dir" ] && echo SI || echo NO)"
  if [ -d "$dir" ]; then
    echo "git HEAD          : $($GIT -C "$dir" log -1 --format='%h %ad %s' --date=short 2>&1 | head -1)"
    echo "rama              : $($GIT -C "$dir" rev-parse --abbrev-ref HEAD 2>&1 | head -1)"
    echo "frontend compilado: $(stat -c '%y' "$dir/backend/public/index.html" 2>/dev/null || echo 'NO existe backend/public/index.html')"
    echo "archivos .env (solo nombres de variables):"
    if [ -f "$dir/backend/.env" ]; then
      grep -oE '^[A-Za-z_][A-Za-z0-9_]*=' "$dir/backend/.env" 2>/dev/null | tr -d '=' | sed 's/^/    /' || nota "no se pudo leer"
    else
      nota "no existe $dir/backend/.env"
    fi
    echo "tamaño de uploads : $(du -sh "$dir/backend/uploads" 2>/dev/null | cut -f1 || echo 'sin uploads')"
  fi
  echo "servicio habilitado : $(systemctl is-enabled "$svc" 2>&1 | head -1)"
  echo "servicio activo     : $(systemctl is-active "$svc" 2>&1 | head -1)"
  pid=$(systemctl show -p MainPID --value "$svc" 2>/dev/null || echo 0)
  echo "PID                 : ${pid:-0}"
  if [ -n "${pid:-}" ] && [ "${pid:-0}" != "0" ] && [ -e "/proc/$pid/cwd" ]; then
    echo "directorio REAL del proceso (cwd): $(readlink -f "/proc/$pid/cwd")"
    echo "comando             : $(tr '\0' ' ' < "/proc/$pid/cmdline" 2>/dev/null | cut -c1-160)"
  fi
  echo "¿responde el puerto $puerto?"
  printf '    /health -> %s\n' "$(curl -s -o /dev/null -m 5 -w '%{http_code}' "http://127.0.0.1:$puerto/health" 2>/dev/null || echo 'sin respuesta')"
done

# ---------------------------------------------------------------------------
sec "2. PUERTOS EN ESCUCHA: ¿127.0.0.1 o expuesto a Internet?"
# ---------------------------------------------------------------------------
echo "Lo esperado tras GREEN-RELEASE: 3000/3001/3002 SOLO en 127.0.0.1."
echo "Si alguno aparece como 0.0.0.0 o ::, está expuesto salvo que ufw lo bloquee."
echo ""
ss -tlnp 2>/dev/null | grep -E ':(3000|3001|3002|5432|80|443)\b' || nota "ss no devolvió nada para esos puertos"

# ---------------------------------------------------------------------------
sec "3. NGINX: ¿a qué puerto apunta HOY el tráfico público?"
# ---------------------------------------------------------------------------
echo "sintaxis: $(nginx -t 2>&1 | tr '\n' ' ')"
echo ""
echo "--- directivas relevantes de la configuración cargada ---"
nginx -T 2>/dev/null | grep -nE '^\s*(server_name|proxy_pass|listen|ssl_certificate|root|location)\b' | head -60
echo ""
echo "--- archivo de sitio que existe en disco ---"
ls -la /etc/nginx/sites-enabled/ 2>/dev/null

# ---------------------------------------------------------------------------
sec "4. HTTPS PÚBLICO: validación real del certificado (sin -k)"
# ---------------------------------------------------------------------------
if [ -z "$DOMINIO" ]; then
  DOMINIO=$(nginx -T 2>/dev/null | grep -hoE 'server_name\s+[^;]+' | awk '{print $2}' | grep -v '^_' | head -1)
  [ -n "$DOMINIO" ] && echo "(dominio deducido de Nginx: $DOMINIO)" || echo "(no se pudo deducir el dominio; usa --dominio)"
fi

if [ -n "$DOMINIO" ]; then
  echo ""
  echo "GET https://$DOMINIO/health  (ssl_verify_result=0 significa certificado válido y de confianza)"
  curl -sS -m 15 -o /dev/null -w '    http=%{http_code}  ssl_verify_result=%{ssl_verify_result}\n' "https://$DOMINIO/health" 2>&1 || echo "    (falló la conexión)"
  echo ""
  echo "--- certificado presentado ---"
  echo | openssl s_client -servername "$DOMINIO" -connect "$DOMINIO:443" 2>/dev/null \
    | openssl x509 -noout -subject -issuer -dates 2>/dev/null || echo "    (no se pudo leer el certificado)"
  echo ""
  echo "--- renovación (certbot) ---"
  certbot certificates 2>/dev/null | grep -E 'Certificate Name|Domains|Expiry' || nota "certbot no disponible o sin certificados"
fi

# ---------------------------------------------------------------------------
sec "5. POSTGRESQL: bases, dueños, migraciones y conteos"
# ---------------------------------------------------------------------------
echo "servicio: $(systemctl is-active postgresql 2>&1 | head -1)  |  habilitado: $(systemctl is-enabled postgresql 2>&1 | head -1)"
echo ""
echo "--- bases de datos y su dueño ---"
sudo -u postgres psql -tAc "SELECT datname || ' | dueño=' || pg_get_userbyid(datdba) FROM pg_database WHERE datname LIKE 'clases%' ORDER BY datname;" 2>&1 | sed 's/^/    /'
echo ""
echo "--- tamaño en disco por base ---"
sudo -u postgres psql -tAc "SELECT datname || ' | ' || pg_size_pretty(pg_database_size(datname)) FROM pg_database WHERE datname LIKE 'clases%' ORDER BY datname;" 2>&1 | sed 's/^/    /'

TABLAS=(AGENTE_INTERNACIONALIZACION CONFIGURACION_CACE INSTITUCION INVITACION_AGENTE MIEMBRO_CACE USUARIO CERTIFICADO)

for fila in "${INSTANCIAS[@]}"; do
  IFS='|' read -r etiqueta dir svc puerto bd <<< "$fila"
  echo ""
  echo "--- base de $etiqueta: $bd ---"
  if ! sudo -u postgres psql -d "$bd" -tAc "SELECT 1;" >/dev/null 2>&1; then
    echo "    NO existe o no es accesible"
    continue
  fi
  echo "    tablas públicas: $(sudo -u postgres psql -d "$bd" -tAc "SELECT count(*) FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE';" 2>&1 | tr -d ' ')"
  echo "    migraciones (total | revertidas | aplicadas): $(sudo -u postgres psql -d "$bd" -tAc "SELECT count(*) || ' | ' || count(*) FILTER (WHERE rolled_back_at IS NOT NULL) || ' | ' || count(*) FILTER (WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL) FROM \"_prisma_migrations\";" 2>&1 | tr -d ' ')"
  echo "    últimas 3 migraciones aplicadas:"
  sudo -u postgres psql -d "$bd" -tAc "SELECT '      ' || migration_name || '  ' || COALESCE(finished_at::text,'(sin terminar)') FROM \"_prisma_migrations\" WHERE rolled_back_at IS NULL ORDER BY finished_at DESC NULLS LAST LIMIT 3;" 2>&1
  echo "    conteos de las tablas clave:"
  for t in "${TABLAS[@]}"; do
    n=$(sudo -u postgres psql -d "$bd" -tAc "SELECT count(*) FROM \"$t\";" 2>/dev/null | tr -d ' ')
    printf '      %-30s %s\n' "$t" "${n:-(no existe)}"
  done
done

# ---------------------------------------------------------------------------
sec "6. GIT: ¿hay cambios locales sin versionar en cada instancia?"
# ---------------------------------------------------------------------------
echo "Clave: si una instancia tiene parches locales, el próximo 'git pull'"
echo "chocará con ellos o los revertirá en silencio."
for fila in "${INSTANCIAS[@]}"; do
  IFS='|' read -r etiqueta dir svc puerto bd <<< "$fila"
  echo ""
  echo "--- $etiqueta ($dir) ---"
  if [ -d "$dir/.git" ]; then
    echo "HEAD : $($GIT -C "$dir" log -1 --format='%H' 2>&1 | head -1)"
    cambios=$($GIT -C "$dir" status --porcelain 2>&1)
    if [ -z "$cambios" ]; then
      echo "árbol : LIMPIO (nada sin versionar)"
    else
      echo "árbol : CON CAMBIOS LOCALES"
      echo "$cambios" | sed 's/^/    /'
      echo "    --- diff resumido ---"
      $GIT -C "$dir" diff --stat 2>&1 | sed 's/^/    /'
    fi
  else
    echo "(no es un repositorio git)"
  fi
done

# ---------------------------------------------------------------------------
sec "7. UPLOADS: ¿coinciden GREEN y GREEN-RELEASE?"
# ---------------------------------------------------------------------------
for d in /opt/clasesespejo-green/backend/uploads /opt/clasesespejo-green-release/backend/uploads; do
  echo ""
  echo "--- $d ---"
  if [ -d "$d" ]; then
    find "$d" -type f -printf '    %P  %s bytes\n' 2>/dev/null | sort
    echo "    total archivos: $(find "$d" -type f 2>/dev/null | wc -l)"
    # -r evita que xargs ejecute sha256sum sin argumentos (se quedaría esperando
    # en la entrada estándar) cuando el directorio no tiene ningún archivo.
    echo "    hash del conjunto: $(find "$d" -type f -print0 2>/dev/null | sort -z | xargs -0 -r sha256sum 2>/dev/null | sha256sum | cut -d' ' -f1)"
  else
    echo "    (no existe)"
  fi
done

# ---------------------------------------------------------------------------
sec "8. RESPALDOS: qué existe, cuándo, y si sus checksums cuadran"
# ---------------------------------------------------------------------------
echo "--- /var/backups/clasesespejo ---"
ls -la /var/backups/clasesespejo/ 2>/dev/null || nota "no existe"
echo ""
echo "--- contenido de cada respaldo ---"
find /var/backups/clasesespejo -maxdepth 2 -type f -printf '    %TY-%Tm-%Td %TH:%TM  %10s  %p\n' 2>/dev/null | sort
echo ""
echo "--- verificación de checksums (solo lectura) ---"
find /var/backups/clasesespejo -maxdepth 2 -name SHA256SUMS 2>/dev/null | while read -r sums; do
  echo "    en $(dirname "$sums"):"
  # Ojo: no encadenar con `| sed` y luego `|| echo`, porque el estado de salida
  # del pipe es el de sed y el fallo de sha256sum quedaría enmascarado.
  salida=$( cd "$(dirname "$sums")" && sha256sum -c --quiet "$(basename "$sums")" 2>&1 )
  codigo=$?
  if [ "$codigo" -eq 0 ] && [ -z "$salida" ]; then
    echo "      todas las sumas OK"
  else
    printf '%s\n' "$salida" | sed 's/^/      /'
    echo "      (código de salida: $codigo — revisar)"
  fi
done
echo ""
echo "--- dumps sueltos en /var/lib/postgresql ---"
ls -la /var/lib/postgresql/*.dump 2>/dev/null || nota "ninguno"
echo ""
echo "--- respaldo automático (temporizadores y servicios) ---"
systemctl list-timers --all --no-pager 2>/dev/null | grep -Ei 'backup|respaldo|rclone|clases' || nota "sin temporizadores coincidentes"
systemctl list-units --type=service --all --no-pager 2>/dev/null | grep -Ei 'backup|respaldo|rclone|clases' || nota "sin servicios coincidentes"

# ---------------------------------------------------------------------------
sec "9. SEGURIDAD DEL SERVIDOR"
# ---------------------------------------------------------------------------
echo "--- firewall ---"
ufw status verbose 2>/dev/null || nota "ufw no instalado o inactivo"
echo ""
echo "--- configuración efectiva de sshd ---"
sshd -T 2>/dev/null | grep -iE '^(port|permitrootlogin|passwordauthentication|pubkeyauthentication|maxauthtries)\b' | sed 's/^/    /' || nota "no se pudo leer sshd -T"
echo ""
echo "--- fail2ban ---"
fail2ban-client status 2>/dev/null || nota "fail2ban no instalado"
echo ""
echo "--- intentos de acceso fallidos (últimos 7 días) ---"
journalctl -u ssh --no-pager --since '7 days ago' 2>/dev/null | grep -c 'Failed password' 2>/dev/null || echo "    journalctl sin registros de ssh"
grep -c 'Failed password' /var/log/auth.log 2>/dev/null | sed 's/^/    auth.log: /' || nota "sin /var/log/auth.log legible"
echo ""
echo "--- últimas sesiones iniciadas ---"
last -n 5 2>/dev/null

# ---------------------------------------------------------------------------
sec "10. RECURSOS DEL SERVIDOR"
# ---------------------------------------------------------------------------
df -h / /var 2>/dev/null | sed 's/^/    /'
echo ""
free -m 2>/dev/null | sed 's/^/    /'
echo ""
echo "carga: $(cat /proc/loadavg 2>/dev/null)"

# ---------------------------------------------------------------------------
sec "FIN — copia este archivo completo y compártelo"
# ---------------------------------------------------------------------------
echo ""
echo "Recuerda: esto es una FOTO del estado actual. No cambia nada."
