import {
  BadRequestException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { basename, join } from 'path';
import { existsSync, unlinkSync } from 'fs';
import * as bcrypt from 'bcrypt';
import { exigirPoliticaPassword } from '../common/politica-password';
import { PrismaService } from '../prisma/prisma.service';
import { rolDeVinculos } from '../common/capacidades';
import { ComunidadService } from '../comunidad/comunidad.service';
import { CambiarPasswordDto } from './dto/cambiar-password.dto';

/** Carpeta donde se guardan las fotos de perfil (dentro de `uploads`). */
export const AVATARES_DIR = join(process.cwd(), 'uploads', 'avatares');

@Injectable()
export class UsuariosService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly comunidad: ComunidadService,
  ) {}

  /**
   * Añade la Comunidad a una cuenta de docente que ya existe, sin crear otra
   * cuenta ni pasar por una invitación institucional.
   *
   * Es idempotente: si ya pertenece, devuelve la misma afiliación activa.
   */
  async unirseALaComunidad(usuarioId: number) {
    const usuario = await this.prisma.usuario.findUnique({
      where: { id: usuarioId },
      select: {
        activo: true,
        correoVerificado: true,
        docente: { select: { id: true } },
      },
    });
    if (!usuario) throw new NotFoundException('Usuario no encontrado');
    if (!usuario.activo) {
      throw new BadRequestException('Tu cuenta está desactivada.');
    }
    if (!usuario.correoVerificado) {
      throw new BadRequestException(
        'Confirma tu correo antes de unirte a la Comunidad.',
      );
    }
    if (!usuario.docente) {
      throw new BadRequestException(
        'Solo una cuenta con perfil de docente puede unirse a la Comunidad.',
      );
    }

    const comunidad = await this.comunidad.asegurar();
    const existente = await this.prisma.docenteInstitucion.findUnique({
      where: {
        docenteId_institucionId: {
          docenteId: usuario.docente.id,
          institucionId: comunidad.id,
        },
      },
      select: { id: true, activo: true, numeroEmpleado: true },
    });

    if (existente?.activo) {
      return {
        mensaje: 'Ya perteneces a la Comunidad.',
        afiliacionId: existente.id,
        institucion: comunidad.nombre,
        yaPertenecias: true,
      };
    }

    const afiliacion = existente
      ? await this.prisma.docenteInstitucion.update({
          where: { id: existente.id },
          data: {
            activo: true,
            numeroEmpleado:
              existente.numeroEmpleado || `RED-${usuario.docente.id}`,
          },
          select: { id: true },
        })
      : await this.prisma.docenteInstitucion.create({
          data: {
            docenteId: usuario.docente.id,
            institucionId: comunidad.id,
            numeroEmpleado: `RED-${usuario.docente.id}`,
            activo: true,
          },
          select: { id: true },
        });

    return {
      mensaje:
        'Ahora también perteneces a la Comunidad. Tus demás afiliaciones se conservan.',
      afiliacionId: afiliacion.id,
      institucion: comunidad.nombre,
      yaPertenecias: false,
    };
  }

  /**
   * Desactiva una afiliación del docente. No borra la fila: las clases,
   * participaciones y certificados históricos siguen apuntando a ella.
   *
   * Se impide dejar la cuenta sin ninguna afiliación activa; para salir de la
   * última, primero hay que unirse a otra institución o a la Comunidad.
   */
  async salirDeAfiliacion(usuarioId: number, afiliacionId: number) {
    const docente = await this.prisma.docente.findUnique({
      where: { usuarioId },
      select: { id: true },
    });
    if (!docente) {
      throw new NotFoundException('La cuenta no tiene perfil de docente.');
    }

    const activas = await this.prisma.docenteInstitucion.count({
      where: { docenteId: docente.id, activo: true },
    });
    if (activas <= 1) {
      throw new BadRequestException(
        'No puedes salir de tu última afiliación. Únete primero a otra institución o a la Comunidad.',
      );
    }

    const afiliacion = await this.prisma.docenteInstitucion.findFirst({
      where: {
        id: afiliacionId,
        docenteId: docente.id,
        activo: true,
      },
      include: { institucion: { select: { nombre: true } } },
    });
    if (!afiliacion) {
      throw new NotFoundException(
        'Esa afiliación no existe, ya está inactiva o no pertenece a tu cuenta.',
      );
    }

    await this.prisma.docenteInstitucion.update({
      where: { id: afiliacion.id },
      data: { activo: false },
    });

    return {
      mensaje: `Saliste de ${afiliacion.institucion.nombre}. Tus clases históricas se conservan.`,
      institucion: afiliacion.institucion.nombre,
    };
  }

  async getPerfil(usuarioId: number) {
    const usuario = await this.prisma.usuario.findUnique({
      where: { id: usuarioId },
      include: {
        agente: { include: { institucion: true } },
        docente: {
          include: {
            instituciones: { include: { institucion: true } },
          },
        },
        // La presidencia y la secretaría de la CACE también son miembros.
        miembroCace: { select: { id: true, cargo: true, activo: true } },
      },
    });

    if (!usuario) {
      throw new NotFoundException('Usuario no encontrado');
    }

    const rol = rolDeVinculos(usuario);

    return {
      id: usuario.id,
      nombres: usuario.nombres,
      apellidoPaterno: usuario.apellidoPaterno,
      apellidoMaterno: usuario.apellidoMaterno,
      dni: usuario.dni,
      tipoDocumento: usuario.tipoDocumento,
      correo: usuario.correo,
      fotoUrl: usuario.fotoUrl,
      activo: usuario.activo,
      debeCambiarPassword: usuario.debeCambiarPassword,
      rol,
      agente: usuario.agente
        ? {
            id: usuario.agente.id,
            cargo: usuario.agente.cargo,
            institucion: usuario.agente.institucion,
          }
        : null,
      docente: usuario.docente
        ? {
            id: usuario.docente.id,
            gradoAcademico: usuario.docente.gradoAcademico,
            especialidad: usuario.docente.especialidad,
            instituciones: usuario.docente.instituciones.map((di) => ({
              id: di.id,
              numeroEmpleado: di.numeroEmpleado,
              activo: di.activo,
              institucion: di.institucion,
            })),
          }
        : null,
      miembroCace: usuario.miembroCace,
    };
  }

  /**
   * Cambia la contraseña del propio usuario.
   *
   * Es la salida del primer acceso: la presidencia de la CACE entra con una
   * contraseña provisional y `debeCambiarPassword` en verdadero, y este
   * endpoint es lo que le devuelve el control de su cuenta.
   */
  async cambiarPassword(usuarioId: number, dto: CambiarPasswordDto) {
    const usuario = await this.prisma.usuario.findUnique({
      where: { id: usuarioId },
      // El cliente omite `passwordHash`: aquí hace falta para comparar la actual.
      omit: { passwordHash: false },
    });
    if (!usuario) {
      throw new NotFoundException('Usuario no encontrado');
    }

    if (!usuario.passwordHash) {
      throw new BadRequestException(
        'Tu cuenta todavía no tiene contraseña: pide que te la restablezcan.',
      );
    }

    const coincide = await bcrypt.compare(dto.actual, usuario.passwordHash);
    if (!coincide) {
      throw new UnauthorizedException('La contraseña actual no es correcta');
    }

    if (dto.actual === dto.nueva) {
      throw new BadRequestException(
        'La nueva contraseña debe ser distinta a la actual',
      );
    }

    // Política de la Fase 1: mínimo 10 y distinta del correo.
    exigirPoliticaPassword(dto.nueva, usuario.correo);

    const passwordHash = await bcrypt.hash(dto.nueva, 10);
    await this.prisma.usuario.update({
      where: { id: usuarioId },
      data: {
        passwordHash,
        // Cumplido el cambio, el primer acceso deja de estar pendiente.
        debeCambiarPassword: false,
        // Cierra las sesiones abiertas: el token de esta misma petición deja
        // de valer, así que el frontend debe volver a entrar.
        sesionesValidasDesde: new Date(),
        intentosFallidos: 0,
        bloqueadoHasta: null,
      },
    });

    return {
      mensaje:
        'Contraseña actualizada. Por seguridad se cerraron las demás sesiones: vuelve a entrar con la nueva contraseña.',
    };
  }

  /**
   * Guarda la foto de perfil recién subida y borra la anterior, para no dejar
   * archivos huérfanos en el disco.
   */
  async guardarFoto(usuarioId: number, archivo: { filename: string }) {
    const usuario = await this.prisma.usuario.findUnique({
      where: { id: usuarioId },
      select: { fotoUrl: true },
    });
    if (!usuario) throw new NotFoundException('Usuario no encontrado');

    const fotoUrl = `/avatares/${archivo.filename}`;
    const actualizado = await this.prisma.usuario.update({
      where: { id: usuarioId },
      data: { fotoUrl },
      select: { id: true, fotoUrl: true },
    });

    borrarAvatar(usuario.fotoUrl);
    return actualizado;
  }

  /** Quita la foto de perfil y borra el archivo del disco. */
  async quitarFoto(usuarioId: number) {
    const usuario = await this.prisma.usuario.findUnique({
      where: { id: usuarioId },
      select: { fotoUrl: true },
    });
    if (!usuario) throw new NotFoundException('Usuario no encontrado');

    await this.prisma.usuario.update({
      where: { id: usuarioId },
      data: { fotoUrl: null },
    });
    borrarAvatar(usuario.fotoUrl);

    return { mensaje: 'Foto de perfil eliminada', fotoUrl: null };
  }
}

/**
 * Borra un avatar del disco. `basename` evita que una ruta manipulada salga de
 * la carpeta de avatares.
 */
function borrarAvatar(fotoUrl: string | null): void {
  if (!fotoUrl) return;
  const ruta = join(AVATARES_DIR, basename(fotoUrl));
  if (!existsSync(ruta)) return;
  try {
    unlinkSync(ruta);
  } catch {
    // Si el archivo está en uso, la petición no debe fallar por eso.
  }
}
