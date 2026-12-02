import { useEffect, useState } from "react"
import { ChevronLeft, ChevronRight, Loader2, Search } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card, CardContent } from "@/components/ui/card"
import { SkeletonLista } from "@/components/site/Skeletons"
import { api } from "@/lib/api"

export type PacienteLista = {
  dni: string
  nombre: string
  apellido: string
  obraSocial: string
  tieneCuenta: boolean
}
type Pagina = { pacientes: PacienteLista[]; total: number; page: number; pageSize: number }

/** "Apellido, Nombre" (o "Sin nombre"). */
export function nombrePaciente(p: Pick<PacienteLista, "nombre" | "apellido">) {
  return [p.apellido, p.nombre].filter(Boolean).join(", ") || "Sin nombre"
}

/**
 * Pacientes de la clínica, paginados, con buscador por nombre, apellido o DNI.
 * Es el buscador de pacientes de todo el panel del profesional.
 */
export function ListaPacientes({
  onElegir,
  abriendo = null,
  version = 0,
  bare = false,
}: {
  onElegir: (p: PacienteLista) => void
  /** DNI del paciente que se está abriendo (muestra el spinner en esa fila). */
  abriendo?: string | null
  /** Cambia cuando hay que volver a pedir la página (se editó un paciente). */
  version?: number
  /** Sin la tarjeta alrededor (por ejemplo, dentro de un diálogo). */
  bare?: boolean
}) {
  const [q, setQ] = useState("")
  const [page, setPage] = useState(1)
  const [lista, setLista] = useState<Pagina | null>(null)
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState(false)

  useEffect(() => {
    let vigente = true
    setCargando(true)
    // La primera carga va directo; después se espera un poco para no buscar en cada tecla.
    const t = setTimeout(
      async () => {
        try {
          const params = new URLSearchParams({ page: String(page) })
          if (q.trim()) params.set("q", q.trim())
          const d = await api.get<Pagina>(`/pacient/lista?${params}`)
          if (!vigente) return
          setLista(d)
          setError(false)
        } catch {
          if (vigente) setError(true)
        } finally {
          if (vigente) setCargando(false)
        }
      },
      lista ? 300 : 0
    )
    return () => {
      vigente = false
      clearTimeout(t)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, page, version])

  function buscar(e: React.FormEvent) {
    e.preventDefault()
    // Enter con un único resultado lo elige.
    if (!cargando && lista?.pacientes.length === 1) onElegir(lista.pacientes[0])
  }

  const paginas = lista ? Math.max(1, Math.ceil(lista.total / lista.pageSize)) : 1

  const contenido = (
    <>
      <form onSubmit={buscar} className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          type="search"
          placeholder="Buscar por nombre, apellido o DNI"
          aria-label="Buscar paciente"
          className="h-10 pl-9"
          value={q}
          onChange={(e) => {
            setQ(e.target.value)
            setPage(1)
          }}
        />
      </form>

      {error && !lista ? (
        <p className="mt-4 text-sm text-destructive">No se pudieron cargar los pacientes.</p>
      ) : !lista ? (
        <SkeletonLista filas={6} accion={false} />
      ) : (
        <>
          <ul
            className={`mt-4 divide-y divide-border rounded-lg border border-border transition-opacity ${cargando ? "opacity-60" : ""}`}
            aria-busy={cargando}
          >
            {lista.pacientes.map((p) => (
              <li key={p.dni}>
                <button
                  type="button"
                  onClick={() => onElegir(p)}
                  disabled={!!abriendo}
                  className="flex w-full items-center gap-3 px-4 py-3 text-left text-sm transition-colors hover:bg-muted/60 disabled:cursor-wait"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{nombrePaciente(p)}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      DNI {p.dni}
                      {p.obraSocial ? ` · ${p.obraSocial}` : ""}
                    </p>
                  </div>
                  {abriendo === p.dni ? (
                    <Loader2 className="size-4 shrink-0 animate-spin text-primary" />
                  ) : (
                    <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
                  )}
                </button>
              </li>
            ))}
            {lista.pacientes.length === 0 && (
              <li className="px-4 py-3 text-sm text-muted-foreground">
                {q.trim() ? "Ningún paciente coincide con la búsqueda." : "Tu clínica todavía no tiene pacientes."}
              </li>
            )}
          </ul>
          {lista.total > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 pt-4 text-sm text-muted-foreground">
              <span>
                {lista.total} {lista.total === 1 ? "paciente" : "pacientes"} · página {lista.page} de {paginas}
              </span>
              <div className="flex gap-2">
                <Button type="button" variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>
                  <ChevronLeft /> Anterior
                </Button>
                <Button type="button" variant="outline" size="sm" disabled={page >= paginas} onClick={() => setPage(page + 1)}>
                  Siguiente <ChevronRight />
                </Button>
              </div>
            </div>
          )}
        </>
      )}
    </>
  )

  if (bare) return contenido
  return (
    <Card>
      <CardContent className="p-4 sm:p-6">{contenido}</CardContent>
    </Card>
  )
}
