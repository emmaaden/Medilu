import { useEffect, useMemo, useState } from "react"
import { Link, useSearchParams } from "react-router-dom"
import { toast } from "sonner"
import {
  CalendarPlus,
  ListChecks,
  ArrowLeft,
  ArrowRight,
  Loader2,
  CalendarClock,
  Building2,
  LogIn,
  MapPin,
  Search,
  ChevronLeft,
  ChevronRight,
  Stethoscope,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card, CardContent } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { Field } from "@/components/form/Field"
import { SelectField } from "@/components/form/SelectField"
import { Buscador } from "@/components/form/Buscador"
import { Container, PageHero } from "@/components/site/Section"
import { Paginacion } from "@/components/site/Paginacion"
import { tituloDeRuta } from "@/components/site/A11y"
import {
  AvatarProfesional,
  PerfilProfesionalSheet,
  type ProfesionalPublico,
} from "@/components/site/PerfilProfesional"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog"
import { api, ApiError } from "@/lib/api"
import { coincide, normalizar } from "@/lib/texto"
import { usePaginacion } from "@/hooks/usePaginacion"
import { useUser } from "@/hooks/useUser"
import { AR_TZ, hoyAR, sumarDias } from "@/lib/fecha"
import { LEGAL_VERSION } from "@/lib/site"
import { Consentimiento, CONSENTIMIENTO_REQUERIDO } from "@/components/form/Consentimiento"

// Fase N: el paciente elige la clínica (con su dirección y descripción) antes de reservar.
type ClinicaPublica = {
  slug: string
  nombre: string
  direccion: string | null
  descripcion: string | null
}

/** Una página del listado público de clínicas (con el filtro aplicado). */
type PaginaClinicas = {
  clinicas: ClinicaPublica[]
  total: number
  page: number
  pageSize: number
}

/** Fase AF: resultado del buscador de profesionales. */
type BusquedaProfesionales = { profesionales: ProfesionalPublico[]; total: number }

