/**
 * Envío de correos (HU14 confirmación de pedido, HU15 Libro de Reclamaciones).
 * Con SMTP configurado en .env se envían de verdad; sin SMTP_HOST se guardan en la carpeta
 * correos/ (un .eml para abrir con el programa de correo y un .html para verlo en el navegador).
 * Un correo que no se pudo enviar nunca interrumpe la compra ni el reclamo: solo se registra el error.
 */
const fs = require('node:fs/promises');
const path = require('node:path');
const ejs = require('ejs');
const nodemailer = require('nodemailer');
const config = require('../config/env');
const negocio = require('../config/negocio');

const carpetaPlantillas = path.join(__dirname, '..', 'views', 'correos');
const carpetaGuardados = path.join(config.raizProyecto, 'correos');
const usaSmtp = Boolean(config.correo.host);

const transporte = usaSmtp
  ? nodemailer.createTransport({
      host: config.correo.host,
      port: config.correo.puerto,
      secure: config.correo.seguro,
      auth: config.correo.usuario
        ? { user: config.correo.usuario, pass: config.correo.clave }
        : undefined,
    })
  : nodemailer.createTransport({ streamTransport: true, buffer: true, newline: 'windows' });

function nombreArchivo(asunto) {
  const fecha = new Date().toISOString().replace(/[:.]/g, '-');
  const asuntoSeguro = asunto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^A-Za-z0-9]+/g, '-')
    .slice(0, 60);
  return `${fecha}-${asuntoSeguro}`;
}

async function guardarEnCarpeta(info, mensaje) {
  await fs.mkdir(carpetaGuardados, { recursive: true });
  const base = path.join(carpetaGuardados, nombreArchivo(mensaje.subject));
  await fs.writeFile(`${base}.eml`, info.message);
  await fs.writeFile(`${base}.html`, mensaje.html);
  console.log(`Correo guardado (sin SMTP configurado): ${base}.html`);
}

/**
 * Arma el correo con una plantilla de src/views/correos/ y lo envía.
 * Devuelve true si se envió (o se guardó) y false si falló.
 */
async function enviarCorreo({ para, asunto, plantilla, datos }) {
  try {
    const html = await ejs.renderFile(path.join(carpetaPlantillas, `${plantilla}.ejs`), {
      ...datos,
      asunto,
      negocio,
      urlSitio: config.urlSitio,
    });
    const mensaje = { from: config.correo.remitente, to: para, subject: asunto, html };
    const info = await transporte.sendMail(mensaje);
    if (!usaSmtp) {
      await guardarEnCarpeta(info, mensaje);
    }
    return true;
  } catch (error) {
    console.error(`No se pudo enviar el correo "${asunto}" a ${para}:`, error.message);
    return false;
  }
}

/** Envía sin hacer esperar al cliente (la página responde de inmediato). */
function enviarEnSegundoPlano(datosCorreo) {
  enviarCorreo(datosCorreo).catch(() => {});
}

module.exports = { enviarCorreo, enviarEnSegundoPlano };
