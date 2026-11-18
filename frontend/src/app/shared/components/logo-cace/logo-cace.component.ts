import { Component, Input, inject } from '@angular/core';
import { IdentidadCaceService } from '../../../core/services/identidad-cace.service';

/**
 * Logotipo vectorial de la CACE.
 *
 * Si la presidencia subió un logo propio, lo respeta. Si no, pinta el SVG con
 * las variables de color del tema (`--logo-*`) en lugar de un azul fijo.
 * Se muestra como SVG en línea porque un `<img src="...svg">` no hereda las
 * variables CSS del documento y no podría cambiar con la personalización.
 */
@Component({
  selector: 'app-logo-cace',
  templateUrl: './logo-cace.component.html',
  styleUrl: './logo-cace.component.css',
})
export class LogoCaceComponent {
  private readonly identidad = inject(IdentidadCaceService);

  /** Texto alternativo cuando se usa el SVG. */
  @Input() alt = 'Logotipo de la CACE';

  /**
   * Las pruebas sustituyen `IdentidadCaceService` por un doble sin estas
   * señales. Se comprueba el tipo para que el logo caiga en el SVG.
   */
  mostrarLogoPersonalizado(): boolean {
    const personalizado = this.identidad.logoPersonalizado;
    return typeof personalizado === 'function' ? personalizado() : false;
  }

  urlLogo(): string {
    const logo = this.identidad.logo;
    return typeof logo === 'function' ? logo() : 'logo-cace.webp';
  }
}
