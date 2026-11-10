import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';

interface Registro {
  intentos: number;
  expira: number;
}

const CLAVE_LIMITE = 'limite-intentos';

/** Ajusta el límite de una ruta concreta (por defecto: 10 intentos por minuto). */
export const LimiteIntentos = (maximo: number, ventanaMs: number) =>
  SetMetadata(CLAVE_LIMITE, { maximo, ventanaMs });

/**
 * Límite de intentos en memoria para el login, la activación de cuenta y las
 * invitaciones privadas. No sustituye a un limitador distribuido, pero frena la
 * fuerza bruta y la enumeración de tokens sin añadir dependencias.
 *
 * La clave es IP + correo cuando la petición lo trae (el login), o solo la IP
 * (las rutas por token). El tope se puede subir en una ruta concreta con
 * `@LimiteIntentos(...)`: un enlace de invitación se abre más veces que un
 * formulario de acceso y varias personas pueden compartir la misma IP.
 */
@Injectable()
export class RateLimitGuard implements CanActivate {
  private static readonly registros = new Map<string, Registro>();
  private static readonly maxRegistros = 5000;
  private readonly maxIntentosPorDefecto = 10;
  private readonly ventanaPorDefectoMs = 60_000;

  constructor(private readonly reflector?: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    const ip = request.ip ?? request.socket?.remoteAddress ?? 'desconocida';
    const correo = String(request.body?.correo ?? '');
    const clave = `${ip}|${correo}`;
    const ahora = Date.now();

    const ajuste = this.reflector?.getAllAndOverride<{
      maximo: number;
      ventanaMs: number;
    }>(CLAVE_LIMITE, [context.getHandler(), context.getClass()]);
    const maxIntentos = ajuste?.maximo ?? this.maxIntentosPorDefecto;
    const ventanaMs = ajuste?.ventanaMs ?? this.ventanaPorDefectoMs;

    this.limpiarSiHaceFalta(ahora);

    const registro = RateLimitGuard.registros.get(clave);
    if (!registro || registro.expira < ahora) {
      RateLimitGuard.registros.set(clave, {
        intentos: 1,
        expira: ahora + ventanaMs,
      });
      return true;
    }

    registro.intentos += 1;
    if (registro.intentos > maxIntentos) {
      throw new HttpException(
        'Demasiados intentos seguidos. Espera un minuto e inténtalo de nuevo.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    return true;
  }

  /** Evita que el mapa crezca sin control. */
  private limpiarSiHaceFalta(ahora: number): void {
    if (RateLimitGuard.registros.size < RateLimitGuard.maxRegistros) return;
    for (const [clave, registro] of RateLimitGuard.registros) {
      if (registro.expira < ahora) RateLimitGuard.registros.delete(clave);
    }
  }
}
