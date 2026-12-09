// Modo redirección: con REDIRECT_TO_URL definida, esta instancia deja de atender la app
// y manda cada request al mismo path en el dominio nuevo. Pensado para el servicio
// viejo de Render (medilu.onrender.com) después de la mudanza a medilu.com.ar, para que
// no se rompan los links ya publicados (mails enviados, Instagram, favoritos).
//
//   REDIRECT_TO_URL=https://medilu.com.ar
//
// - GET/HEAD → 301 (permanente; los buscadores pasan el ranking al dominio nuevo).
// - Otros métodos → 308, que obliga al cliente a repetir el mismo método y cuerpo.
// - Excepción: el webhook de Mercado Pago se sigue atendiendo acá (MP no sigue
//   redirecciones) hasta que su URL se cambie en el panel de MP.
// - /healthz se registra antes de este middleware: Render lo usa como health check.
//
// En este modo index.js tampoco arranca los schedulers (recordatorios, control de
// suscripciones, pedidos de HC): ya corren en el server nuevo y acá se duplicarían.

const EXCEPCIONES = new Set(['/api/pagos/mp/webhook']);

// Origen de destino validado (sin path ni barra final), o null si la variable no está.
function destino() {
    const raw = (process.env.REDIRECT_TO_URL || '').trim();
    if (!raw) return null;
    let url;
    try {
        url = new URL(raw);
    } catch {
        throw new Error(`REDIRECT_TO_URL no es una URL válida: ${raw}`);
    }
    if (url.protocol !== 'https:' && url.protocol !== 'http:') {
        throw new Error(`REDIRECT_TO_URL tiene que ser http(s): ${raw}`);
    }
    return url.origin;
}

function redireccionDominio(origen) {
    return (req, res, next) => {
        if (EXCEPCIONES.has(req.path)) return next();
        const status = req.method === 'GET' || req.method === 'HEAD' ? 301 : 308;
        // originalUrl siempre empieza con "/", y el origen es fijo: no hay open redirect.
        res.set('Cache-Control', 'public, max-age=86400');
        return res.redirect(status, origen + req.originalUrl);
    };
}

module.exports = { destino, redireccionDominio };
