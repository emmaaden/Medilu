import { useState } from "react"

/**
 * Paginación en el navegador de una lista ya filtrada. Llamá a `reiniciar()` cuando
 * cambie un filtro; si la lista se achica, la página se ajusta sola.
 */
export function usePaginacion<T>(items: T[], pageSize: number) {
  const [page, setPage] = useState(1)
  const paginas = Math.max(1, Math.ceil(items.length / pageSize))
  const pagina = Math.min(page, paginas)
  return {
    page: pagina,
    pageSize,
    total: items.length,
    visibles: items.slice((pagina - 1) * pageSize, pagina * pageSize),
    onPage: setPage,
    reiniciar: () => setPage(1),
  }
}
