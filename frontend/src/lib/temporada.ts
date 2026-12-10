/**
 * Toques de temporada. Navidad: del 1 de diciembre al 6 de enero (Reyes), en la hora local del usuario.
 * Fuera de esas fechas todo vuelve solo a la versión normal.
 */
export function esNavidad(hoy: Date = new Date()): boolean {
  const mes = hoy.getMonth() // 0 = enero, 11 = diciembre
  return mes === 11 || (mes === 0 && hoy.getDate() <= 6)
}

/** En Navidad cambia el ícono de la pestaña por el del gorrito (los PNG de la app no se tocan). */
export function aplicarFaviconDeTemporada() {
  if (!esNavidad()) return
  const svg = document.querySelector<HTMLLinkElement>('link[rel="icon"][type="image/svg+xml"]')
  if (!svg) return
  svg.href = "/favicon-navidad.svg"
  // Sin el .ico, el navegador usa siempre el SVG y no vuelve al ícono sin gorro.
  document.querySelector('link[rel="icon"][href="/favicon.ico"]')?.remove()
}
