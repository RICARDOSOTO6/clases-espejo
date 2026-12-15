import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { LayoutComponent } from '../../../shared/components/layout/layout.component';
import { AuthService } from '../../../core/services/auth.service';
import { CaceService } from '../../../core/services/cace.service';
import {
  AsistenteReglasService,
  type ReglaAsistenteAdmin,
} from '../../../core/services/asistente-reglas.service';
import { extraerMensajeError } from '../../../core/utils/http-error.util';

type Ambito = 'SOLICITUD' | 'PLANIFICACION' | 'PUBLICACION' | 'POSTULACION';

interface GrupoReglas {
  ambito: Ambito;
  titulo: string;
  reglas: ReglaAsistenteAdmin[];
}

const AMBITOS: { ambito: Ambito; titulo: string }[] = [
  { ambito: 'SOLICITUD', titulo: 'Nueva solicitud' },
  { ambito: 'PLANIFICACION', titulo: 'Planificación conjunta' },
  { ambito: 'PUBLICACION', titulo: 'Publicar clase (Buscar par)' },
  { ambito: 'POSTULACION', titulo: 'Postularse (Buscar par)' },
];

/**
 * Administración del catálogo de reglas del asistente.
 *
 * La lógica de evaluación vive en el backend; aquí solo se activan,
 * desactivan y ordenan las reglas. Cada cambio se guarda al instante.
 */
@Component({
  selector: 'app-panel-reglas-asistente',
  imports: [LayoutComponent, RouterLink],
  templateUrl: './panel-reglas.component.html',
  styleUrl: './panel-reglas.component.css',
})
export class PanelReglasAsistenteComponent implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly cace = inject(CaceService);
  private readonly service = inject(AsistenteReglasService);

  readonly reglas = signal<ReglaAsistenteAdmin[]>([]);
  readonly cargando = signal(true);
  readonly error = signal<string | null>(null);
  readonly ok = signal<string | null>(null);
  readonly guardando = signal<string | null>(null);
  readonly capacidades = signal<string[] | null>(null);

  readonly nombreUsuario = computed(() => {
    const usuario = this.auth.currentUser();
    return usuario
      ? `${usuario.nombres} ${usuario.apellidoPaterno} ${usuario.apellidoMaterno}`.trim()
      : '';
  });

  readonly rol = computed(() => this.auth.currentUser()?.rol ?? 'PRESIDENTE_CACE');

  readonly grupos = computed<GrupoReglas[]>(() => {
    const reglas = this.reglas();
    return AMBITOS.map(({ ambito, titulo }) => ({
      ambito,
      titulo,
      reglas: reglas.filter((regla) => regla.ambito === ambito),
    })).filter((grupo) => grupo.reglas.length > 0);
  });

  ngOnInit(): void {
    this.cace.obtenerCapacidades().subscribe({
      next: (datos) => this.capacidades.set(datos.capacidades),
      error: () => this.capacidades.set(null),
    });
    this.cargar();
  }

  cargar(): void {
    this.cargando.set(true);
    this.error.set(null);
    this.ok.set(null);
    this.service.listarReglas().subscribe({
      next: (reglas) => {
        this.reglas.set(reglas);
        this.cargando.set(false);
      },
      error: (err: HttpErrorResponse) => {
        this.cargando.set(false);
        this.error.set(extraerMensajeError(err, 'No se pudieron cargar las reglas.'));
      },
    });
  }

  cambiarActivo(regla: ReglaAsistenteAdmin, activo: boolean): void {
    this.guardar(regla, { activo }, activo ? 'Regla activada.' : 'Regla desactivada.');
  }

  cambiarOrden(regla: ReglaAsistenteAdmin, valor: number): void {
    if (!Number.isInteger(valor) || valor < 0) {
      this.error.set('El orden debe ser un número entero positivo.');
      return;
    }
    this.guardar(regla, { orden: valor }, 'Orden actualizado.');
  }

  esEstadoActivo(regla: ReglaAsistenteAdmin): boolean {
    return regla.activo;
  }

  private guardar(
    regla: ReglaAsistenteAdmin,
    cambios: { activo?: boolean; orden?: number },
    mensaje: string,
  ): void {
    this.guardando.set(regla.codigo);
    this.error.set(null);
    this.ok.set(null);
    this.service.actualizarRegla(regla.codigo, cambios).subscribe({
      next: (actualizada) => {
        this.reglas.update((lista) =>
          lista.map((item) => (item.codigo === actualizada.codigo ? actualizada : item)),
        );
        this.guardando.set(null);
        this.ok.set(`${regla.codigo}: ${mensaje}`);
      },
      error: (err: HttpErrorResponse) => {
        this.guardando.set(null);
        this.error.set(extraerMensajeError(err, 'No se pudo guardar la regla.'));
        this.cargar();
      },
    });
  }

  logout(): void {
    this.auth.logout();
    void this.router.navigate(['/login']);
  }
}
