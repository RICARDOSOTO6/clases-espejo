import { Component, computed, inject, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import {
  NuevaSolicitud,
  SolicitudesColaboracionService,
} from '../../core/services/solicitudes-colaboracion.service';
import { NIVELES_EDUCATIVOS } from '../../core/models/docente-solitario.models';
import { extraerMensajeError } from '../../core/utils/http-error.util';
import { LayoutComponent } from '../../shared/components/layout/layout.component';

interface DestinoElegido {
  usuarioId: number;
  nombre: string;
  tipo: 'COMUNIDAD' | 'INSTITUCION';
  institucion: string | null;
}

/**
 * Formulario de una solicitud directa a un docente.
 *
 * Es una pantalla propia para que la tarjeta de «Buscar par» abra directamente
 * el alta, con el destinatario precargado. El envío usa el mismo servicio y las
 * mismas reglas de las solicitudes directas; no crea un flujo paralelo.
 */
@Component({
  selector: 'app-nueva-solicitud-directa',
  imports: [ReactiveFormsModule, RouterLink, LayoutComponent],
  templateUrl: './nueva-solicitud-directa.component.html',
  styleUrl: './nueva-solicitud-directa.component.css',
})
export class NuevaSolicitudDirectaComponent {
  private readonly auth = inject(AuthService);
  private readonly service = inject(SolicitudesColaboracionService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly fb = inject(FormBuilder);

  readonly destino = signal<DestinoElegido | null>(null);
  readonly error = signal<string | null>(null);
  readonly enviando = signal(false);
  readonly niveles = NIVELES_EDUCATIVOS;

  readonly formulario = this.fb.group({
    titulo: ['', [Validators.required, Validators.maxLength(120)]],
    materia: ['', [Validators.required, Validators.maxLength(160)]],
    nivelEducativo: ['', [Validators.required]],
    objetivo: ['', [Validators.required, Validators.maxLength(2000)]],
    fechaInicio: [''],
    fechaFin: [''],
    mensaje: ['', [Validators.required, Validators.minLength(20), Validators.maxLength(1000)]],
  });

  readonly nombreUsuario = computed(() => {
    const u = this.auth.currentUser();
    return u ? `${u.nombres} ${u.apellidoPaterno}`.trim() : '';
  });

  readonly rolLayout = computed(() =>
    this.auth.currentUser()?.perteneceALaComunidad ? 'DOCENTE_SOLITARIO' : 'DOCENTE',
  );

  constructor() {
    const params = this.route.snapshot.queryParamMap;
    const usuarioId = Number(params.get('docente'));
    if (!Number.isFinite(usuarioId) || usuarioId <= 0) {
      this.error.set('Elige primero un docente en Buscar par para preparar la solicitud.');
      return;
    }

    const nombre = params.get('nombre')?.trim() || 'Docente seleccionado';
    const tipo = params.get('tipo') === 'INSTITUCION' ? 'INSTITUCION' : 'COMUNIDAD';
    this.destino.set({
      usuarioId,
      nombre,
      tipo,
      institucion: params.get('institucion')?.trim() || null,
    });
    this.formulario.patchValue({
      materia: params.get('materia')?.trim() || '',
    });
  }

  enviar(): void {
    if (this.enviando()) return;
    const destino = this.destino();
    if (!destino) {
      this.error.set('No hay un docente seleccionado.');
      return;
    }
    if (this.formulario.invalid) {
      this.formulario.markAllAsTouched();
      return;
    }

    const v = this.formulario.value;
    const dto: NuevaSolicitud = {
      destinoTipo: 'DOCENTE',
      docenteDestinoUsuarioId: destino.usuarioId,
      titulo: (v.titulo ?? '').trim(),
      materia: (v.materia ?? '').trim(),
      nivelEducativo: v.nivelEducativo ?? '',
      objetivo: (v.objetivo ?? '').trim(),
      fechaInicio: v.fechaInicio || undefined,
      fechaFin: v.fechaFin || undefined,
      mensaje: (v.mensaje ?? '').trim(),
    };

    this.enviando.set(true);
    this.error.set(null);
    this.service.crear(dto).subscribe({
      next: () => {
        this.enviando.set(false);
        void this.router.navigate(['/solicitudes'], {
          queryParams: { enviada: '1' },
        });
      },
      error: (err: HttpErrorResponse) => {
        this.enviando.set(false);
        this.error.set(extraerMensajeError(err, 'No se pudo enviar la solicitud'));
      },
    });
  }

  logout(): void {
    this.auth.logout();
  }
}
