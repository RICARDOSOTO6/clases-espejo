import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { HttpErrorResponse } from '@angular/common/http';
import { vi } from 'vitest';
import { TableroTableroComponent } from './tablero.component';
import { AuthService } from '../../../core/services/auth.service';
import { ConvocatoriasService } from '../../../core/services/convocatorias.service';
import { Publicacion, FiltrosTablero } from '../../../core/models/convocatoria.models';

/**
 * Tablero de «Buscar par» (fase 2).
 *
 * Lo que se fija aquí es lo que la guía de cierre pide comprobar en esta
 * pantalla y no se ve leyendo el código: que pinta una tarjeta por publicación,
 * que dice claramente cuándo no hay ninguna, que un fallo no deja la pantalla
 * muda, y que los filtros viajan a la API en el formato que espera (el país por
 * nombre, no por código).
 */

const PUBLICACION: Publicacion = {
  id: 12,
  docentesMaximo: 2,
  docentesActuales: 2,
  lugaresDisponibles: 0,
  textoCupo: 'Clase completa',
  titulo: 'Clase espejo de Historia del arte',
  materia: 'Historia del arte',
  nivelEducativo: 'Secundaria',
  objetivo: 'Comparar el muralismo mexicano con el arte colonial colombiano en tres obras.',
  pais: 'México',
  idioma: 'Español',
  modalidad: 'Virtual',
  fechaInicio: '2027-03-01',
  fechaFin: '2027-03-15',
  sesiones: [],
  alumnosAproximados: 25,
  requisitos: '',
  estado: 'PUBLICADA',
  publicadaEn: '2026-11-01T10:00:00.000Z',
  expiraEn: '2027-02-01T10:00:00.000Z',
  diasParaVencer: 80,
  cerradaEn: null,
  docente: {
    nombre: 'Sofía Gómez',
    pais: 'México',
    institucion: 'Instituto Tecnológico Superior de Calkiní',
    gradoAcademico: 'Maestría',
    especialidad: 'Software',
    presentacion: '',
  },
  postulacionesPendientes: 0,
  soyElCreador: false,
  miPostulacion: null,
  motivoCierre: '',
  solicitudId: null,
  proyectoId: null,
  creadoEn: '2026-11-01T10:00:00.000Z',
  actualizadoEn: '2026-11-01T10:00:00.000Z',
};

describe('Tablero de «Buscar par»', () => {
  let tablero: { tablero: ReturnType<typeof vi.fn> };
  let filtrosPedidos: FiltrosTablero[];

  const montar = async (respuesta: 'ok' | 'vacio' | 'error' = 'ok') => {
    filtrosPedidos = [];
    tablero = {
      tablero: vi.fn((filtros: FiltrosTablero = {}) => {
        filtrosPedidos.push(filtros);
        if (respuesta === 'error') {
          return throwError(
            () => new HttpErrorResponse({ status: 500, error: { message: 'Fallo del servidor' } }),
          );
        }
        return of(respuesta === 'vacio' ? [] : [PUBLICACION]);
      }),
    };

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [TableroTableroComponent],
      providers: [
        provideRouter([]),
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
            logout: vi.fn(),
          },
        },
        { provide: ConvocatoriasService, useValue: tablero },
      ],
    });

    const fixture = TestBed.createComponent(TableroTableroComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  };

  it('pinta una tarjeta por publicación, sin datos de contacto', async () => {
    const fixture = await montar('ok');
    const tarjetas = fixture.nativeElement.querySelectorAll('.lista-item');
    expect(tarjetas.length).toBe(1);
    const texto = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(texto).toContain('Historia del arte');
    expect(texto).not.toContain('@');
  });

  it('con el tablero vacío no deja la pantalla muda', async () => {
    const fixture = await montar('vacio');
    expect(fixture.nativeElement.querySelectorAll('.lista-item').length).toBe(0);
    const texto = ((fixture.nativeElement as HTMLElement).textContent ?? '').toLowerCase();
    expect(texto).toMatch(/no hay|todavía|ninguna/);
  });

  it('si la API falla, enseña el error y no se queda cargando', async () => {
    const fixture = await montar('error');
    const texto = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(texto).toContain('Fallo del servidor');
    const componente = fixture.componentInstance;
    expect(componente.cargando()).toBe(false);
    expect(componente.publicaciones().length).toBe(0);
  });

  it('los filtros llegan a la API con el país por nombre', async () => {
    const fixture = await montar('ok');
    const componente = fixture.componentInstance;
    componente.filtros.patchValue({
      paisCodigo: 'MX',
      nivelEducativo: 'Secundaria',
      texto: 'arte',
    });
    componente.cargar();
    const ultimo = filtrosPedidos[filtrosPedidos.length - 1];
    expect(ultimo.pais).toBe('México');
    expect(ultimo.nivelEducativo).toBe('Secundaria');
    expect(ultimo.texto).toBe('arte');
  });

  it('limpiar los filtros vuelve a pedir el tablero sin filtros', async () => {
    const fixture = await montar('ok');
    const componente = fixture.componentInstance;
    componente.filtros.patchValue({ texto: 'algo', nivelEducativo: 'Primaria' });
    componente.limpiar();
    const ultimo = filtrosPedidos[filtrosPedidos.length - 1];
    expect(ultimo.texto).toBe('');
    expect(ultimo.nivelEducativo).toBe('');
    expect(ultimo.orden).toBe('recientes');
  });
});
