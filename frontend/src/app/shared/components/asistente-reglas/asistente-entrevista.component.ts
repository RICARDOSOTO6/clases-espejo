import { Component, computed, effect, input, output, signal } from '@angular/core';
import type {
  OpcionEntrevista,
  RespuestaEntrevista,
} from '../../../core/services/asistente-reglas.service';

/**
 * Vista de una pregunta del asistente conversacional.
 *
 * El padre controla el flujo y la API; este componente solo presenta la
 * pregunta actual y emite parches cuando la persona elige una opción o escribe
 * su propia respuesta. No envía la solicitud ni modifica el formulario por su
 * cuenta.
 */
@Component({
  selector: 'app-asistente-entrevista',
  templateUrl: './asistente-entrevista.component.html',
})
export class AsistenteEntrevistaComponent {
  readonly respuesta = input<RespuestaEntrevista | null>(null);
  readonly cargando = input(false);
  readonly error = input<string | null>(null);
  readonly aplicar = output<Record<string, string | number | null>>();
  readonly salir = output<void>();

  readonly fecha = signal('');
  readonly titulo = signal('');
  readonly objetivo = signal('');

  readonly porcentaje = computed(() => {
    const respuesta = this.respuesta();
    if (!respuesta || respuesta.total <= 0) return 0;
    return Math.min(100, Math.max(0, Math.round((respuesta.paso / respuesta.total) * 100)));
  });

  readonly puedeEnviarFecha = computed(() => this.fecha().trim().length > 0);
  readonly puedeEnviarObjetivo = computed(
    () => this.titulo().trim().length > 0 && this.objetivo().trim().length > 0,
  );

  constructor() {
    effect(() => {
      const respuesta = this.respuesta();
      if (!respuesta?.campo) return;
      if (respuesta.campo === 'fecha') this.fecha.set('');
      if (respuesta.campo === 'objetivo') {
        this.titulo.set('');
        this.objetivo.set('');
      }
    });
  }

  elegirOpcion(opcion: OpcionEntrevista): void {
    this.aplicar.emit(opcion.parche);
  }

  enviarFecha(): void {
    if (!this.puedeEnviarFecha()) return;
    this.aplicar.emit({ fechaPropuesta: this.fecha().trim() });
  }

  enviarObjetivo(): void {
    if (!this.puedeEnviarObjetivo()) return;
    this.aplicar.emit({
      titulo: this.titulo().trim(),
      objetivo: this.objetivo().trim(),
    });
  }

  salirDelAsistente(): void {
    this.salir.emit();
  }
}