const mapsUrl = (direccion: string) =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(direccion)}`

const COUNTRIES = [
  { name: "Argentina", code: "+54" },
  { name: "Chile", code: "+56" },
  { name: "Uruguay", code: "+598" },
  { name: "Paraguay", code: "+595" },
  { name: "Bolivia", code: "+591" },
  { name: "Brasil", code: "+55" },
  { name: "Perú", code: "+51" },
  { name: "Colombia", code: "+57" },
  { name: "México", code: "+52" },
  { name: "España", code: "+34" },
  { name: "Estados Unidos", code: "+1" },
]

function formatSlotLocal(iso: string) {
  return new Date(iso).toLocaleString("es-AR", {
    timeZone: AR_TZ,
    hour12: false,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  })
}

/** "Atiende en Sanatorio X" / "Atiende en 2 clínicas". */
function dondeAtiende(p: ProfesionalPublico) {
  return p.clinicas.length === 1 ? `Atiende en ${p.clinicas[0].nombre}` : `Atiende en ${p.clinicas.length} clínicas`
}

type View = "menu" | "clinica" | "reservar"

export default function Turnos() {
  const [params, setParams] = useSearchParams()
  const clinica = params.get("clinica") || ""
  // Fase AF: el profesional elegido también va en la URL (se puede llegar con él
  // elegido desde el buscador o desde su perfil).
  const profId = params.get("prof") || ""
  const { user } = useUser()

  const [view, setView] = useState<View>("menu")
  // Profesionales de la clínica elegida (null = cargando).
  const [lista, setLista] = useState<ProfesionalPublico[] | null>(null)
  const [clinicaInfo, setClinicaInfo] = useState<ClinicaPublica | null>(null)
  // Fase L: una clínica con la suscripción vencida no recibe turnos online.
  const [recibeTurnos, setRecibeTurnos] = useState(true)
  // Perfil abierto en el panel lateral.
  const [perfil, setPerfil] = useState<ProfesionalPublico | null>(null)

  useEffect(() => {
    setLista(null)
    setClinicaInfo(null)
    setRecibeTurnos(true)
    // Sin clínica elegida no se listan profesionales: primero se elige la clínica.
    if (!clinica) return

    api
      .get<BusquedaProfesionales>(`/clinica-publica/profesionales?clinica=${encodeURIComponent(clinica)}`)
      .then((d) => setLista(d.profesionales || []))
      .catch(() => {
        setLista([])
        toast.error("No se pudieron cargar los profesionales")
      })

    api
      .get<ClinicaPublica & { recibeTurnos?: boolean }>(
        `/clinica-publica?clinica=${encodeURIComponent(clinica)}`
      )
      .then((d) => {
        if (d?.nombre) setClinicaInfo(d)
        setRecibeTurnos(d?.recibeTurnos !== false)
      })
      .catch(() => {})
  }, [clinica])

  /** Reserva en una clínica, con un profesional ya elegido (desde el buscador o su perfil). */
  function elegirClinica(slug: string, prof?: number) {
    setParams(prof ? { clinica: slug, prof: String(prof) } : { clinica: slug })
    setView("reservar")
    setPerfil(null)
  }

  /** Elige (o con "" suelta) el profesional dentro de la clínica actual. */
  function elegirProf(id: string) {
    setParams(id ? { clinica, prof: id } : { clinica }, { replace: true })
  }

  function cambiarClinica() {
    setParams({})
    setView("clinica")
  }

  function reset() {
    setView("menu")
    if (profId) setParams(clinica ? { clinica } : {})
  }

  const clinicaNombre = clinicaInfo?.nombre ?? null

  // Con una clínica elegida, el mismo título que manda el servidor para buscadores
  // (backend/utils/seoHead.js): «Turnos en <clínica> · Medilu».
  useEffect(() => {
    document.title = clinicaNombre ? `Turnos en ${clinicaNombre} · Medilu` : tituloDeRuta("/turnos")
  }, [clinicaNombre])
  // Un profesional de la URL que no atiende en esta clínica no cuenta como elegido.
  const prof = lista?.find((p) => String(p.id) === profId) ?? null

  // Si se pierde la clínica de la URL (p. ej. con el botón Atrás), se vuelve a elegir.
  const paso: View = view === "reservar" && !clinica ? "clinica" : view

  return (
    <>
      <PageHero
        eyebrow="Turnos"
        title={clinicaNombre ? `Turnos · ${clinicaNombre}` : "Reservá tu turno"}
        description="Buscá un profesional, una especialidad o una clínica y mirá la disponibilidad en tiempo real."
      />

      <Container className="py-12">
        <div className="mx-auto max-w-2xl">
          {clinicaNombre && paso === "menu" && (
            <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-border bg-muted/50 px-3 py-1 text-sm text-muted-foreground">
              <Building2 className="size-4 text-primary" /> {clinicaNombre}
            </div>
          )}

          {!recibeTurnos && (
            <p className="mb-6 rounded-lg border border-border bg-muted/40 p-4 text-sm text-muted-foreground" role="status">
              Esta clínica no está tomando turnos online por el momento. Comunicate
              directamente con la clínica para reservar.
            </p>
          )}

          {paso === "menu" && (
            <div className="grid gap-4 sm:grid-cols-2">
              {recibeTurnos && (
              <button
                type="button"
                onClick={() => setView(clinica ? "reservar" : "clinica")}
                className="group rounded-xl text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                <Card className="h-full transition-[translate,box-shadow] duration-200 ease-out group-hover:-translate-y-0.5 group-hover:ring-primary/40 motion-reduce:group-hover:translate-y-0">
                  <CardContent className="p-4 sm:p-6">
                    <div className="grid size-12 place-items-center rounded-xl bg-primary/10 text-primary transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
                      <CalendarPlus className="size-6" />
                    </div>
                    <h2 className="mt-4 text-lg font-semibold">Agendar turno</h2>
                    <p className="mt-1 text-sm text-muted-foreground">
                      Reservá una nueva consulta con el profesional que elijas.
                    </p>
                    <span className="mt-3 inline-flex items-center gap-1.5 text-sm font-medium text-primary">
                      Continuar <ArrowRight className="size-4" />
                    </span>
                  </CardContent>
                </Card>
              </button>
              )}

              <Link
                to={user?.role === "paciente" ? "/mis-turnos" : "/login"}
                className="group rounded-xl text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                <Card className="h-full transition-[translate,box-shadow] duration-200 ease-out group-hover:-translate-y-0.5 group-hover:ring-primary/40 motion-reduce:group-hover:translate-y-0">
                  <CardContent className="p-4 sm:p-6">
                    <div className="grid size-12 place-items-center rounded-xl bg-primary/10 text-primary transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
                      {user?.role === "paciente" ? (
                        <ListChecks className="size-6" />
                      ) : (
                        <LogIn className="size-6" />
                      )}
                    </div>
                    <h2 className="mt-4 text-lg font-semibold">Mis turnos</h2>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {user?.role === "paciente"
                        ? "Consultá o cancelá tus turnos desde tu cuenta."
                        : "Iniciá sesión para ver tus turnos. Si reservaste como invitado, usá el enlace que te llegó por email."}
                    </p>
                    <span className="mt-3 inline-flex items-center gap-1.5 text-sm font-medium text-primary">
                      {user?.role === "paciente"
                        ? "Ver mis turnos"
                        : "Iniciar sesión"}{" "}
                      <ArrowRight className="size-4" />
                    </span>
                  </CardContent>
                </Card>
              </Link>
            </div>
          )}

          {paso === "clinica" && (
            <>
              <Button variant="ghost" onClick={reset} className="mb-4">
                <ArrowLeft /> Volver
              </Button>
              <BuscadorReserva onPickClinica={(slug) => elegirClinica(slug)} onVerPerfil={setPerfil} />
            </>
          )}

          {paso === "reservar" && (
            <>
              <Button variant="ghost" onClick={reset} className="mb-4">
                <ArrowLeft /> Volver
              </Button>

              {clinicaInfo && (
                <ClinicaResumen clinica={clinicaInfo} onCambiar={cambiarClinica} />
              )}

              <ElegirProfesional
                lista={lista}
                elegido={prof}
                onElegir={(p) => elegirProf(p ? String(p.id) : "")}
                onVerPerfil={setPerfil}
              />

              {prof && (
                <ReservarForm
                  key={prof.id}
                  profId={String(prof.id)}
                  profName={prof.nombre}
                  clinica={clinica}
                  clinicaInfo={clinicaInfo}
                  prefillName={user?.fullName || ""}
                  prefillEmail={user?.email || ""}
                  lockEmail={!!user}
                  // El paciente logueado ya prestó el consentimiento al registrarse.
                  pideConsentimiento={user?.role !== "paciente"}
                />
              )}
            </>
          )}
        </div>
      </Container>

      <PerfilProfesionalSheet
        prof={perfil}
        onClose={() => setPerfil(null)}
        clinicaActual={paso === "reservar" ? clinica : undefined}
        onElegir={(slug) => {
          if (!perfil) return
          if (paso === "reservar" && slug === clinica) {
            elegirProf(String(perfil.id))
            setPerfil(null)
          } else {
            elegirClinica(slug, perfil.id)
          }
        }}
      />
    </>
  )
}

/* -------------------------------------------------------------------------- */
/* Buscar profesional o clínica (Fase N + Fase AF)                            */
/* -------------------------------------------------------------------------- */
function BuscadorReserva({
  onPickClinica,
  onVerPerfil,
}: {
  onPickClinica: (slug: string) => void
  onVerPerfil: (p: ProfesionalPublico) => void
}) {
  const [q, setQ] = useState("")
  const [page, setPage] = useState(1)
  const [datos, setDatos] = useState<PaginaClinicas | null>(null)
  const [cargando, setCargando] = useState(true)
  // Profesionales que coinciden con la búsqueda (null = sin buscar todavía).
  const [profs, setProfs] = useState<BusquedaProfesionales | null>(null)

  const texto = q.trim()

  // Clínicas: búsqueda con un pequeño debounce; cambiar de página consulta enseguida.
  useEffect(() => {
    let vivo = true
    setCargando(true)
    const t = setTimeout(() => {
      const params = new URLSearchParams({ page: String(page) })
      if (texto) params.set("q", texto)
      api
        .get<PaginaClinicas>(`/clinica-publica/lista?${params.toString()}`)
        .then((d) => {
          if (!vivo) return
          setDatos(d)
          // El backend ajusta la página si quedó fuera de rango.
          if (d.page !== page) setPage(d.page)
        })
        .catch(() => {
          if (!vivo) return
          setDatos({ clinicas: [], total: 0, page: 1, pageSize: 8 })
          toast.error("No se pudieron cargar las clínicas")
        })
        .finally(() => vivo && setCargando(false))
    }, texto ? 300 : 0)
    return () => {
      vivo = false
      clearTimeout(t)
    }
  }, [texto, page])

  // Fase AF: profesionales por nombre o especialidad (desde 2 letras).
  useEffect(() => {
    let vivo = true
    if (texto.length < 2) {
      setProfs(null)
      return
    }
    const t = setTimeout(() => {
      api
        .get<BusquedaProfesionales>(`/clinica-publica/profesionales?q=${encodeURIComponent(texto)}`)
        .then((d) => vivo && setProfs(d))
        .catch(() => vivo && setProfs({ profesionales: [], total: 0 }))
    }, 300)
    return () => {
      vivo = false
      clearTimeout(t)
    }
  }, [texto])

  function buscar(valor: string) {
    setQ(valor)
    setPage(1)
  }

  const filtrando = texto !== ""
  const paginas = datos ? Math.max(1, Math.ceil(datos.total / datos.pageSize)) : 1
  const hayProfs = !!profs && profs.profesionales.length > 0
  const sinNada = filtrando && datos?.clinicas.length === 0 && (texto.length < 2 || (profs && !hayProfs))

  return (
    <div>
      <h2 className="text-lg font-semibold">¿Con quién o dónde querés atenderte?</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Buscá un profesional, una especialidad o una clínica.
      </p>

      <div className="relative mt-5">
        <Search
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden
        />
        <Input
          type="search"
          className="h-10 pl-9"
          placeholder="Ej.: cardiología, Ana Muñoz, Palermo…"
          aria-label="Buscar profesional, especialidad o clínica"
          value={q}
          maxLength={80}
          onChange={(e) => buscar(e.target.value)}
        />
      </div>

      {sinNada && (
        <div
          className="mt-5 rounded-lg border border-border bg-muted/40 p-4 text-sm text-muted-foreground"
          role="status"
        >
          No encontramos profesionales ni clínicas para «{texto}».{" "}
          <button
            type="button"
            className="font-medium text-primary underline-offset-4 hover:underline"
            onClick={() => buscar("")}
          >
            Ver todas las clínicas
          </button>
        </div>
      )}

      {/* Profesionales que coinciden */}
      {hayProfs && (
        <section className="mt-6" aria-labelledby="res-profesionales">
          <h3 id="res-profesionales" className="text-sm font-medium text-muted-foreground">
            Profesionales ({profs.total})
          </h3>
          <ul className="mt-2 grid gap-2">
            {profs.profesionales.map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => onVerPerfil(p)}
                  className="group w-full rounded-xl text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  <Card className="transition-[translate,box-shadow] duration-200 ease-out group-hover:-translate-y-0.5 group-hover:ring-primary/40 motion-reduce:group-hover:translate-y-0">
                    <CardContent className="flex items-center gap-4 p-4">
                      <AvatarProfesional nombre={p.nombre} foto={p.foto} />
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold break-words">{p.nombre}</p>
                        <p className="text-sm text-muted-foreground">{p.especialidades.join(" · ")}</p>
                        <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                          <Building2 className="size-3.5 shrink-0" />
                          <span className="min-w-0 truncate">{dondeAtiende(p)}</span>
                        </p>
                      </div>
                      <ArrowRight className="size-4 shrink-0 text-primary" />
                    </CardContent>
                  </Card>
                </button>
              </li>
            ))}
          </ul>
          {profs.total > profs.profesionales.length && (
            <p className="pt-3 text-sm text-muted-foreground">
              Mostramos {profs.profesionales.length} de {profs.total}. Escribí algo más para afinar la búsqueda.
            </p>
          )}
        </section>
      )}

      {/* Clínicas */}
      {datos === null ? (
        <div className="mt-5 grid gap-3">
          <Skeleton className="h-24 w-full rounded-xl" />
          <Skeleton className="h-24 w-full rounded-xl" />
        </div>
      ) : datos.clinicas.length === 0 ? (
        !filtrando && (
          <div
            className="mt-5 rounded-lg border border-border bg-muted/40 p-4 text-sm text-muted-foreground"
            role="status"
          >
            No hay clínicas tomando turnos online por el momento.
          </div>
        )
      ) : (
        <section className={hayProfs ? "mt-8" : "mt-5"} aria-labelledby={filtrando ? "res-clinicas" : undefined}>
          {filtrando && (
            <h3 id="res-clinicas" className="mb-2 text-sm font-medium text-muted-foreground">
              Clínicas ({datos.total})
            </h3>
          )}
          <ul
            className={`grid gap-3 transition-opacity ${cargando ? "opacity-60" : ""}`}
            aria-busy={cargando}
          >
            {datos.clinicas.map((c) => (
              <li key={c.slug}>
                <button
                  type="button"
                  onClick={() => onPickClinica(c.slug)}
                  className="group w-full rounded-xl text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  <Card className="transition-[translate,box-shadow] duration-200 ease-out group-hover:-translate-y-0.5 group-hover:ring-primary/40 motion-reduce:group-hover:translate-y-0">
                    <CardContent className="flex items-start gap-4 p-4 sm:p-5">
                      <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
                        <Building2 className="size-5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <h4 className="font-semibold break-words">{c.nombre}</h4>
                        <p className="mt-1 flex items-start gap-1.5 text-sm text-muted-foreground">
                          <MapPin className="mt-0.5 size-4 shrink-0" />
                          <span className="min-w-0 break-words">
                            {c.direccion || "Dirección no informada"}
                          </span>
                        </p>
                        {c.descripcion && (
                          <p className="mt-2 line-clamp-3 text-sm break-words whitespace-pre-line">
                            {c.descripcion}
                          </p>
                        )}
                      </div>
                      <ArrowRight className="mt-1 size-4 shrink-0 text-primary" />
                    </CardContent>
                  </Card>
                </button>
              </li>
            ))}
          </ul>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-4 text-sm text-muted-foreground">
            <span aria-live="polite">
              {datos.total} {datos.total === 1 ? "clínica" : "clínicas"}
              {paginas > 1 && ` · página ${datos.page} de ${paginas}`}
            </span>
            {paginas > 1 && (
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={datos.page <= 1 || cargando}
                  onClick={() => setPage(datos.page - 1)}
                >
                  <ChevronLeft /> Anterior
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={datos.page >= paginas || cargando}
                  onClick={() => setPage(datos.page + 1)}
                >
                  Siguiente <ChevronRight />
                </Button>
              </div>
            )}
          </div>
        </section>
      )}
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/* Elegir profesional dentro de la clínica (Fase AF)                          */
/* -------------------------------------------------------------------------- */
const PROFESIONALES_POR_PAGINA = 8
const TODAS = "todas"

function ElegirProfesional({
  lista,
  elegido,
  onElegir,
  onVerPerfil,
}: {
  lista: ProfesionalPublico[] | null
  elegido: ProfesionalPublico | null
  onElegir: (p: ProfesionalPublico | null) => void
  onVerPerfil: (p: ProfesionalPublico) => void
}) {
  const [busqueda, setBusqueda] = useState("")
  const [especialidad, setEspecialidad] = useState(TODAS)

  const especialidades = useMemo(
    () =>
      [...new Set((lista ?? []).flatMap((p) => p.especialidades))].sort((a, b) =>
        a.localeCompare(b, "es")
      ),
    [lista]
  )
  const q = normalizar(busqueda.trim())
  const filtrados = (lista ?? []).filter(
    (p) =>
      coincide(q, p.nombre, ...p.especialidades) &&
      (especialidad === TODAS || p.especialidades.includes(especialidad))
  )
  const pag = usePaginacion(filtrados, PROFESIONALES_POR_PAGINA)
  const hayFiltros = !!q || especialidad !== TODAS

  function filtrar(set: (v: string) => void) {
    return (v: string) => {
      set(v)
      pag.reiniciar()
    }
  }

  // Profesional ya elegido: se muestra solo, con la opción de cambiarlo.
  if (elegido) {
    return (
      <Card className="mt-6">
        <CardContent className="flex flex-wrap items-center gap-4 p-4 sm:p-6">
          <AvatarProfesional nombre={elegido.nombre} foto={elegido.foto} className="size-14" />
          <div className="min-w-0 flex-1 basis-40">
            <p className="text-xs font-medium text-muted-foreground">Profesional</p>
            <p className="font-semibold break-words">{elegido.nombre}</p>
            <p className="text-sm text-muted-foreground">{elegido.especialidades.join(" · ")}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="ghost" size="sm" onClick={() => onVerPerfil(elegido)}>
              Ver perfil
            </Button>
            <Button variant="outline" size="sm" onClick={() => onElegir(null)}>
              Cambiar
            </Button>
          </div>
        </CardContent>
      </Card>
    )
  }

  return (
    <Card className="mt-6">
      <CardContent className="p-4 sm:p-6">
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          <Stethoscope className="size-5 text-primary" /> Elegí el profesional
        </h2>

        {lista === null ? (
          <div className="mt-4 grid gap-2">
            <Skeleton className="h-16 w-full rounded-lg" />
            <Skeleton className="h-16 w-full rounded-lg" />
            <Skeleton className="h-16 w-full rounded-lg" />
          </div>
        ) : lista.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground" role="status">
            Esta clínica no tiene profesionales con turnos online por el momento.
          </p>
        ) : (
          <>
            {lista.length > 1 && (
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <Buscador
                  id="prof-buscar"
                  value={busqueda}
                  onChange={filtrar(setBusqueda)}
                  placeholder="Nombre o especialidad"
                />
                {especialidades.length > 1 && (
                  <Field label="Especialidad" htmlFor="prof-especialidad">
                    <SelectField
                      id="prof-especialidad"
                      value={especialidad}
                      onValueChange={filtrar(setEspecialidad)}
                      options={[
                        { value: TODAS, label: "Todas" },
                        ...especialidades.map((e) => ({ value: e, label: e })),
                      ]}
                    />
                  </Field>
                )}
              </div>
            )}

            <ul className="mt-4 divide-y divide-border rounded-lg border border-border">
              {pag.visibles.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center gap-3 px-3 py-3 sm:px-4">
                  <AvatarProfesional nombre={p.nombre} foto={p.foto} />
                  <div className="min-w-0 flex-1 basis-40">
                    <p className="font-medium break-words">{p.nombre}</p>
                    <p className="text-sm text-muted-foreground">{p.especialidades.join(" · ")}</p>
                  </div>
                  <div className="ml-auto flex gap-2">
                    <Button variant="ghost" size="sm" onClick={() => onVerPerfil(p)}>
                      Ver perfil
                    </Button>
                    <Button size="sm" onClick={() => onElegir(p)}>
                      Elegir
                    </Button>
                  </div>
                </li>
              ))}
              {filtrados.length === 0 && (
                <li className="px-4 py-3 text-sm text-muted-foreground">
                  Ningún profesional coincide con la búsqueda.
                </li>
              )}
            </ul>
            {filtrados.length > 0 && (
              <Paginacion
                {...pag}
                unidad={
                  hayFiltros
                    ? ["profesional encontrado", "profesionales encontrados"]
                    : ["profesional", "profesionales"]
                }
              />
            )}
          </>
        )}
      </CardContent>
    </Card>
  )
}

function ClinicaResumen({
  clinica,
  onCambiar,
}: {
  clinica: ClinicaPublica
  onCambiar: () => void
}) {
  return (
    <Card>
      <CardContent className="flex flex-wrap items-start gap-4 p-4 sm:p-6">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
          <Building2 className="size-5" />
        </span>
        <div className="min-w-0 flex-1 basis-48">
          <h2 className="text-lg font-semibold">{clinica.nombre}</h2>
          {clinica.direccion ? (
            <a
              href={mapsUrl(clinica.direccion)}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-1 inline-flex items-start gap-1.5 text-sm text-primary underline-offset-4 hover:underline"
            >
              <MapPin className="mt-0.5 size-4 shrink-0" />
              <span className="min-w-0 break-words">{clinica.direccion}</span>
              <span className="sr-only"> (abre Google Maps)</span>
            </a>
          ) : (
            <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">
              <MapPin className="size-4" /> Dirección no informada
            </p>
          )}
          {clinica.descripcion && (
            <p className="mt-3 text-sm break-words whitespace-pre-line text-muted-foreground">
              {clinica.descripcion}
            </p>
          )}
        </div>
        <Button variant="outline" size="sm" onClick={onCambiar}>
          Cambiar clínica
        </Button>
      </CardContent>
    </Card>
  )
}

/* -------------------------------------------------------------------------- */
/* Reservar                                                                   */
/* -------------------------------------------------------------------------- */
function ReservarForm({
  profId,
  profName,
  clinica,
  clinicaInfo,
  prefillName,
  prefillEmail,
  lockEmail,
  pideConsentimiento,
}: {
  profId: string
  profName: string
  clinica: string
  clinicaInfo: ClinicaPublica | null
  prefillName: string
  prefillEmail: string
  lockEmail: boolean
  pideConsentimiento: boolean
}) {
  // Fecha de HOY en Argentina (no en UTC: después de las 21 h, toISOString ya da mañana).
  const today = hoyAR()
  const [date, setDate] = useState("")
  const [slots, setSlots] = useState<string[]>([])
  const [slot, setSlot] = useState("")
  const [loadingSlots, setLoadingSlots] = useState(false)
  const [nearest, setNearest] = useState("")

  const [name, setName] = useState(prefillName)
  const [email, setEmail] = useState(prefillEmail)
  const [code, setCode] = useState("+54")
  const [number, setNumber] = useState("")
  const [acepta, setAcepta] = useState(false)
  const [aceptaError, setAceptaError] = useState<string | undefined>()

  // La sesión (useUser) llega async: si aparece un dato de perfil, lo prellenamos.
  useEffect(() => {
    if (prefillName) setName(prefillName)
  }, [prefillName])
  useEffect(() => {
    if (prefillEmail) setEmail(prefillEmail)
  }, [prefillEmail])

  const [confirmOpen, setConfirmOpen] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  // Los horarios son por clínica: un profesional puede atender en varias.
  function slotsUrl(d: string) {
    const q = `date=${encodeURIComponent(d)}&profId=${encodeURIComponent(profId)}`
    return `/available-slots?${q}${clinica ? `&clinica=${encodeURIComponent(clinica)}` : ""}`
  }

  useEffect(() => {
    if (!date) return
    setLoadingSlots(true)
    setSlot("")
    api
      .get<string[]>(
        slotsUrl(date)
      )
      .then((s) => {
        const arr = Array.isArray(s) ? [...s].sort() : []
        setSlots(arr)
        if (arr.length) setNearest(`Turno más cercano: ${formatSlotLocal(arr[0])}hs`)
        else {
          setNearest("No hay turnos ese día. Buscando el más cercano…")
          searchNearest()
        }
      })
      .catch(() => toast.error("No se pudieron cargar los horarios"))
      .finally(() => setLoadingSlots(false))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date, profId])

  async function searchNearest() {
    let d = hoyAR()
    for (let i = 0; i < 60; i++) {
      try {
        const s = await api.get<string[]>(
          slotsUrl(d)
        )
        if (Array.isArray(s) && s.length) {
          setNearest(`Turno más cercano: ${formatSlotLocal([...s].sort()[0])}hs`)
          return
        }
      } catch {
        return
      }
      d = sumarDias(d, 1)
    }
    setNearest("No se encontraron turnos disponibles próximamente.")
  }

  function openConfirm(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim() || !email.trim() || !slot) {
      toast.warning("Completá nombre, email y elegí un horario.")
      return
    }
    if (pideConsentimiento && !acepta) {
      setAceptaError(CONSENTIMIENTO_REQUERIDO)
      document.getElementById("consentimiento-turno")?.focus()
      return
    }
    if (new Date(slot) < new Date()) {
      toast.error("No podés elegir una fecha pasada.")
      return
    }
    setConfirmOpen(true)
  }

  async function confirmar() {
    setSubmitting(true)
    const start = new Date(slot)
    try {
      const res = await api.post<{ success?: boolean }>("/create-event", {
        summary: `Cita con ${name}`,
        name,
        start: {
          dateTime: start.toISOString(),
          timeZone: "America/Argentina/Buenos_Aires",
        },
        end: {
          dateTime: new Date(start.getTime() + 30 * 60000).toISOString(),
          timeZone: "America/Argentina/Buenos_Aires",
        },
        email,
        // Teléfono opcional: solo se envía si se cargó (minimización de datos).
        number: number.trim() || undefined,
        numberCode: number.trim() ? code : undefined,
        profId,
        clinica: clinica || undefined,
        aceptaTerminos: pideConsentimiento ? acepta : undefined,
        versionLegal: pideConsentimiento ? LEGAL_VERSION : undefined,
      })
      if (res.success) {
        setConfirmOpen(false)
        toast.success("¡Turno agendado con éxito!")
        setDate("")
        setSlot("")
        setSlots([])
        setName("")
        setEmail("")
        setNumber("")
        setAcepta(false)
      } else {
        toast.error("Turno no agendado. Intentá de nuevo.")
      }
    } catch (err) {
      toast.error(
        err instanceof ApiError ? err.message : "Turno no agendado."
      )
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Card className="mt-6">
      <CardContent className="p-4 sm:p-6">
        <h2 className="text-lg font-semibold">Datos del turno</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Con {profName}. Elegí la fecha y completá tus datos.
        </p>

        <form onSubmit={openConfirm} className="mt-5 space-y-4" noValidate>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Fecha" htmlFor="date" required>
              <Input
                id="date"
                type="date"
                min={today}
                className="h-10"
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </Field>
            <Field label="Horario disponible" htmlFor="slot" required>
              <SelectField
                id="slot"
                value={slot}
                onValueChange={setSlot}
                options={slots.map((s) => ({
                  value: s,
                  label: formatSlotLocal(s),
                }))}
                disabled={!date || loadingSlots || !slots.length}
                placeholder={
                  !date
                    ? "Elegí una fecha"
                    : loadingSlots
                      ? "Cargando…"
                      : slots.length
                        ? "Seleccionar…"
                        : "Sin turnos ese día"
                }
              />
            </Field>
          </div>
          {nearest && (
            <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
              <CalendarClock className="size-4 text-primary" /> {nearest}
            </p>
          )}

          <Field label="Nombre y apellido" htmlFor="name" required>
            <Input
              id="name"
              autoComplete="name"
              className="h-10"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </Field>
          <Field label="Email" htmlFor="email" required>
            <Input
              id="email"
              type="email"
              autoComplete="email"
              className="h-10"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              readOnly={lockEmail}
              aria-readonly={lockEmail}
            />
            {lockEmail && (
              <p className="mt-1 text-xs text-muted-foreground">
                Usamos el email de tu cuenta. El turno queda asociado a ella.
              </p>
            )}
          </Field>

          <div className="grid gap-4 sm:grid-cols-[minmax(0,12rem)_1fr]">
            <Field label="Código de país" htmlFor="code">
              <SelectField
                id="code"
                value={code}
                onValueChange={setCode}
                options={COUNTRIES.map((c) => ({
                  value: c.code,
                  label: `${c.name} (${c.code})`,
                }))}
              />
            </Field>
            <Field
              label="Teléfono (opcional)"
              htmlFor="number"
              hint="Para que el consultorio pueda avisarte si hay cambios."
            >
              <Input
                id="number"
                type="tel"
                autoComplete="tel-national"
                className="h-10"
                value={number}
                onChange={(e) => setNumber(e.target.value)}
              />
            </Field>
          </div>

          {pideConsentimiento && (
            <Consentimiento
              id="consentimiento-turno"
              checked={acepta}
              onCheckedChange={(v) => {
                setAcepta(v)
                if (v) setAceptaError(undefined)
              }}
              error={aceptaError}
              salud
            />
          )}

          <Button type="submit" size="lg" className="w-full">
            <CalendarPlus />
            Revisar y confirmar turno
          </Button>
        </form>
      </CardContent>

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirmá tu turno</DialogTitle>
            <DialogDescription>
              Revisá que los datos sean correctos antes de agendar.
            </DialogDescription>
          </DialogHeader>
          <dl className="space-y-2 text-sm">
            {clinicaInfo && <Row label="Clínica" value={clinicaInfo.nombre} />}
            {clinicaInfo?.direccion && (
              <Row label="Dirección" value={clinicaInfo.direccion} />
            )}
            <Row label="Profesional" value={profName} />
            <Row label="Fecha y hora" value={slot ? `${formatSlotLocal(slot)}hs` : "—"} />
            <Row label="Nombre" value={name} />
            <Row label="Email" value={email} />
            <Row label="Teléfono" value={number.trim() ? `${code} ${number}` : "—"} />
          </dl>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setConfirmOpen(false)}
              disabled={submitting}
            >
              Volver
            </Button>
            <Button onClick={confirmar} disabled={submitting}>
              {submitting ? <Loader2 className="animate-spin" /> : <CalendarPlus />}
              Confirmar turno
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-right font-medium">{value}</dd>
    </div>
  )
}

