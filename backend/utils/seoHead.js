// SEO del SPA: el index.html sale del servidor con <title>, description, canonical,
// Open Graph y datos estructurados propios de cada página, para que buscadores y
// redes sociales los lean sin ejecutar JavaScript. Las rutas que no existen responden
// 404 (sin esto, toda URL inventada era un 200 con la página de «no encontrada»).
//
// ⚠️ Los títulos tienen que coincidir con TITULOS de frontend/src/components/site/A11y.tsx:
// al navegar dentro del SPA, React pone el mismo <title>. `npm run check:seo` lo verifica.

const fs = require('fs');
const path = require('path');

const MARCA = 'Medilu';

// Páginas públicas e indexables (las mismas del sitemap).
const PAGINAS = {
    '/': {
        titulo: 'Turnos médicos online e historia clínica digital',
        descripcion: 'Sacá turno online con tu profesional de la salud. Medilu suma agenda, historia clínica digital y certificados para consultorios y clínicas de Argentina.',
        changefreq: 'monthly', priority: '1.0',
    },
    '/turnos': {
        titulo: 'Sacar turno médico online',
        descripcion: 'Elegí la clínica, el profesional y el horario, y reservá tu turno online en minutos. Reservar es gratis para pacientes.',
        changefreq: 'weekly', priority: '0.9',
    },
    '/planes': {
        titulo: 'Planes para consultorios y clínicas',
        descripcion: 'Planes de Medilu para profesionales de la salud y clínicas: turnos online, agenda, historia clínica digital y certificados.',
        changefreq: 'monthly', priority: '0.8',
    },
    '/register': {
        titulo: 'Crear cuenta',
        descripcion: 'Creá tu cuenta en Medilu como paciente o como profesional de la salud.',
        changefreq: 'yearly', priority: '0.5',
    },
    '/register/paciente': {
        titulo: 'Registro de paciente',
        descripcion: 'Creá tu cuenta de paciente para sacar turnos online y tener a mano tu historia clínica y tus estudios.',
        changefreq: 'yearly', priority: '0.5',
    },
    '/register/profesional': {
        titulo: 'Registro profesional',
        descripcion: 'Sumá tu consultorio a Medilu: turnos online, agenda, historia clínica digital y certificados en un solo lugar.',
        changefreq: 'yearly', priority: '0.5',
    },
    '/login': {
        titulo: 'Iniciar sesión',
        descripcion: 'Ingresá a tu cuenta de Medilu.',
        changefreq: 'yearly', priority: '0.3',
    },
    '/terminos': {
        titulo: 'Términos y condiciones',
        descripcion: 'Términos y condiciones de uso de Medilu.',
        changefreq: 'yearly', priority: '0.3',
    },
    '/privacidad': {
        titulo: 'Política de privacidad',
        descripcion: 'Cómo Medilu protege y trata tus datos personales y de salud.',
        changefreq: 'yearly', priority: '0.3',
    },
    '/cookies': {
        titulo: 'Política de cookies',
        descripcion: 'Qué cookies usa Medilu y para qué.',
        changefreq: 'yearly', priority: '0.3',
    },
    '/reembolsos': {
        titulo: 'Política de reembolsos',
        descripcion: 'Cuándo y cómo se reintegran los pagos de los planes de Medilu.',
        changefreq: 'yearly', priority: '0.3',
    },
    '/arrepentimiento': {
        titulo: 'Botón de arrepentimiento',
        descripcion: 'Pedí la revocación de una contratación de Medilu sin necesidad de iniciar sesión.',
        changefreq: 'yearly', priority: '0.3',
    },
    '/baja': {
        titulo: 'Botón de baja de servicio',
        descripcion: 'Pedí la baja de tu plan de Medilu de forma simple, sin necesidad de iniciar sesión.',
        changefreq: 'yearly', priority: '0.3',
    },
    '/reportar-suplantacion': {
        titulo: 'Reportar suplantación de identidad',
        descripcion: 'Avisanos si alguien usa tu identidad o la de un profesional en Medilu.',
        changefreq: 'yearly', priority: '0.3',
    },
    '/accesibilidad': {
        titulo: 'Accesibilidad',
        descripcion: 'Declaración de accesibilidad de Medilu y cómo reportar barreras.',
        changefreq: 'yearly', priority: '0.3',
    },
};

