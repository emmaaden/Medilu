import { useEffect, useMemo, useRef, useState } from "react"
import { Link, Navigate } from "react-router-dom"
import { toast } from "sonner"
import {
  Loader2,
  Download,
  FileText,
  User,
  ArrowLeft,
  FileJson,
  Tags,
  KeyRound,
  Link2,
  Info,
  Search,
  ChevronDown,
  IdCard,
  FolderOpen,
} from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion"
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Field } from "@/components/form/Field"
import { SelectField } from "@/components/form/SelectField"
import { Container, PageHero } from "@/components/site/Section"
import { Paginacion } from "@/components/site/Paginacion"
import { api, ApiError } from "@/lib/api"
import { useUser } from "@/hooks/useUser"
import { downloadPatientHistoryPdf, type HistoryEntry, type Paciente } from "@/lib/patientPdf"
import { Odontogram } from "@/components/dashboard/Odontogram"
import { TarjetaPediatrica } from "@/components/dashboard/pediatria/PanelPediatrico"
import type { DatosPediatricos } from "@/lib/pediatria/tipos"
import { CodificacionResumen } from "@/components/form/CodificacionEditor"
import { ACCION_LABEL } from "@/lib/auditoria"
import { formatFechaHora } from "@/lib/fecha"
import { SkeletonLista, SkeletonTarjetas, PageSkeleton } from "@/components/site/Skeletons"
import { PedirCopiaHC } from "@/components/PedirCopiaHC"
import { DocumentosCompartidos } from "@/components/DocumentosCompartidos"

type Acceso = { id: number; fecha: string; actor: string; rol: string; accion: string; clinica?: string }
type Pediatria = DatosPediatricos & { nombre: string; sexo: string; fechaNacimientoIso: string }

const CONSULTAS_POR_PAGINA = 10
const ACCESOS_POR_PAGINA = 15
// Valor "sin filtro" de los Select (Radix no admite value="").
const TODAS = "todas"

/** "A", "A y B", "A, B y C". */
function enumerar(nombres: string[]) {
  if (nombres.length < 2) return nombres.join("")
  return `${nombres.slice(0, -1).join(", ")} y ${nombres[nombres.length - 1]}`
}

/** Año de una fecha ya formateada ("12/11/2026 10:30"). */
function anioDe(fecha: string) {
  return fecha.match(/\b(\d{4})\b/)?.[1] ?? ""
}

/** Texto en minúsculas y sin tildes, para buscar "diagnostico" y encontrar "Diagnóstico". */
function normalizar(s: string) {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
}

function textoBuscable(e: HistoryEntry) {
  return normalizar(
    [
      e.diagnostico,
      e.sintomas,
      e.tratamiento,
      e.area,
      e.profesional,
      e.clinica,
      ...(e.diagnosticos ?? []).map((d) => `${d.codigo} ${d.descripcion}`),
      ...(e.practicas ?? []).map((p) => `${p.codigo} ${p.descripcion}`),
    ]
      .filter(Boolean)
      .join(" ")
  )
}

/** Lleva la vista al principio de la lista al cambiar de página. */
function useSubirAlCambiar(dep: unknown) {
  const ref = useRef<HTMLDivElement>(null)
  const primera = useRef(true)
  useEffect(() => {
    if (primera.current) {
      primera.current = false
      return
    }
    ref.current?.scrollIntoView({ behavior: "smooth", block: "start" })
  }, [dep])
  return ref
}

const ROL_LABEL: Record<string, string> = {
  admin: "Administración",
  profesional: "Profesional",
  auditor: "Auditoría médica",
  recepcion: "Recepción",
}

/* ============================== Encabezado ============================== */

