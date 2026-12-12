import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { ActivatedRoute, Router, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { vi } from 'vitest';
import { FormularioConvocatoriaComponent } from './formulario.component';
import { AuthService } from '../../../core/services/auth.service';
import { ConvocatoriasService } from '../../../core/services/convocatorias.service';
import { Publicacion, PublicacionDto } from '../../../core/models/convocatoria.models';

/**
 * Formulario de publicación de «Buscar par» (fase 2).
 *
 * Lo que se fija aquí es lo que la guía de cierre pide de esta pantalla: que
 * **abra** con sus campos (era el fallo de la pantalla en blanco), que no deje
 * guardar con datos incompletos, que mande el país por **nombre** y las fechas
 * bien, y que «publicar» haga las dos llamadas (crear y publicar) en ese orden.
 */

const GUARDADA = {
  id: 33,
  titulo: 'Clase espejo de prueba',
  materia: 'Historia',
  nivelEducativo: 'Secundaria',
  objetivo: 'Comparar dos tradiciones artísticas con tres obras y una puesta en común.',
  pais: 'México',
  idioma: 'Español',
  modalidad: 'Virtual',
  fechaInicio: '2027-03-01',
  fechaFin: '2027-03-15',
  sesiones: [],
  alumnosAproximados: 25,
  requisitos: '',
  estado: 'BORRADOR',
  publicadaEn: null,
  expiraEn: null,
  diasParaVencer: null,
  cerradaEn: null,
  docente: {
    nombre: 'Sofía Gómez',
    pais: 'México',
    institucion: '',
    gradoAcademico: '',
    especialidad: '',
    presentacion: '',
  },
  postulacionesPendientes: 0,
  soyElCreador: true,
  miPostulacion: null,
  motivoCierre: '',
  solicitudId: null,
  proyectoId: null,
  creadoEn: '2026-11-12T10:00:00.000Z',
  actualizadoEn: '2026-11-12T10:00:00.000Z',
} as unknown as Publicacion;

describe('Formulario de «Buscar par»', () => {
  let servicio: {
    crear: ReturnType<typeof vi.fn>;
    actualizar: ReturnType<typeof vi.fn>;
    publicar: ReturnType<typeof vi.fn>;
    detalle: ReturnType<typeof vi.fn>;
  };
  let navegado: string[];

  const montar = async (idRuta: string | null = null) => {
    navegado = [];
    servicio = {
      crear: vi.fn(() => of(GUARDADA)),
      actualizar: vi.fn(() => of(GUARDADA)),
      publicar: vi.fn(() => of({ ...GUARDADA, estado: 'PUBLICADA' })),
      detalle: vi.fn(() => of(GUARDADA)),
    };

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [FormularioConvocatoriaComponent],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: { get: () => idRuta } } },
        },
        {
          provide: AuthService,
          useValue: {
            currentUser: signal({
              id: 46,
              nombres: 'Sofía',
              apellidoPaterno: 'Gómez',
              apellidoMaterno: 'Ruiz',
              correo: 'sofia@prueba.mx',
              rol: 'DOCENTE',
              perteneceALaComunidad: false,
            }).asReadonly(),
            getPerfil: vi.fn(() => of({ docente: { instituciones: [] } })),
            logout: vi.fn(),
          },
        },
        { provide: ConvocatoriasService, useValue: servicio },
      ],
    });

    const fixture = TestBed.createComponent(FormularioConvocatoriaComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const router = TestBed.inject(Router);
    vi.spyOn(router, 'navigate').mockImplementation(async (comandos: unknown) => {
      navegado.push(String(comandos));
      return true;
    });
    return fixture;
  };

  const rellenar = (componente: FormularioConvocatoriaComponent) => {
    componente.formulario.patchValue({
      titulo: 'Clase espejo de prueba',
      materia: 'Historia',
      nivelEducativo: 'Secundaria',
      objetivo: 'Comparar dos tradiciones artísticas con tres obras y una puesta en común.',
      paisCodigo: 'MX',
      idioma: 'Español',
      modalidad: 'Virtual',
      fechaInicio: '2027-03-01',
      fechaFin: '2027-03-15',
      alumnosAproximados: 25,
    });
    const primeraSesion = componente.sesiones.at(0);
    primeraSesion.patchValue({
      titulo: 'Sesión 1',
      fecha: '2027-03-02T16:00',
      duracionMinutos: 60,
    });
  };

  it('abre con el formulario y al menos una sesión (no queda en blanco)', async () => {
    const fixture = await montar();
    const componente = fixture.componentInstance as FormularioConvocatoriaComponent;
    const campos = fixture.nativeElement.querySelectorAll('input, select, textarea');
    expect(campos.length).toBeGreaterThan(5);
    expect(componente.sesiones.length).toBeGreaterThanOrEqual(1);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Publicar una clase');
  });

  it('no deja guardar si faltan datos y lo dice', async () => {
    const fixture = await montar();
    const componente = fixture.componentInstance as FormularioConvocatoriaComponent;
    componente.guardar(false);
    expect(servicio.crear).not.toHaveBeenCalled();
    expect(componente.error()).toMatch(/objetivo|Revisa/i);
    expect(componente.guardando()).toBe(false);
  });

  it('guarda el borrador mandando el país por nombre y la sesión en instante', async () => {
    const fixture = await montar();
    const componente = fixture.componentInstance as FormularioConvocatoriaComponent;
    rellenar(componente);
    componente.guardar(false);

    expect(servicio.crear).toHaveBeenCalledTimes(1);
    const dto = servicio.crear.mock.calls[0][0] as PublicacionDto;
    expect(dto.pais).toBe('México');
    expect(dto.titulo).toBe('Clase espejo de prueba');
    expect(dto.sesiones.length).toBe(1);
    // La fecha del campo es local; el DTO la lleva como instante ISO (UTC).
    expect(dto.sesiones[0].fechaHora).toMatch(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z/);
    expect(navegado.some((r) => r.includes('buscar-par/mias'))).toBe(true);
  });

  it('publicar hace las dos llamadas: crear y luego publicar', async () => {
    const fixture = await montar();
    const componente = fixture.componentInstance as FormularioConvocatoriaComponent;
    rellenar(componente);
    componente.guardar(true);

    expect(servicio.crear).toHaveBeenCalledTimes(1);
    expect(servicio.publicar).toHaveBeenCalledTimes(1);
    expect(servicio.publicar.mock.calls[0][0]).toBe(GUARDADA.id);
  });

  it('con un id en la ruta edita en lugar de crear', async () => {
    const fixture = await montar('33');
    const componente = fixture.componentInstance as FormularioConvocatoriaComponent;
    expect(servicio.detalle).toHaveBeenCalledWith(33);
    rellenar(componente);
    componente.guardar(false);
    expect(servicio.actualizar).toHaveBeenCalledTimes(1);
    expect(servicio.crear).not.toHaveBeenCalled();
  });
});