// Rutas del SPA que existen pero no se indexan (cuenta, panel, flujos con token).
const RUTAS_NOINDEX = new Set([
    '/dashboard', '/dashboard/turnos', '/dashboard/config', '/dashboard/registro-clinico',
    '/dashboard/admin', '/dashboard/certificados', '/dashboard/historias', '/dashboard/estudios',
    '/dashboard/pedidos-hc', '/dashboard/auditoria', '/dashboard/autorizaciones',
    '/dashboard/plan', '/dashboard/plataforma',
    '/mis-turnos', '/mi-perfil', '/mi-familia', '/mi-historia', '/mis-certificados',
    '/mis-estudios', '/gestionar-turno', '/completar-datos', '/historia-clinica',
    '/register/recepcion', '/forgot-password', '/confirmar-email',
    '/seleccionar-clinica', '/elegir-perfil', '/reset-password', '/activar-cuenta',
]);

// Páginas .html del sitio viejo: 301 a su reemplazo (con la query, que en
// reset-password lleva el código del email).
const LEGACY_HTML = {
    '/index.html': '/',
    '/login.html': '/login',
    '/register.html': '/register',
    '/planes.html': '/planes',
    '/turnos.html': '/turnos',
    '/reset-password.html': '/reset-password',
    '/forgot-password.html': '/forgot-password',
    '/politica-privacidad.html': '/privacidad',
    '/terminos-condiciones.html': '/terminos',
};

const tituloCompleto = (ruta, titulo) => (ruta === '/' ? `${MARCA} · ${titulo}` : `${titulo} · ${MARCA}`);

const normalizarRuta = (p) => String(p || '/').replace(/\/+$/, '') || '/';

