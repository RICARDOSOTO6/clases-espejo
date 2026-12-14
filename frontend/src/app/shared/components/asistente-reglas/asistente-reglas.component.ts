import { Component, input, output } from '@angular/core';
import {
  resumenDeSugerencias,
  type SugerenciaAsistente,
} from '../../../core/utils/asistente-reglas';

/**
 * Panel reutilizable del asistente de reglas.
 *
 * Recibe las sugerencias ya evaluadas y solo se encarga de mostrarlas. Aplicar
 * una sugerencia emite el aviso al formulario padre; este panel nunca modifica
 * datos ni envía nada.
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
  readonly aplicar = output<SugerenciaAsistente>();
  readonly cerrar = output<void>();

  resumen(): string {
    return resumenDeSugerencias(this.sugerencias());
  }

  aplicarSugerencia(sugerencia: SugerenciaAsistente): void {
    this.aplicar.emit(sugerencia);
  }
}
