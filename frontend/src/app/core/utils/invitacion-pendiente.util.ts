/**
 * Enlace de invitación a una clase espejo que se conserva mientras la persona
 * se registra y confirma el correo.
 *
 * Se guarda **solo el camino** (`/unirse/<token>`): ningún dato personal. Vive
 * en `sessionStorage` a propósito, para que se borre al cerrar el navegador y no
 * quede en un equipo compartido.
 */
const CLAVE = 'invitacion_pendiente';

/** Guarda el enlace pendiente si es una invitación de clase. */
export function guardarInvitacionPendiente(camino: string): void {
  if (typeof sessionStorage === 'undefined') return;
  if (!camino.startsWith('/unirse/')) return;
  try {
    sessionStorage.setItem(CLAVE, camino);
  } catch {
    // Sin almacenamiento (modo privado estricto) se sigue: solo se pierde el
    // atajo de volver solo.
  }
}

/** Lee el enlace pendiente, si lo hay. */
export function leerInvitacionPendiente(): string {
  if (typeof sessionStorage === 'undefined') return '';
  try {
    return sessionStorage.getItem(CLAVE) ?? '';
  } catch {
    return '';
  }
}

/** Se borra cuando la invitación ya se resolvió (aceptada, rechazada o rota). */
export function olvidarInvitacionPendiente(): void {
  if (typeof sessionStorage === 'undefined') return;
  try {
    sessionStorage.removeItem(CLAVE);
  } catch {
    // No es un dato crítico: si falla, el enlace sigue siendo válido.
  }
}