function escapeAttr(s) {
    return String(s ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

// JSON dentro de <script>: sin «<» para que nadie pueda cerrar la etiqueta.
const jsonLd = (obj) =>
    `<script type="application/ld+json">${JSON.stringify(obj).replace(/</g, '\\u003c')}</script>`;

function recortar(texto, max = 160) {
    const t = String(texto || '').replace(/\s+/g, ' ').trim();
    if (t.length <= max) return t;
    const corte = t.slice(0, max - 1);
    const espacio = corte.lastIndexOf(' ');
    return `${espacio > 80 ? corte.slice(0, espacio) : corte}…`;
}

// Clínicas públicas en memoria unos minutos: el sitemap y cada /turnos?clinica= las
// consultan, y cambian poco.
const TTL_CLINICAS_MS = 5 * 60 * 1000;
let cacheClinicas = { hasta: 0, lista: null };
async function clinicasEnCache() {
    if (cacheClinicas.lista && Date.now() < cacheClinicas.hasta) return cacheClinicas.lista;
    // require diferido: así `npm run check:seo` carga este módulo sin credenciales de Supabase.
    const { clinicasPublicas } = require('./clinicasPublicas');
    const lista = await clinicasPublicas();
    cacheClinicas = { hasta: Date.now() + TTL_CLINICAS_MS, lista };
    return lista;
}

/**
 * Qué poner en el <head> para una URL del SPA.
 * @param {{ base: string, ruta: string, clinica?: {slug,nombre,direccion,descripcion}|null }} p
 * @returns {{ status, titulo, descripcion, canonical, indexar, jsonld: object[] }}
 */
function infoSeo({ base, ruta, clinica = null }) {
    const r = normalizarRuta(ruta);
    const pagina = PAGINAS[r];

    if (r === '/turnos' && clinica) {
        const lugar = clinica.direccion ? `, ${clinica.direccion}` : '';
        const descripcion = clinica.descripcion
            ? recortar(clinica.descripcion)
            : recortar(`Sacá turno online en ${clinica.nombre}${lugar}. Elegí profesional y horario y reservá en minutos.`);
        const canonical = `${base}/turnos?clinica=${encodeURIComponent(clinica.slug)}`;
        return {
            status: 200,
            titulo: `Turnos en ${clinica.nombre} · ${MARCA}`,
            descripcion,
            canonical,
            indexar: true,
            jsonld: [{
                '@context': 'https://schema.org',
                '@type': 'MedicalClinic',
                name: clinica.nombre,
                url: canonical,
                ...(clinica.direccion ? { address: clinica.direccion } : {}),
                ...(clinica.descripcion ? { description: recortar(clinica.descripcion, 300) } : {}),
            }],
        };
    }

    if (pagina) {
        const jsonld = r === '/'
            ? [
                {
                    '@context': 'https://schema.org',
                    '@type': 'Organization',
                    name: MARCA,
                    url: `${base}/`,
                    logo: `${base}/icon-512.png`,
                    email: 'soportemedilu@gmail.com',
                },
                {
                    '@context': 'https://schema.org',
                    '@type': 'WebSite',
                    name: MARCA,
                    url: `${base}/`,
                    inLanguage: 'es-AR',
                },
            ]
            : [];
        return {
            status: 200,
            titulo: tituloCompleto(r, pagina.titulo),
            descripcion: pagina.descripcion,
            canonical: `${base}${r === '/' ? '/' : r}`,
            indexar: true,
            jsonld,
        };
    }

    if (RUTAS_NOINDEX.has(r)) {
        return { status: 200, titulo: null, descripcion: null, canonical: null, indexar: false, jsonld: [] };
    }

    return {
        status: 404,
        titulo: tituloCompleto('/404', 'Página no encontrada'),
        descripcion: null,
        canonical: null,
        indexar: false,
        jsonld: [],
    };
}

/** Aplica `infoSeo` al index.html del build. */
function renderHead(html, info) {
    let out = html;
    if (info.titulo) {
        out = out.replace(/<title>[\s\S]*?<\/title>/, `<title>${escapeAttr(info.titulo)}</title>`);
    }
    if (info.descripcion) {
        out = out.replace(
            /<meta\s+name="description"[\s\S]*?\/?>/,
            `<meta name="description" content="${escapeAttr(info.descripcion)}" />`
        );
    }
    const extra = [];
    if (!info.indexar) extra.push('<meta name="robots" content="noindex" />');
    if (info.canonical) {
        const titulo = escapeAttr(info.titulo);
        const desc = escapeAttr(info.descripcion);
        const url = escapeAttr(info.canonical);
        const imagen = escapeAttr(new URL('/icon-512.png', info.canonical).toString());
        extra.push(
            `<link rel="canonical" href="${url}" />`,
            '<meta property="og:type" content="website" />',
            `<meta property="og:site_name" content="${MARCA}" />`,
            '<meta property="og:locale" content="es_AR" />',
            `<meta property="og:title" content="${titulo}" />`,
            `<meta property="og:description" content="${desc}" />`,
            `<meta property="og:url" content="${url}" />`,
            `<meta property="og:image" content="${imagen}" />`,
            '<meta name="twitter:card" content="summary" />'
        );
    }
    for (const obj of info.jsonld) extra.push(jsonLd(obj));
    if (!extra.length) return out;
    return out.replace('</head>', `    ${extra.join('\n    ')}\n  </head>`);
}

function baseUrl(req) {
    return (process.env.APP_URL || `${req.protocol}://${req.get('host')}`).replace(/\/+$/, '');
}

/** 301 de las .html viejas. Va antes del static (dist/index.html existe como archivo). */
function legacyHtml(req, res, next) {
    const destino = req.method === 'GET' || req.method === 'HEAD' ? LEGACY_HTML[req.path] : null;
    if (!destino) return next();
    const q = req.originalUrl.indexOf('?');
    return res.redirect(301, destino + (q >= 0 ? req.originalUrl.slice(q) : ''));
}

/** Middleware final del SPA (producción): el index.html con el <head> de la página pedida. */
function paginaSpa(spaDist) {
    const archivo = path.join(spaDist, 'index.html');
    let plantilla = null;
    return async (req, res, next) => {
        try {
            if (plantilla === null) plantilla = fs.readFileSync(archivo, 'utf8');

            let clinica = null;
            const slug = typeof req.query.clinica === 'string' ? req.query.clinica.trim() : '';
            if (normalizarRuta(req.path) === '/turnos' && slug) {
                try {
                    clinica = (await clinicasEnCache()).find((c) => c.slug === slug) || null;
                } catch (err) {
                    console.error('[seo] no se pudieron leer las clínicas:', err.message);
                }
            }
            const info = infoSeo({ base: baseUrl(req), ruta: req.path, clinica });
            res.status(info.status);
            res.set('Cache-Control', 'no-cache');
            return res.type('html').send(renderHead(plantilla, info));
        } catch (err) {
            return next(err);
        }
    };
}

module.exports = {
    PAGINAS, RUTAS_NOINDEX, LEGACY_HTML,
    infoSeo, renderHead, legacyHtml, paginaSpa, clinicasEnCache, baseUrl, tituloCompleto,
};
