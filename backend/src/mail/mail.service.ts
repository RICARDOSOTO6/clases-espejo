import { Injectable } from '@nestjs/common';
import * as nodemailer from 'nodemailer';
import type { Transporter } from 'nodemailer';
import {
  ContenidoCorreo,
  contenidoAvisoBloqueo,
  contenidoCalendarioClase,
  contenidoCertificadoAlumno,
} from './contenido-correo';

/** Adjunto ya resuelto en memoria, listo para `enviarCorreo`. */
export interface AdjuntoCorreo {
  nombre: string;
  contenido: Buffer;
  tipo: string;
}

@Injectable()
export class MailService {
  private readonly transporter: Transporter;

  constructor() {
    this.transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST ?? 'localhost',
      port: Number(process.env.SMTP_PORT ?? 587),
      secure: process.env.SMTP_SECURE === 'true',
      auth: process.env.SMTP_USER
        ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS ?? '' }
        : undefined,
    });
  }

  /**
   * Envío genérico: el contenido ya viene escrito y el adjunto resuelto.
   *
   * Lo usan los envíos directos (invitaciones, avisos…) y el worker de la cola
   * de la Fase 2. `remitente` permite que los certificados salgan desde otra
   * dirección (`MAIL_FROM_CERTIFICADOS`); si no llega, se usa `MAIL_FROM`.
   */
  async enviarCorreo(
    to: string,
    contenido: ContenidoCorreo,
    adjunto?: AdjuntoCorreo,
    remitente?: string,
  ): Promise<void> {
    await this.transporter.sendMail({
      from: remitente ?? process.env.MAIL_FROM ?? 'no-reply@clasesespejo.local',
      to,
      subject: contenido.asunto,
      text: contenido.texto,
      html: contenido.html,
      ...(adjunto
        ? {
            attachments: [
              {
                filename: adjunto.nombre,
                content: adjunto.contenido,
                contentType: adjunto.tipo,
              },
            ],
          }
        : {}),
    });
  }

  /**
   * Envía la invitación al docente. La URL pública llega desde fuera (la
   * resuelve `common/url-publica.ts` a partir de la petición) para que el enlace
   * funcione igual en local, con un túnel o con un dominio propio.
   */
  async sendInvitation(
    to: string,
    token: string,
    urlPublica: string,
  ): Promise<void> {
    const link = `${urlPublica}/activate?token=${token}`;

    await this.transporter.sendMail({
      from: process.env.MAIL_FROM ?? 'no-reply@clasesespejo.local',
      to,
      subject: 'Invitación a Clases Espejo - Activa tu cuenta',
      text: `Activa tu cuenta haciendo clic en el siguiente enlace: ${link}`,
      html: `
        <p>Has sido invitado a la plataforma <strong>Clases Espejo</strong>.</p>
        <p>Haz clic en el siguiente enlace para activar tu cuenta y establecer tu contraseña:</p>
        <p><a href="${link}">${link}</a></p>
      `,
    });
  }

  /**
   * Aviso de bloqueo temporal. Se manda solo al bloquear, no en cada intento.
   * El enlace apunta a la pantalla de recuperación; no lleva token.
   */
  async sendAvisoBloqueo(
    to: string,
    minutos: number,
    urlPublica: string,
  ): Promise<void> {
    const enlace = `${urlPublica.replace(/\/$/, '')}/recuperar`;
    await this.enviarCorreo(
      to,
      contenidoAvisoBloqueo({
        destinatario: to,
        minutos,
        enlaceRecuperacion: enlace,
      }),
    );
  }

  /**
   * Enlace para restablecer la contraseña (Fase 1).
   *
   * El token solo viaja en el enlace del correo (en la base se guarda su hash),
   * y caduca en una hora. Se avisa también de que si no lo pidió, no haga nada:
   * el enlace no se usa solo.
   */
  async sendRecuperacionPassword(
    to: string,
    token: string,
    urlPublica: string,
  ): Promise<void> {
    const link = `${urlPublica}/restablecer?token=${encodeURIComponent(token)}`;

    await this.transporter.sendMail({
      from: process.env.MAIL_FROM ?? 'no-reply@clasesespejo.local',
      to,
      subject: 'Restablece tu contraseña - Clases Espejo',
      text: `Para restablecer tu contraseña entra en: ${link}\nEl enlace caduca en una hora y solo se puede usar una vez. Si no lo pediste, puedes ignorar este correo: tu contraseña no cambia.`,
      html: `
        <p>Recibimos una solicitud para restablecer tu contraseña en <strong>Clases Espejo</strong>.</p>
        <p><a href="${link}">Restablecer mi contraseña</a></p>
        <p>El enlace caduca en una hora y solo se puede usar una vez.</p>
        <p>Si no lo pediste, puedes ignorar este correo: tu contraseña no cambia.</p>
      `,
    });
  }

  /**
   * Confirmación de correo (Fase 1): al registrarse y al cambiar de dirección.
   *
   * El mismo enlace sirve para las dos cosas; el servidor distingue si el correo
   * del token es el actual (verificación de la cuenta) o uno nuevo (cambio de
   * correo). Se avisa de que si no fue la persona, no pasa nada.
   *
   * `docenteIndependiente` añade el aviso de que la cuenta es de un docente sin
   * institución: lo pide la ruta del docente solitario y así la persona sabe
   * desde el primer correo con qué tipo de cuenta se está quedando.
   */
  async sendConfirmacionCorreo(
    to: string,
    token: string,
    urlPublica: string,
    motivo: 'registro' | 'cambio',
    opciones?: { docenteIndependiente?: boolean },
  ): Promise<void> {
    const link = `${urlPublica}/confirmar-correo?token=${encodeURIComponent(token)}`;
    const esCambio = motivo === 'cambio';
    const esIndependiente = opciones?.docenteIndependiente === true;
    const asunto = esCambio
      ? 'Confirma tu nuevo correo - Clases Espejo'
      : 'Confirma tu cuenta - Clases Espejo';
    const intro = esCambio
      ? 'Recibimos una solicitud para cambiar el correo de tu cuenta en <strong>Clases Espejo</strong>.'
      : 'Gracias por registrarte en <strong>Clases Espejo</strong>.';
    const introTexto = esCambio
      ? 'Recibimos una solicitud para cambiar el correo de tu cuenta en Clases Espejo.'
      : 'Gracias por registrarte en Clases Espejo.';
    const nota = esIndependiente
      ? ' Tu cuenta es la de un <strong>docente independiente</strong> (sin institución): no necesitas que nadie la apruebe, y los certificados que emitas llevan el sello de la CACE.'
      : '';
    const notaTexto = esIndependiente
      ? ' Tu cuenta es la de un docente independiente (sin institución): no necesitas que nadie la apruebe, y los certificados que emitas llevan el sello de la CACE.'
      : '';

    await this.transporter.sendMail({
      from: process.env.MAIL_FROM ?? 'no-reply@clasesespejo.local',
      to,
      subject: asunto,
      text: `${introTexto}${notaTexto} Confirma el correo con este enlace: ${link}\nEl enlace caduca en 48 horas. Si no lo pediste, puedes ignorarlo.`,
      html: `
        <p>${intro}</p>${nota ? `\n        <p>${nota.trim()}</p>` : ''}
        <p><a href="${link}">Confirmar el correo</a></p>
        <p>El enlace caduca en 48 horas. Si no lo pediste, puedes ignorar este correo.</p>
      `,
    });
  }

  /**
   * Aviso al **creador** de una clase de que otro docente aceptó su invitación.
   * La clase espejo ya existe cuando sale este correo.
   */
  async sendClaseAceptadaAlCreador(
    to: string,
    datos: {
      nombreInvitado: string;
      titulo: string;
      proyectoId: number;
      urlPublica: string;
    },
  ): Promise<void> {
    const enlace = `${datos.urlPublica}/proyectos/${datos.proyectoId}`;
    await this.transporter.sendMail({
      from: process.env.MAIL_FROM ?? 'no-reply@clasesespejo.local',
      to,
      subject: `${datos.nombreInvitado} aceptó tu clase - Clases Espejo`,
      text: `${datos.nombreInvitado} aceptó tu invitación y ya forma parte de «${datos.titulo}». La clase espejo está creada: entra a ${enlace} para revisar las sesiones y subir tu lista de alumnos.`,
      html: `
        <p><strong>${datos.nombreInvitado}</strong> aceptó tu invitación y ya forma parte de «${datos.titulo}».</p>
        <p>La clase espejo está creada. Entra en <a href="${enlace}">la clase</a> para revisar las sesiones y subir tu lista de alumnos.</p>
      `,
    });
  }

  /** Aviso al **invitado** de que ya forma parte de la clase. */
  async sendClaseAceptadaAlInvitado(
    to: string,
    datos: { titulo: string; proyectoId: number; urlPublica: string },
  ): Promise<void> {
    const enlace = `${datos.urlPublica}/proyectos/${datos.proyectoId}`;
    await this.transporter.sendMail({
      from: process.env.MAIL_FROM ?? 'no-reply@clasesespejo.local',
      to,
      subject: `Ya formas parte de «${datos.titulo}» - Clases Espejo`,
      text: `Ya formas parte de la clase espejo «${datos.titulo}». Entra a ${enlace} para revisar las sesiones y subir tu lista de alumnos.`,
      html: `
        <p>Ya formas parte de la clase espejo <strong>«${datos.titulo}»</strong>.</p>
        <p>Entra en <a href="${enlace}">la clase</a> para revisar las sesiones y subir tu lista de alumnos.</p>
      `,
    });
  }

  /**
   * Aviso al publicador de que alguien se interesó en su clase de «Buscar par».
   *
   * Lleva el mensaje de la postulación, que es lo único que el publicador ve de
   * la persona además de su perfil público: **sin correos ni teléfonos**.
   */
  async sendPostulacionRecibida(
    to: string,
    datos: {
      titulo: string;
      nombreInteresado: string;
      institucionInteresado: string;
      mensaje: string;
      urlPublica: string;
    },
  ): Promise<void> {
    const enlace = `${datos.urlPublica}/buscar-par/mias`;
    const deQuien = datos.institucionInteresado
      ? `${datos.nombreInteresado} (${datos.institucionInteresado})`
      : datos.nombreInteresado;
    await this.transporter.sendMail({
      from: process.env.MAIL_FROM ?? 'no-reply@clasesespejo.local',
      to,
      subject: `${datos.nombreInteresado} quiere dar «${datos.titulo}» contigo - Clases Espejo`,
      text: `${deQuien} se postuló a tu clase «${datos.titulo}». Su mensaje: ${datos.mensaje}\nEntra a ${enlace} para aceptar o rechazar.`,
      html: `
        <p><strong>${deQuien}</strong> se postuló a tu clase <strong>«${datos.titulo}»</strong>.</p>
        <blockquote>${datos.mensaje}</blockquote>
        <p>Entra en <a href="${enlace}">Mis publicaciones</a> para aceptar o rechazar.</p>
      `,
    });
  }

  /** Aviso al docente **aceptado**: la clase con dos docentes ya existe. */
  async sendPostulacionAceptada(
    to: string,
    datos: {
      titulo: string;
      nombrePublicador: string;
      proyectoId: number;
      urlPublica: string;
    },
  ): Promise<void> {
    const enlace = `${datos.urlPublica}/proyectos/${datos.proyectoId}`;
    await this.transporter.sendMail({
      from: process.env.MAIL_FROM ?? 'no-reply@clasesespejo.local',
      to,
      subject: `Te aceptaron en «${datos.titulo}» - Clases Espejo`,
      text: `${datos.nombrePublicador} aceptó tu postulación y la clase espejo «${datos.titulo}» ya está creada con los dos docentes. Entra a ${enlace} para revisar las sesiones y subir tu lista de alumnos.`,
      html: `
        <p><strong>${datos.nombrePublicador}</strong> aceptó tu postulación: la clase espejo <strong>«${datos.titulo}»</strong> ya está creada con los dos docentes.</p>
        <p>Entra en <a href="${enlace}">la clase</a> para revisar las sesiones y subir tu lista de alumnos.</p>
      `,
    });
  }

  /** Aviso al docente cuya postulación se rechazó, con el motivo si lo hay. */
  async sendPostulacionRechazada(
    to: string,
    datos: { titulo: string; motivo: string; urlPublica: string },
  ): Promise<void> {
    const enlace = `${datos.urlPublica}/buscar-par`;
    const motivo = datos.motivo
      ? ` El motivo: ${datos.motivo}`
      : ' No te dijeron el motivo.';
    await this.transporter.sendMail({
      from: process.env.MAIL_FROM ?? 'no-reply@clasesespejo.local',
      to,
      subject: `Tu postulación a «${datos.titulo}» no siguió - Clases Espejo`,
      text: `Tu postulación a «${datos.titulo}» no siguió adelante.${motivo} Puedes seguir buscando otra clase en ${enlace}.`,
      html: `
        <p>Tu postulación a <strong>«${datos.titulo}»</strong> no siguió adelante.${datos.motivo ? ` El motivo: ${datos.motivo}` : ''}</p>
        <p>Puedes seguir buscando otra clase en <a href="${enlace}">Buscar par</a>.</p>
      `,
    });
  }

  /**
   * Envía al presidente de la CACE sus datos de acceso. A diferencia de la
   * invitación, la cuenta ya existe (la crea el propio servidor al arrancar):
   * aquí no hay token de activación, sino una contraseña provisional que el
   * sistema obligará a cambiar en el primer acceso.
   */
  async sendCredencialesPresidente(
    to: string,
    password: string,
    urlPublica: string,
  ): Promise<void> {
    const link = `${urlPublica}/login`;

    await this.transporter.sendMail({
      from: process.env.MAIL_FROM ?? 'no-reply@clasesespejo.local',
      to,
      subject: 'Acceso a Clases Espejo - Presidencia de la CACE',
      text: `Se creó tu cuenta de presidencia de la CACE. Correo: ${to} · Contraseña provisional: ${password} · Entra en: ${link} · Por seguridad, el sistema te pedirá cambiar la contraseña en el primer acceso.`,
      html: `
        <p>Se creó tu cuenta de <strong>presidencia de la CACE</strong> en la plataforma <strong>Clases Espejo</strong>.</p>
        <p><strong>Correo:</strong> ${to}<br />
        <strong>Contraseña provisional:</strong> ${password}</p>
        <p>Entra en <a href="${link}">${link}</a>.</p>
        <p>Por seguridad, el sistema te pedirá cambiar la contraseña en el primer acceso.</p>
      `,
    });
  }

  /**
   * Envía a una secretaría de la CACE sus datos de acceso. Es el mismo caso que
   * el del presidente: la cuenta la crea el presidente desde su panel, con
   * contraseña provisional y cambio obligatorio en el primer acceso, así que no
   * hay token de activación que mandar.
   */
  async sendCredencialesSecretaria(
    to: string,
    password: string,
    urlPublica: string,
  ): Promise<void> {
    const link = `${urlPublica}/login`;

    await this.transporter.sendMail({
      from: process.env.MAIL_FROM ?? 'no-reply@clasesespejo.local',
      to,
      subject: 'Acceso a Clases Espejo - Secretaría de la CACE',
      text: `Se creó tu cuenta de secretaría de la CACE. Correo: ${to} · Contraseña provisional: ${password} · Entra en: ${link} · Por seguridad, el sistema te pedirá cambiar la contraseña en el primer acceso.`,
      html: `
        <p>Se creó tu cuenta de <strong>secretaría de la CACE</strong> en la plataforma <strong>Clases Espejo</strong>.</p>
        <p><strong>Correo:</strong> ${to}<br />
        <strong>Contraseña provisional:</strong> ${password}</p>
        <p>Entra en <a href="${link}">${link}</a>.</p>
        <p>Desde tu panel podrás personalizar la CACE (logo, textos, tema y banderas), publicar premios y <strong>pedir</strong> el borrado definitivo de una institución rechazada; el borrado lo autoriza la presidencia.</p>
        <p>Por seguridad, el sistema te pedirá cambiar la contraseña en el primer acceso.</p>
      `,
    });
  }

  /**
   * Avisa a quien **recibe** la presidencia de la CACE.
   *
   * La presidencia no se borra ni se desactiva: se transmite. Quien entra tiene
   * que enterarse de que el cargo cambió de manos y de que quien lo deja **no se
   * va**: queda como suplente, con las mismas capacidades.
   *
   * Si la cuenta es nueva, este mismo aviso lleva dentro las credenciales
   * provisionales. En este flujo no hay token de activación que mandar (la
   * cuenta la crea el presidente que transmite), así que se reutiliza el mismo
   * patrón del alta de secretarías: contraseña provisional y cambio obligatorio
   * en el primer acceso.
   */
  async sendCambioPresidenciaEntrante(
    to: string,
    datos: {
      nombreEntrante: string;
      nombreSaliente: string;
      /** Solo cuando la cuenta es nueva (o no tenía contraseña). */
      password?: string;
      motivo: string;
    },
    urlPublica: string,
  ): Promise<void> {
    const link = `${urlPublica}/login`;
    const credenciales = datos.password
      ? `\n\nCorreo: ${to} · Contraseña provisional: ${datos.password}. Por seguridad, el sistema te pedirá cambiarla en el primer acceso.`
      : '';

    await this.transporter.sendMail({
      from: process.env.MAIL_FROM ?? 'no-reply@clasesespejo.local',
      to,
      subject: 'Clases Espejo - Ahora presides la CACE',
      text: `${datos.nombreSaliente} te transmitió la presidencia de la CACE: desde ahora el cargo es tuyo. ${datos.nombreSaliente} queda como suplente, sigue activo y conserva las capacidades.${datos.motivo ? ` Motivo: ${datos.motivo}.` : ''}${credenciales}\n\nEntra en: ${link}`,
      html: `
        <p><strong>${datos.nombreSaliente}</strong> te transmitió la <strong>presidencia de la CACE</strong>: desde ahora el cargo es tuyo.</p>
        <p>${datos.nombreSaliente} queda como <strong>suplente</strong>, sigue activo y conserva las capacidades, así que no se pierde nada por el camino.</p>
        ${datos.motivo ? `<p><strong>Motivo:</strong> ${datos.motivo}</p>` : ''}
        ${
          datos.password
            ? `<p><strong>Correo:</strong> ${to}<br /><strong>Contraseña provisional:</strong> ${datos.password}</p>
               <p>Por seguridad, el sistema te pedirá cambiar la contraseña en el primer acceso.</p>`
            : ''
        }
        <p>Entra en <a href="${link}">${link}</a>.</p>
      `,
    });
  }

  /**
   * Avisa a quien **deja** la presidencia: la transmitió, no la perdió. Su
   * cuenta sigue activa como suplente, con las mismas capacidades.
   */
  async sendCambioPresidenciaSaliente(
    to: string,
    datos: { nombreEntrante: string; nombreSaliente: string; motivo: string },
    urlPublica: string,
  ): Promise<void> {
    const link = `${urlPublica}/cace`;

    await this.transporter.sendMail({
      from: process.env.MAIL_FROM ?? 'no-reply@clasesespejo.local',
      to,
      subject: 'Clases Espejo - Transmitiste la presidencia de la CACE',
      text: `${datos.nombreEntrante} es desde ahora la presidencia de la CACE. Tú quedas como suplente: tu cuenta sigue activa y conservas las mismas capacidades, así que puedes seguir entrando al panel.${datos.motivo ? ` Motivo del cambio: ${datos.motivo}.` : ''} Entra en: ${link}`,
      html: `
        <p><strong>${datos.nombreEntrante}</strong> es desde ahora la <strong>presidencia de la CACE</strong>.</p>
        <p>Tú quedas como <strong>suplente</strong>: tu cuenta sigue activa y conservas las mismas capacidades, así que puedes seguir entrando al panel con normalidad.</p>
        ${datos.motivo ? `<p><strong>Motivo del cambio:</strong> ${datos.motivo}</p>` : ''}
        <p>Entra en <a href="${link}">${link}</a>.</p>
      `,
    });
  }

  /**
   * Avisa al agente de que la CACE aprobó su institución: ya puede proponer y
   * recibir clases espejo.
   */
  async sendInstitucionAprobada(
    to: string,
    institucion: string,
    urlPublica: string,
  ): Promise<void> {
    const link = `${urlPublica}/agente`;

    await this.transporter.sendMail({
      from: process.env.MAIL_FROM ?? 'no-reply@clasesespejo.local',
      to,
      subject: 'Clases Espejo - Tu institución fue aprobada por la CACE',
      text: `La CACE aprobó el registro de ${institucion}. Ya puedes proponer y recibir clases espejo. Entra en: ${link}`,
      html: `
        <p>La <strong>CACE</strong> aprobó el registro de <strong>${institucion}</strong>.</p>
        <p>Desde ahora tu institución puede proponer y recibir clases espejo.</p>
        <p>Entra en <a href="${link}">${link}</a> para continuar.</p>
      `,
    });
  }

  /**
   * Avisa del rechazo con el motivo: el registro se conserva y el agente puede
   * corregir lo que se le señala.
   */
  async sendInstitucionRechazada(
    to: string,
    institucion: string,
    motivo: string,
    urlPublica: string,
  ): Promise<void> {
    const link = `${urlPublica}/agente`;

    await this.transporter.sendMail({
      from: process.env.MAIL_FROM ?? 'no-reply@clasesespejo.local',
      to,
      subject:
        'Clases Espejo - Registro de tu institución rechazado por la CACE',
      text: `La CACE rechazó el registro de ${institucion}. Motivo: ${motivo}. Puedes corregir los datos de tu institución desde: ${link}`,
      html: `
        <p>La <strong>CACE</strong> rechazó el registro de <strong>${institucion}</strong>.</p>
        <p><strong>Motivo:</strong> ${motivo}</p>
        <p>El registro se conserva: entra en <a href="${link}">${link}</a> para corregir los datos de tu institución.</p>
      `,
    });
  }

  /**
   * Avisa del veto. No es un aviso público: solo lo recibe la institución
   * afectada, y sus clases en curso siguen vivas.
   */
  async sendInstitucionVetada(
    to: string,
    institucion: string,
    motivo: string,
    urlPublica: string,
  ): Promise<void> {
    const link = `${urlPublica}/login`;

    await this.transporter.sendMail({
      from: process.env.MAIL_FROM ?? 'no-reply@clasesespejo.local',
      to,
      subject: 'Clases Espejo - Tu institución fue vetada por la CACE',
      text: `La CACE vetó a ${institucion}. Motivo: ${motivo}. No podrá proponer ni recibir clases espejo nuevas; las clases en curso siguen su curso. Entra en: ${link}`,
      html: `
        <p>La <strong>CACE</strong> vetó a <strong>${institucion}</strong>.</p>
        <p><strong>Motivo:</strong> ${motivo}</p>
        <p>No podrá proponer ni recibir clases espejo nuevas. Las clases que ya están en curso siguen su curso con normalidad.</p>
        <p>Entra en <a href="${link}">${link}</a>.</p>
      `,
    });
  }

  /**
   * Avisa a los agentes de una institución ya aprobada de que alguien se acaba
   * de registrar queriendo unirse a ella: el alta la confirman ellos, no el
   * presidente.
   */
  async sendAltaAgentePendiente(
    to: string,
    institucion: string,
    agente: string,
    urlPublica: string,
  ): Promise<void> {
    const link = `${urlPublica}/agente`;

    await this.transporter.sendMail({
      from: process.env.MAIL_FROM ?? 'no-reply@clasesespejo.local',
      to,
      subject: `Clases Espejo - ${agente} quiere unirse a tu institución`,
      text: `${agente} se registró como agente de internacionalización y eligió ${institucion}. Su alta la confirmas tú (o cualquier agente de la institución) desde: ${link}`,
      html: `
        <p><strong>${agente}</strong> se registró como agente de internacionalización y eligió <strong>${institucion}</strong>.</p>
        <p>Su alta la confirma un agente de la institución, no la CACE. Hasta que la confirmes, esa persona solo puede completar los datos de la institución.</p>
        <p>Entra en <a href="${link}">${link}</a> para confirmarla o rechazarla.</p>
      `,
    });
  }

  /** Avisa al agente nuevo de que su alta en la institución quedó confirmada. */
  async sendAltaAgenteConfirmada(
    to: string,
    institucion: string,
    urlPublica: string,
  ): Promise<void> {
    const link = `${urlPublica}/agente`;

    await this.transporter.sendMail({
      from: process.env.MAIL_FROM ?? 'no-reply@clasesespejo.local',
      to,
      subject: 'Clases Espejo - Tu alta como agente fue confirmada',
      text: `Un agente de ${institucion} confirmó tu alta: ya puedes usar el panel completo. Entra en: ${link}`,
      html: `
        <p>Un agente de <strong>${institucion}</strong> confirmó tu alta como agente de internacionalización.</p>
        <p>Desde ahora puedes invitar docentes, crear materias y asignaciones, y proponer clases espejo.</p>
        <p>Entra en <a href="${link}">${link}</a> para continuar.</p>
      `,
    });
  }

  /**
   * Avisa de que el alta fue rechazada. La cuenta queda desactivada, así que el
   * correo es lo único que explica por qué no puede entrar.
   */
  async sendAltaAgenteRechazada(
    to: string,
    institucion: string,
    motivo: string,
    urlPublica: string,
  ): Promise<void> {
    const link = `${urlPublica}/login`;

    await this.transporter.sendMail({
      from: process.env.MAIL_FROM ?? 'no-reply@clasesespejo.local',
      to,
      subject: 'Clases Espejo - Tu alta como agente no fue aceptada',
      text: `Un agente de ${institucion} no aceptó tu alta como agente de internacionalización.${motivo ? ` Motivo: ${motivo}.` : ''} Tu cuenta quedó desactivada.`,
      html: `
        <p>Un agente de <strong>${institucion}</strong> no aceptó tu alta como agente de internacionalización.</p>
        ${motivo ? `<p><strong>Motivo:</strong> ${motivo}</p>` : ''}
        <p>Tu cuenta quedó desactivada, así que no podrás entrar en <a href="${link}">${link}</a>. Si crees que es un error, ponte en contacto con la institución.</p>
      `,
    });
  }

  /**
   * Envía al alumno su certificado: el PDF adjunto y el enlace de verificación.
   *
   * Va en un solo correo y con el PDF dentro porque el alumno **no tiene cuenta**
   * en la plataforma: si el correo solo llevara un enlace de descarga, haría
   * falta una sesión que no tiene. El enlace de verificación sí lo puede abrir
   * cualquiera (es la misma página del QR, con su código), y es lo que le permite
   * comprobar que el documento es auténtico.
   *
   * Los datos del certificado llegan en un objeto y no como argumentos sueltos
   * porque son siete: en una lista posicional, cambiar el orden de dos de ellos
   * mandaría el folio donde va el nombre sin que nadie se enterara.
   */
  async sendCertificadoAlumno(
    to: string,
    datos: {
      /** Nombre del alumno, tal como sale impreso. */
      alumno: string;
      /** Título de la clase espejo. */
      titulo: string;
      folio: string;
      /** Las dos instituciones, ya juntas («A (México) · B (Colombia)»). */
      instituciones: string;
      /** Enlace de verificación pública, con su código. */
      enlaceVerificacion: string;
      pdf: Buffer;
      nombreArchivo: string;
    },
  ): Promise<void> {
    // El contenido vive en `contenido-correo.ts`: la cola encola el mismo texto.
    await this.enviarCorreo(to, contenidoCertificadoAlumno(datos), {
      nombre: datos.nombreArchivo,
      contenido: datos.pdf,
      tipo: 'application/pdf',
    });
  }

  /**
   * Envía el calendario de una clase espejo a un docente participante: el
   * archivo `.ics` va adjunto (no como enlace) para que funcione aunque el
   * docente abra el correo en otro equipo.
   *
   * El texto dice **quién pone los recordatorios** porque es la duda que
   * aparece siempre: la plataforma no manda avisos ni notificaciones; el
   * archivo trae tres `VALARM` por evento (1 hora, 30 y 15 minutos) y quien
   * avisa es el calendario de cada quien al importarlo. También se avisa de que
   * volver a importar el archivo **actualiza** los eventos en vez de
   * duplicarlos (el `UID` es estable), que es lo que evita que la segunda
   * sesión aparezca dos veces.
   *
   * El archivo se entrega con su `Content-Type` real (`text/calendar`): algunos
   * clientes de correo deciden con esa cabecera si abrirlo con el calendario o
   * guardarlo como un archivo cualquiera.
   */
  async sendCalendarioClase(
    to: string,
    datos: {
      /** Nombre de quien recibe el correo (docente participante). */
      destinatario: string;
      /** Título de la clase espejo. */
      titulo: string;
      /** Las dos instituciones, ya juntas («A (México) · B (Colombia)»). */
      instituciones: string;
      /** Cuántas sesiones lleva el archivo, para poder decirlo en el texto. */
      sesiones: number;
      /** Contenido del `.ics`, ya generado. */
      archivo: Buffer;
      nombreArchivo: string;
    },
  ): Promise<void> {
    // El contenido vive en `contenido-correo.ts`: la cola encola el mismo texto.
    await this.enviarCorreo(to, contenidoCalendarioClase(datos), {
      nombre: datos.nombreArchivo,
      contenido: datos.archivo,
      tipo: 'text/calendar; charset=utf-8',
    });
  }
}
