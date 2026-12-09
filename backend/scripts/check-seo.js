// Verifica que el <head> de SEO del servidor (utils/seoHead.js) siga en línea con el SPA:
//   1. los títulos de las páginas públicas son los mismos que pone React (A11y.tsx);
//   2. toda ruta de App.tsx está clasificada (indexable, noindex o .html legacy), para
//      que ninguna página real responda 404.
// Uso: npm run check:seo (desde /backend). Sale con código 1 si algo no coincide.

const fs = require('fs');
const path = require('path');
const { PAGINAS, RUTAS_NOINDEX, LEGACY_HTML, infoSeo, renderHead } = require('../utils/seoHead');

const front = path.join(__dirname, '..', '..', 'frontend', 'src');
const a11y = fs.readFileSync(path.join(front, 'components', 'site', 'A11y.tsx'), 'utf8');
const app = fs.readFileSync(path.join(front, 'App.tsx'), 'utf8');

const errores = [];

// 1. Títulos
const bloque = a11y.match(/const TITULOS[^{]*{([\s\S]*?)\n}/);
if (!bloque) errores.push('No encontré TITULOS en A11y.tsx');
const titulosFront = {};
for (const m of (bloque ? bloque[1] : '').matchAll(/"([^"]+)":\s*"([^"]+)"/g)) titulosFront[m[1]] = m[2];
for (const [ruta, pag] of Object.entries(PAGINAS)) {
    if (titulosFront[ruta] !== pag.titulo) {
        errores.push(`Título distinto en ${ruta}: servidor «${pag.titulo}», A11y.tsx «${titulosFront[ruta]}»`);
    }
}

// 2. Rutas de App.tsx
const rutasApp = [...app.matchAll(/path="([^"]+)"/g)].map((m) => m[1]).filter((p) => p !== '*');
for (const ruta of rutasApp) {
    if (!PAGINAS[ruta] && !RUTAS_NOINDEX.has(ruta) && !LEGACY_HTML[ruta]) {
        errores.push(`Ruta de App.tsx sin clasificar en seoHead.js: ${ruta}`);
    }
}

// 3. Humo: el <head> se arma y escapa bien.
const html = '<html><head><meta name="description" content="x" /><title>x</title></head></html>';
const conClinica = renderHead(html, infoSeo({
    base: 'https://medilu.com.ar', ruta: '/turnos',
    clinica: { slug: 'a-b', nombre: 'Clínica "Sol" <script>', direccion: 'Calle 1', descripcion: null },
}));
if (conClinica.includes('<script>') && !conClinica.includes('\\u003cscript>')) errores.push('JSON-LD sin escapar');
if (!conClinica.includes('Turnos en Clínica &quot;Sol&quot; &lt;script&gt; · Medilu')) errores.push('Título de clínica mal escapado');
if (infoSeo({ base: 'https://x', ruta: '/no-existe' }).status !== 404) errores.push('Una ruta inexistente no da 404');

if (errores.length) {
    console.error(errores.map((e) => `✗ ${e}`).join('\n'));
    process.exit(1);
}
console.log(`✓ SEO en línea con el SPA: ${Object.keys(PAGINAS).length} páginas públicas, ${rutasApp.length} rutas de App.tsx clasificadas.`);
