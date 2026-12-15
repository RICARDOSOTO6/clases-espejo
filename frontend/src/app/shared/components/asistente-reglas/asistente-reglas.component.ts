import { Component, computed, input, output, signal } from '@angular/core';
import {
  resumenDeSugerencias,
  type SugerenciaAsistente,
} from '../../../core/utils/asistente-reglas';

/**
 * Asistente de reglas de un formulario.
 *
 * En su estado normal solo ocupa una barra discreta encima del formulario. La
 * lista de correcciones se abre bajo petición en un panel lateral, para que el
 * formulario no parezca más largo de lo que es. Aplicar una sugerencia emite el
 * aviso al formulario padre; este componente nunca modifica datos ni envía nada.
 */
@Component({
  selector: 'app-asistente-reglas',
  templateUrl: './asistente-reglas.component.html',
})
export class AsistenteReglasComponent {
  readonly titulo = input.required<string>();
  readonly introduccion = input(
    'Revisé lo que llevas escrito. Puedes aplicar las propuestas y corregirlas antes de guardar.',
  );
  readonly sugerencias = input.required<SugerenciaAsistente[]>();
  readonly abierto = input(false);
  readonly aplicar = output<SugerenciaAsistente>();
  readonly abrir = output<void>();
  readonly cerrar = output<void>();

  readonly mostrarTodas = signal(false);

  readonly resumen = computed(() => {
    if (this.sugerencias().length === 0) {
      return 'Revisa el formulario antes de enviarlo.';
    }
    return resumenDeSugerencias(this.sugerencias());
  });

  /** Las reglas de tipo «ok» no necesitan tarjeta: ya está todo bien. */
  readonly pendientes = computed(() =>
    this.sugerencias().filter((sugerencia) => sugerencia.tono !== 'ok'),
  );

  readonly visibles = computed(() =>
    this.mostrarTodas() ? this.pendientes() : this.pendientes().slice(0, 3),
  );

  readonly ocultas = computed(() => Math.max(0, this.pendientes().length - 3));

  abrirPanel(): void {
    this.mostrarTodas.set(false);
    this.abrir.emit();
  }

  cerrarPanel(): void {
    this.cerrar.emit();
  }

  alternarTodas(): void {
    this.mostrarTodas.update((valor) => !valor);
  }

  aplicarSugerencia(sugerencia: SugerenciaAsistente): void {
    this.aplicar.emit(sugerencia);
  }
}