function Encabezado({
  paciente,
  onVerDatos,
  onDescargarJson,
}: {
  paciente: Paciente
  onVerDatos: () => void
  onDescargarJson: () => void
}) {
  const resumen = [
    paciente.dni && `DNI ${paciente.dni}`,
    paciente.obraSocial,
    (paciente.clinicas?.length ?? 0) > 1 && `${paciente.clinicas!.length} lugares de atención`,
  ].filter(Boolean)

  return (
    <Card>
      <CardContent className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:p-6">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <div className="grid size-12 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
            <User className="size-6" />
          </div>
          <div className="min-w-0">
            <h2 className="truncate text-xl font-semibold">{paciente.fullName}</h2>
            {resumen.length > 0 && (
              <p className="text-sm text-muted-foreground">{resumen.join(" · ")}</p>
            )}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={onVerDatos}>
            <IdCard /> Mis datos
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button>
                <Download /> Descargar <ChevronDown />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => downloadPatientHistoryPdf(paciente)}>
                <FileText /> PDF para leer o imprimir
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={onDescargarJson}>
                <FileJson /> JSON (datos completos)
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </CardContent>
    </Card>
  )
}

function MisDatos({
  paciente,
  open,
  onOpenChange,
}: {
  paciente: Paciente
  open: boolean
  onOpenChange: (o: boolean) => void
}) {
  const grupos: { titulo: string; filas: [string, string | number | undefined][] }[] = [
    {
      titulo: "Datos personales",
      filas: [
        ["DNI", paciente.dni],
        ["Fecha de nacimiento", paciente.fechaNacimiento],
        ["Edad", paciente.edad],
        ["Sexo", paciente.sexo],
      ],
    },
    {
      titulo: "Contacto",
      filas: [
        ["Teléfono", paciente.telefono],
        ["Email", paciente.email],
        ["Dirección", paciente.direccion],
      ],
    },
    {
      titulo: "Cobertura",
      filas: [
        ["Obra social", paciente.obraSocial],
        ["N.º de afiliado", paciente.nroAfiliado],
        ["Plan", paciente.plan],
      ],
    },
    {
      titulo: "Historia clínica",
      filas: [
        ["Fecha de apertura", paciente.fechaApertura],
        // Fase O: la historia junta los registros de todas sus clínicas.
        ...((paciente.clinicas?.length ?? 0) > 0
          ? ([["Lugares de atención", enumerar(paciente.clinicas!)]] as [string, string][])
          : []),
      ],
    },
  ]

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="overflow-y-auto">
        <SheetHeader>
          <SheetTitle>Mis datos</SheetTitle>
          <SheetDescription>
            Los datos que cargó tu lugar de atención. Si algo está mal, avisales en tu próxima consulta.
          </SheetDescription>
        </SheetHeader>
        <div className="space-y-6 px-4 pb-6">
          {grupos.map((g) => (
            <section key={g.titulo}>
              <h3 className="text-sm font-semibold">{g.titulo}</h3>
              <dl className="mt-2 divide-y divide-border rounded-lg border border-border">
                {g.filas.map(([label, valor]) => (
                  <div key={label} className="flex justify-between gap-4 px-3 py-2 text-sm">
                    <dt className="text-muted-foreground">{label}</dt>
                    <dd className="text-right break-words">{valor || "—"}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>
      </SheetContent>
    </Sheet>
  )
}

/* =============================== Consultas =============================== */

function DetalleConsulta({ e }: { e: HistoryEntry }) {
  const filas: [string, string][] = [
    ["Síntomas", e.sintomas],
    ["Diagnóstico", e.diagnostico],
    ["Tratamiento", e.tratamiento],
  ]
  return (
    <div className="space-y-4">
      <dl className="space-y-2 text-sm">
        {filas.map(([label, valor]) => (
          <div key={label}>
            <dt className="font-medium text-muted-foreground">{label}</dt>
            <dd className="whitespace-pre-line">{valor || "—"}</dd>
          </div>
        ))}
      </dl>
      {((e.diagnosticos?.length ?? 0) > 0 || (e.practicas?.length ?? 0) > 0) && (
        <div className="border-t border-border pt-4">
          <p className="mb-2 flex items-center gap-1.5 text-sm font-medium text-muted-foreground">
            <Tags className="size-4" /> Codificación
          </p>
          <CodificacionResumen diagnosticos={e.diagnosticos} practicas={e.practicas} />
        </div>
      )}
      {e.dientes && e.dientes.length > 0 && (
        <div className="border-t border-border pt-4">
          <p className="mb-2 text-sm font-medium text-muted-foreground">Odontograma</p>
          <Odontogram value={e.dientes} readOnly />
        </div>
      )}
    </div>
  )
}

function Consultas({ paciente, onIrADocumentos }: { paciente: Paciente; onIrADocumentos: () => void }) {
  const [busqueda, setBusqueda] = useState("")
  const [clinica, setClinica] = useState(TODAS)
  const [anio, setAnio] = useState(TODAS)
  const [page, setPage] = useState(1)
  const arriba = useSubirAlCambiar(page)

  // De la más nueva a la más vieja (el backend las manda en orden cronológico).
  const consultas = useMemo(
    () =>
      (paciente.history ?? [])
        .map((e, i) => ({ e, id: i, anio: anioDe(e.fecha), texto: textoBuscable(e) }))
        .reverse(),
    [paciente.history]
  )
  const clinicas = useMemo(
    () => [...new Set(consultas.map((c) => c.e.clinica).filter(Boolean) as string[])].sort(),
    [consultas]
  )
  const anios = useMemo(
    () => [...new Set(consultas.map((c) => c.anio).filter(Boolean))].sort().reverse(),
    [consultas]
  )

  const q = normalizar(busqueda.trim())
  const filtradas = consultas.filter(
    (c) =>
      (!q || c.texto.includes(q)) &&
      (clinica === TODAS || c.e.clinica === clinica) &&
      (anio === TODAS || c.anio === anio)
  )
  const paginas = Math.max(1, Math.ceil(filtradas.length / CONSULTAS_POR_PAGINA))
  const pagina = Math.min(page, paginas)
  const visibles = filtradas.slice((pagina - 1) * CONSULTAS_POR_PAGINA, pagina * CONSULTAS_POR_PAGINA)
  const hayFiltros = !!q || clinica !== TODAS || anio !== TODAS
  const aPedido = paciente.clinicasASolicitud ?? []

  function filtrar(set: (v: string) => void) {
    return (v: string) => {
      set(v)
      setPage(1)
    }
  }

  function limpiar() {
    setBusqueda("")
    setClinica(TODAS)
    setAnio(TODAS)
    setPage(1)
  }

  return (
    <div ref={arriba} className="scroll-mt-24 space-y-4">
      {/* Fase AE: de estas clínicas ve solo lo compartido y pide la copia. */}
      {aPedido.length > 0 && (
        <Alert>
          <Info />
          <AlertDescription className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <span>
              {enumerar(aPedido)} {aPedido.length === 1 ? "comparte" : "comparten"} tu historia clínica a
              pedido: sus consultas no aparecen acá. Mirá lo que te compartieron o pedí la copia completa.
            </span>
            <Button variant="outline" size="sm" className="shrink-0" onClick={onIrADocumentos}>
              <FolderOpen /> Ir a Documentos
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {consultas.length === 0 ? (
        <Card>
          <CardContent className="p-6 text-center text-sm text-muted-foreground">
            {aPedido.length > 0 ? "No hay consultas para mostrar acá." : "Todavía no hay consultas registradas."}
          </CardContent>
        </Card>
      ) : (
        <>
          {consultas.length > 1 && (
            <div className="grid gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]">
              <Field label="Buscar" htmlFor="hc-buscar" className="sm:col-span-1">
                <InputGroup className="h-10">
                  <InputGroupAddon>
                    <Search />
                  </InputGroupAddon>
                  <InputGroupInput
                    id="hc-buscar"
                    type="search"
                    placeholder="Diagnóstico, síntoma, profesional…"
                    value={busqueda}
                    onChange={(ev) => filtrar(setBusqueda)(ev.target.value)}
                  />
                </InputGroup>
              </Field>
              {clinicas.length > 1 && (
                <Field label="Lugar de atención" htmlFor="hc-clinica">
                  <SelectField
                    id="hc-clinica"
                    value={clinica}
                    onValueChange={filtrar(setClinica)}
                    options={[
                      { value: TODAS, label: "Todos" },
                      ...clinicas.map((c) => ({ value: c, label: c })),
                    ]}
                  />
                </Field>
              )}
              {anios.length > 1 && (
                <Field label="Año" htmlFor="hc-anio">
                  <SelectField
                    id="hc-anio"
                    value={anio}
                    onValueChange={filtrar(setAnio)}
                    options={[{ value: TODAS, label: "Todos" }, ...anios.map((a) => ({ value: a, label: a }))]}
                  />
                </Field>
              )}
            </div>
          )}

          {filtradas.length === 0 ? (
            <Card>
              <CardContent className="flex flex-col items-center gap-3 p-6 text-center text-sm text-muted-foreground">
                Ninguna consulta coincide con lo que buscaste.
                <Button variant="outline" size="sm" onClick={limpiar}>
                  Limpiar filtros
                </Button>
              </CardContent>
            </Card>
          ) : (
            <>
              <Card className="py-0">
                <CardContent className="p-0">
                  <Accordion key={`${pagina}-${q}-${clinica}-${anio}`} type="multiple">
                    {visibles.map(({ e, id }) => (
                      <AccordionItem key={id} value={String(id)} className="px-4 sm:px-5">
                        <AccordionTrigger className="gap-3 py-4 hover:no-underline">
                          <span className="min-w-0 flex-1">
                            <span className="line-clamp-2 text-base font-medium">
                              {e.diagnostico || e.area || "Consulta"}
                            </span>
                            <span className="mt-1 block text-sm font-normal text-muted-foreground">
                              {[`${e.fecha} hs`, e.area, e.profesional, e.clinica].filter(Boolean).join(" · ")}
                            </span>
                            {e.importado && (
                              <Badge
                                variant="outline"
                                className="mt-2 font-normal"
                                title="Vino de otro sistema: la fecha y el profesional son los del archivo importado."
                              >
                                Importado de otro sistema
                              </Badge>
                            )}
                          </span>
                        </AccordionTrigger>
                        <AccordionContent className="pb-5">
                          <DetalleConsulta e={e} />
                        </AccordionContent>
                      </AccordionItem>
                    ))}
                  </Accordion>
                </CardContent>
              </Card>
              <Paginacion
                page={pagina}
                total={filtradas.length}
                pageSize={CONSULTAS_POR_PAGINA}
                onPage={setPage}
                unidad={hayFiltros ? ["consulta encontrada", "consultas encontradas"] : ["consulta", "consultas"]}
                className="pt-0"
              />
            </>
          )}
        </>
      )}
    </div>
  )
}

/* =============================== Accesos =============================== */

/** Fase K: quién accedió a la historia clínica del paciente (bitácora). */
function AccesosHistoria() {
  const [accesos, setAccesos] = useState<Acceso[] | null>(null)
  const [page, setPage] = useState(1)
  const arriba = useSubirAlCambiar(page)

  useEffect(() => {
    api
      .get<{ accesos: Acceso[] }>("/api/mi-cuenta/accesos")
      .then((d) => setAccesos(d.accesos || []))
      .catch(() => setAccesos([]))
  }, [])

  const visibles = (accesos ?? []).slice((page - 1) * ACCESOS_POR_PAGINA, page * ACCESOS_POR_PAGINA)

  return (
    <div ref={arriba} className="scroll-mt-24 space-y-4">
      <p className="text-sm text-muted-foreground">
        Cada vez que alguien de un lugar de atención abre, carga o audita tu historia queda registrado acá.
      </p>
      {accesos === null ? (
        <SkeletonLista accion={false} />
      ) : accesos.length === 0 ? (
        <Card>
          <CardContent className="p-6 text-center text-sm text-muted-foreground">
            Todavía no hay accesos registrados.
          </CardContent>
        </Card>
      ) : (
        <>
          <Card className="py-0">
            <CardContent className="p-0">
              <ul className="divide-y divide-border">
                {visibles.map((a) => (
                  <li
                    key={a.id}
                    className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-4 py-3 text-sm"
                  >
                    <span>
                      <span className="font-medium">{a.actor || "Personal de la clínica"}</span>
                      {a.rol && <span className="text-muted-foreground"> · {ROL_LABEL[a.rol] ?? a.rol}</span>}
                      <span className="block text-muted-foreground">
                        {ACCION_LABEL[a.accion] ?? a.accion}
                        {a.clinica && ` · ${a.clinica}`}
                      </span>
                    </span>
                    <span className="text-xs whitespace-nowrap text-muted-foreground">{formatFechaHora(a.fecha)}</span>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
          <Paginacion
            page={page}
            total={accesos.length}
            pageSize={ACCESOS_POR_PAGINA}
            onPage={setPage}
            unidad={["acceso", "accesos"]}
            className="pt-0"
          />
        </>
      )}
    </div>
  )
}

/* ============================== Vincular ============================== */

/**
 * Fase V: el paciente suma la historia que le cargaron en un consultorio sin su email,
 * con el código que le dio el profesional. Se muestra siempre (no depende del DNI).
 */
function VincularHistoria({ onVinculada }: { onVinculada: () => void }) {
  const [open, setOpen] = useState(false)
  const [codigo, setCodigo] = useState("")
  const [enviando, setEnviando] = useState(false)

  async function vincular(e: React.FormEvent) {
    e.preventDefault()
    if (!codigo.trim()) {
      toast.warning("Ingresá el código que te dio tu profesional.")
      return
    }
    setEnviando(true)
    try {
      const r = await api.post<{ clinica?: string }>("/api/mi-cuenta/vincular-historia", { codigo: codigo.trim() })
      toast.success(r.clinica ? `Sumamos tu historia de ${r.clinica}.` : "Sumamos tu historia clínica.")
      setOpen(false)
      setCodigo("")
      onVinculada()
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "No se pudo vincular la historia clínica.")
    } finally {
      setEnviando(false)
    }
  }

  return (
    <>
      <Card className="mt-8">
        <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <div>
            <p className="font-medium">¿Te atendiste en un consultorio que usa Medilu?</p>
            <p className="text-sm text-muted-foreground">
              Si no ves esa historia acá, pedile a tu profesional tu código de vinculación.
            </p>
          </div>
          <Button variant="outline" onClick={() => setOpen(true)}>
            <Link2 /> Vincular historia
          </Button>
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Vincular historia clínica</DialogTitle>
            <DialogDescription>
              Ingresá el código que te dio tu profesional. Tiene que ser de una historia cargada con tu
              mismo DNI.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={vincular} className="space-y-4">
            <Field label="Código de vinculación" htmlFor="codigo-vinculacion" required>
              <Input
                id="codigo-vinculacion"
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                placeholder="ABCD-1234"
                className="h-10 font-mono uppercase tracking-wider"
                value={codigo}
                onChange={(e) => setCodigo(e.target.value)}
              />
            </Field>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={enviando}>
                {enviando ? <Loader2 className="animate-spin" /> : <KeyRound />}
                Vincular
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  )
}

/* ================================ Página ================================ */

export default function MiHistoria() {
  const { user, loading: loadingUser } = useUser()
  const [paciente, setPaciente] = useState<Paciente | null>(null)
  const [loading, setLoading] = useState(true)
  const [pediatria, setPediatria] = useState<Pediatria | null>(null)
  const [tab, setTab] = useState("consultas")
  const [verDatos, setVerDatos] = useState(false)

  const esPaciente = user?.role === "paciente"

  function cargarHistoria() {
    api
      .get<Paciente>("/api/mi-cuenta/historia")
      .then((d) => setPaciente(d))
      .catch(() => toast.error("No se pudo cargar tu historia clínica."))
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    if (!esPaciente) return
    cargarHistoria()
    // Fase Z: curvas de crecimiento, vacunas y desarrollo (solo si hay datos).
    api
      .get<Pediatria>("/api/mi-cuenta/pediatria")
      .then(setPediatria)
      .catch(() => setPediatria(null))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [esPaciente])

  async function descargarJson() {
    try {
      const res = await fetch("/api/mi-cuenta/historia/export", {
        credentials: "include",
      })
      if (!res.ok) throw new Error()
      const blob = await res.blob()
      const cd = res.headers.get("Content-Disposition") || ""
      const m = cd.match(/filename="?([^"]+)"?/)
      const url = URL.createObjectURL(blob)
      const a = document.createElement("a")
      a.href = url
      a.download = m?.[1] || "mi-historia-clinica.json"
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)
    } catch {
      toast.error("No se pudo descargar el archivo.")
    }
  }

  if (loadingUser) {
    return <PageSkeleton />
  }
  if (!user || !esPaciente) {
    return <Navigate to="/login" replace />
  }

  const hayPediatria =
    !!pediatria?.fechaNacimientoIso &&
    !!(pediatria.perinatal || pediatria.mediciones.length || pediatria.vacunas.length || pediatria.hitos.length)
  const totalConsultas = paciente?.history?.length ?? 0

  return (
    <>
      <PageHero
        eyebrow="Mi cuenta"
        title="Mi historia clínica"
        description="Tus consultas, los documentos que te compartieron y quién accedió a tu historia."
      />

      <Container className="py-12">
        <div className="mx-auto max-w-3xl">
          <Button asChild variant="ghost" className="mb-6">
            <Link to="/mis-turnos">
              <ArrowLeft /> Volver a mi cuenta
            </Link>
          </Button>

          {loading ? (
            <SkeletonTarjetas />
          ) : !paciente ? (
            <Card>
              <CardContent className="p-6 text-center text-sm text-muted-foreground">
                No pudimos cargar tu historia clínica.
              </CardContent>
            </Card>
          ) : (
            <>
              <Encabezado paciente={paciente} onVerDatos={() => setVerDatos(true)} onDescargarJson={descargarJson} />
              <MisDatos paciente={paciente} open={verDatos} onOpenChange={setVerDatos} />

              <Tabs value={tab} onValueChange={setTab} className="mt-8 gap-4">
                <div className="overflow-x-auto overflow-y-hidden border-b border-border">
                  <TabsList variant="line">
                    <TabsTrigger value="consultas">
                      Consultas
                      {totalConsultas > 0 && (
                        <Badge variant="secondary" className="font-normal">
                          {totalConsultas}
                        </Badge>
                      )}
                    </TabsTrigger>
                    <TabsTrigger value="documentos">Documentos</TabsTrigger>
                    {hayPediatria && <TabsTrigger value="crecimiento">Crecimiento</TabsTrigger>}
                    <TabsTrigger value="accesos">Accesos</TabsTrigger>
                  </TabsList>
                </div>

                <TabsContent value="consultas">
                  <Consultas paciente={paciente} onIrADocumentos={() => setTab("documentos")} />
                </TabsContent>

                {/* Fase AE: lo que le compartieron y pedir la copia (Ley 26.529, art. 14). */}
                <TabsContent value="documentos" className="[&>*:first-child]:mt-0">
                  <DocumentosCompartidos />
                  <PedirCopiaHC />
                  <VincularHistoria onVinculada={cargarHistoria} />
                </TabsContent>

                {hayPediatria && pediatria && (
                  <TabsContent value="crecimiento">
                    <TarjetaPediatrica
                      nombre={pediatria.nombre}
                      nacimiento={pediatria.fechaNacimientoIso}
                      sexo={pediatria.sexo}
                      datos={pediatria}
                      readOnly
                    />
                  </TabsContent>
                )}

                <TabsContent value="accesos">
                  <AccesosHistoria />
                </TabsContent>
              </Tabs>
            </>
          )}
        </div>
      </Container>
    </>
  )
}
