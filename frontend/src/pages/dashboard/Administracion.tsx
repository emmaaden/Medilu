import { useCallback, useEffect, useMemo, useState } from "react"
import { Navigate } from "react-router-dom"
import { useTabUrl } from "@/hooks/useTabUrl"
import { toast } from "sonner"
import {
  Users,
  KeyRound,
  Plus,
  Trash2,
  Loader2,
  ShieldCheck,
  Stethoscope,
  ClipboardList,
  MoreVertical,
  Copy,
  Check,
  ClipboardCheck,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Label } from "@/components/ui/label"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Container } from "@/components/site/Section"
import { Paginacion } from "@/components/site/Paginacion"
import { Field } from "@/components/form/Field"
import { SelectField } from "@/components/form/SelectField"
import { Buscador } from "@/components/form/Buscador"
import { CatalogosClinica } from "@/components/dashboard/CatalogosClinica"
import { DatosClinica } from "@/components/dashboard/DatosClinica"
import { useObrasSociales } from "@/lib/catalogos"
import { api, ApiError } from "@/lib/api"
import { coincide, normalizar } from "@/lib/texto"
import { usePaginacion } from "@/hooks/usePaginacion"
import { useAuth } from "@/contexts/AuthContext"
import { tieneFeature } from "@/lib/planes"
import { FeatureGate } from "@/components/dashboard/PlanGate"
import { PageSkeleton } from "@/components/site/Skeletons"

type Rol = "admin" | "profesional" | "recepcion" | "auditor"

type Miembro = {
  id: number
  personaId: number
  nombre: string | null
  apellido: string | null
  email: string | null
  dni: string | null
  matricula: string | null
  rol: Rol
  alcanceObraSocial: string | null
  alcanceIdObraSocial: number | null
  activo: boolean
  esYo: boolean
}

type Codigo = {
  id: number
  codigo: string
  usado: boolean
  /** Sin usar y con más de 30 días: ya no sirve para registrarse. */
  vencido?: boolean
  rol?: "profesional" | "recepcion" | "auditor"
  alcance_obra_social?: string | null
  creado_en?: string
}

type RolCodigo = NonNullable<Codigo["rol"]>
type EstadoCodigo = "disponible" | "usado" | "vencido"

const ROL_CODIGO_LABEL: Record<RolCodigo, string> = {
  profesional: "Profesional",
  recepcion: "Recepción",
  auditor: "Auditoría",
}

// Fase J: el alcance del auditor se define para un miembro (al asignarle el rol o
// después) o para un código de auditor (lo hereda quien se registre con él).
type AlcanceDestino = { tipo: "miembro"; miembro: Miembro } | { tipo: "codigo" }

// Texto del alcance para listar. null = auditor interno (toda la clínica).
const alcanceLabel = (os: string | null | undefined) =>
  os ? `solo ${os}` : "interna (toda la clínica)"

const ROL_META: Record<Rol, { label: string; icon: typeof ShieldCheck }> = {
  admin: { label: "Administrador/a", icon: ShieldCheck },
  profesional: { label: "Profesional", icon: Stethoscope },
  recepcion: { label: "Recepción", icon: ClipboardList },
  auditor: { label: "Auditoría", icon: ClipboardCheck },
}

const POR_PAGINA = 10
// Valor "sin filtro" de los Select (Radix no admite value="").
const TODOS = "todos"

const nombreDe = (m: Miembro) =>
  [m.nombre, m.apellido].filter(Boolean).join(" ") || m.email || "Sin nombre"

const estadoDe = (c: Codigo): EstadoCodigo => (c.usado ? "usado" : c.vencido ? "vencido" : "disponible")

/** Etiqueta de un filtro con su cantidad: "Disponibles (4)". */
const conCuenta = (label: string, n: number) => `${label} (${n})`

/* ================================ Equipo ================================ */

function EquipoCard({
  miembros,
  accion,
  rolesDisponibles,
  onCambiar,
  onAlcance,
}: {
  miembros: Miembro[]
  accion: number | null
  rolesDisponibles: Rol[]
  onCambiar: (m: Miembro, patch: { activo?: boolean; rol?: Rol }) => void
  onAlcance: (m: Miembro) => void
}) {
  const [busqueda, setBusqueda] = useState("")
  const [rol, setRol] = useState(TODOS)
  const [estado, setEstado] = useState(TODOS)

  // Vos primero, después los activos, por apellido y nombre.
  const ordenados = useMemo(
    () =>
      [...miembros].sort(
        (a, b) =>
          Number(b.esYo) - Number(a.esYo) ||
          Number(b.activo) - Number(a.activo) ||
          `${a.apellido ?? ""} ${a.nombre ?? ""}`.localeCompare(`${b.apellido ?? ""} ${b.nombre ?? ""}`, "es")
      ),
    [miembros]
  )
  const q = normalizar(busqueda.trim())
  const filtrados = ordenados.filter(
    (m) =>
      coincide(q, m.nombre, m.apellido, m.email, m.dni, m.matricula) &&
      (rol === TODOS || m.rol === rol) &&
      (estado === TODOS || (estado === "activo") === m.activo)
  )
  const pag = usePaginacion(filtrados, POR_PAGINA)
  const hayFiltros = !!q || rol !== TODOS || estado !== TODOS

  function filtrar(set: (v: string) => void) {
    return (v: string) => {
      set(v)
      pag.reiniciar()
    }
  }

  const cuantosRol = (r: Rol) => miembros.filter((m) => m.rol === r).length
  const activos = miembros.filter((m) => m.activo).length

  return (
    <Card>
      <CardContent className="p-4 sm:p-6">
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          <Users className="size-5 text-primary" /> Equipo
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Dá de alta o de baja a los miembros y cambiá su rol en la clínica.
        </p>

        {miembros.length > 1 && (
          <div className="mt-5 grid gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]">
            <Buscador
              id="equipo-buscar"
              value={busqueda}
              onChange={filtrar(setBusqueda)}
              placeholder="Nombre, email, DNI o matrícula"
            />
            <Field label="Rol" htmlFor="equipo-rol">
              <SelectField
                id="equipo-rol"
                value={rol}
                onValueChange={filtrar(setRol)}
                options={[
                  { value: TODOS, label: conCuenta("Todos", miembros.length) },
                  ...(Object.keys(ROL_META) as Rol[])
                    .filter((r) => cuantosRol(r) > 0)
                    .map((r) => ({ value: r, label: conCuenta(ROL_META[r].label, cuantosRol(r)) })),
                ]}
              />
            </Field>
            <Field label="Estado" htmlFor="equipo-estado">
              <SelectField
                id="equipo-estado"
                value={estado}
                onValueChange={filtrar(setEstado)}
                options={[
                  { value: TODOS, label: "Todos" },
                  { value: "activo", label: conCuenta("Activos", activos) },
                  { value: "baja", label: conCuenta("De baja", miembros.length - activos) },
                ]}
              />
            </Field>
          </div>
        )}

        <ul className="mt-5 divide-y divide-border rounded-lg border border-border">
          {pag.visibles.map((m) => {
            const meta = ROL_META[m.rol] ?? ROL_META.profesional
            const Icon = meta.icon
            const enCurso = accion === m.id
            return (
              <li key={m.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
                  <Icon className="size-5" />
                </span>
                <div className="min-w-0 flex-1 basis-40">
                  <p className="flex items-center gap-2 font-medium">
                    <span className="truncate">{nombreDe(m)}</span>
                    {m.esYo && (
                      <Badge variant="outline" className="font-normal">
                        Vos
                      </Badge>
                    )}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {meta.label}
                    {m.rol === "auditor" ? ` ${alcanceLabel(m.alcanceObraSocial)}` : ""}
                    {m.matricula ? ` · Mat. ${m.matricula}` : ""}
                    {m.email ? ` · ${m.email}` : ""}
                  </p>
                </div>

                <div className="ml-auto flex items-center gap-2">
                  <Badge variant={m.activo ? "default" : "secondary"}>
                    {m.activo ? "Activo" : "De baja"}
                  </Badge>

                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon" disabled={enCurso} aria-label={`Acciones para ${nombreDe(m)}`}>
                        {enCurso ? <Loader2 className="animate-spin" /> : <MoreVertical />}
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-48">
                      <DropdownMenuLabel>Estado</DropdownMenuLabel>
                      {m.activo ? (
                        <DropdownMenuItem variant="destructive" onSelect={() => onCambiar(m, { activo: false })}>
                          Dar de baja
                        </DropdownMenuItem>
                      ) : (
                        <DropdownMenuItem onSelect={() => onCambiar(m, { activo: true })}>Activar</DropdownMenuItem>
                      )}
                      <DropdownMenuSeparator />
                      <DropdownMenuLabel>Rol</DropdownMenuLabel>
                      {rolesDisponibles.map((r) => (
                        <DropdownMenuItem
                          key={r}
                          disabled={r === m.rol}
                          onSelect={() => (r === "auditor" ? onAlcance(m) : onCambiar(m, { rol: r }))}
                        >
                          {ROL_META[r].label}
                          {r === m.rol ? " ·" : ""}
                        </DropdownMenuItem>
                      ))}
                      {m.rol === "auditor" && (
                        <DropdownMenuItem onSelect={() => onAlcance(m)}>Cambiar alcance…</DropdownMenuItem>
                      )}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </li>
            )
          })}
          {miembros.length === 0 ? (
            <li className="px-4 py-3 text-sm text-muted-foreground">No hay miembros en la clínica.</li>
          ) : filtrados.length === 0 ? (
            <li className="px-4 py-3 text-sm text-muted-foreground">Ningún miembro coincide con los filtros.</li>
          ) : null}
        </ul>
        {filtrados.length > 0 && (
          <Paginacion
            {...pag}
            unidad={hayFiltros ? ["miembro encontrado", "miembros encontrados"] : ["miembro", "miembros"]}
          />
        )}
      </CardContent>
    </Card>
  )
}

/* ================================ Códigos ================================ */

function CodigosCard({
  codigos,
  generating,
  borrando,
  copiado,
  conRecepcion,
  conAuditoria,
  onGenerar,
  onGenerarAuditor,
  onEliminar,
  onCopiar,
}: {
  codigos: Codigo[]
  generating: boolean
  borrando: number | null
  copiado: string | null
  conRecepcion: boolean
  conAuditoria: boolean
  onGenerar: (rol: RolCodigo) => void
  onGenerarAuditor: () => void
  onEliminar: (c: Codigo) => void
  onCopiar: (codigo: string) => void
}) {
  const [busqueda, setBusqueda] = useState("")
  const [tipo, setTipo] = useState(TODOS)
  // Lo que más se busca es un código para compartir: arranca en los disponibles.
  const [estado, setEstado] = useState<string>(() =>
    codigos.some((c) => estadoDe(c) === "disponible") ? "disponible" : TODOS
  )

  // Los más nuevos primero.
  const ordenados = useMemo(
    () => [...codigos].sort((a, b) => (b.creado_en ?? "").localeCompare(a.creado_en ?? "") || b.id - a.id),
    [codigos]
  )
  const q = normalizar(busqueda.trim())
  const filtrados = ordenados.filter(
    (c) =>
      coincide(q, c.codigo, c.alcance_obra_social) &&
      (tipo === TODOS || (c.rol ?? "profesional") === tipo) &&
      (estado === TODOS || estadoDe(c) === estado)
  )
  const pag = usePaginacion(filtrados, POR_PAGINA)
  const hayFiltros = !!q || tipo !== TODOS || estado !== TODOS

  function filtrar(set: (v: string) => void) {
    return (v: string) => {
      set(v)
      pag.reiniciar()
    }
  }

  const cuantosEstado = (e: EstadoCodigo) => codigos.filter((c) => estadoDe(c) === e).length
  const cuantosTipo = (t: RolCodigo) => codigos.filter((c) => (c.rol ?? "profesional") === t).length

  return (
    <Card>
      <CardContent className="p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="flex min-w-0 items-center gap-2 text-lg font-semibold">
            <KeyRound className="size-5 shrink-0 text-primary" /> Códigos de activación
          </h2>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="sm" disabled={generating}>
                {generating ? <Loader2 className="animate-spin" /> : <Plus />}
                Generar
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuLabel>Tipo de código</DropdownMenuLabel>
              <DropdownMenuItem onSelect={() => onGenerar("profesional")}>
                <Stethoscope /> Profesional
              </DropdownMenuItem>
              {conRecepcion && (
                <DropdownMenuItem onSelect={() => onGenerar("recepcion")}>
                  <ClipboardList /> Recepción
                </DropdownMenuItem>
              )}
              {conAuditoria && (
                <DropdownMenuItem onSelect={onGenerarAuditor}>
                  <ClipboardCheck /> Auditoría
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">
          Compartí un código disponible para que alguien se una a tu clínica al registrarse: como
          profesional, en recepción o en auditoría. Solo se pueden eliminar los que no se usaron.
        </p>

        {codigos.length > 1 && (
          <div className="mt-5 grid gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]">
            <Buscador id="codigos-buscar" value={busqueda} onChange={filtrar(setBusqueda)} placeholder="Código" />
            <Field label="Estado" htmlFor="codigos-estado">
              <SelectField
                id="codigos-estado"
                value={estado}
                onValueChange={filtrar(setEstado)}
                options={[
                  { value: TODOS, label: conCuenta("Todos", codigos.length) },
                  { value: "disponible", label: conCuenta("Disponibles", cuantosEstado("disponible")) },
                  { value: "usado", label: conCuenta("Usados", cuantosEstado("usado")) },
                  { value: "vencido", label: conCuenta("Vencidos", cuantosEstado("vencido")) },
                ]}
              />
            </Field>
            <Field label="Tipo" htmlFor="codigos-tipo">
              <SelectField
                id="codigos-tipo"
                value={tipo}
                onValueChange={filtrar(setTipo)}
                options={[
                  { value: TODOS, label: "Todos" },
                  ...(Object.keys(ROL_CODIGO_LABEL) as RolCodigo[])
                    .filter((t) => cuantosTipo(t) > 0)
                    .map((t) => ({ value: t, label: conCuenta(ROL_CODIGO_LABEL[t], cuantosTipo(t)) })),
                ]}
              />
            </Field>
          </div>
        )}

        <ul className="mt-5 divide-y divide-border rounded-lg border border-border">
          {pag.visibles.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2.5 text-sm">
              <code className="min-w-0 truncate font-mono">{c.codigo}</code>
              <Badge variant="outline" className="font-normal">
                {ROL_CODIGO_LABEL[c.rol ?? "profesional"]}
                {c.rol === "auditor" && c.alcance_obra_social ? ` · ${c.alcance_obra_social}` : ""}
              </Badge>
              <Badge variant={c.usado || c.vencido ? "secondary" : "default"}>
                {c.usado ? "Usado" : c.vencido ? "Vencido" : "Disponible"}
              </Badge>
              <div className="ml-auto flex items-center gap-1">
                {!c.usado && !c.vencido && (
                  <Button variant="ghost" size="icon" onClick={() => onCopiar(c.codigo)} aria-label="Copiar código">
                    {copiado === c.codigo ? <Check /> : <Copy />}
                  </Button>
                )}
                <Button
                  variant="ghost"
                  size="icon"
                  disabled={c.usado || borrando === c.id}
                  onClick={() => onEliminar(c)}
                  aria-label="Eliminar código"
                  title={c.usado ? "No se puede eliminar: ya fue usado" : "Eliminar código"}
                >
                  {borrando === c.id ? (
                    <Loader2 className="animate-spin" />
                  ) : (
                    <Trash2 className={c.usado ? "" : "text-destructive"} />
                  )}
                </Button>
              </div>
            </li>
          ))}
          {codigos.length === 0 ? (
            <li className="px-4 py-3 text-sm text-muted-foreground">Todavía no generaste códigos.</li>
          ) : filtrados.length === 0 ? (
            <li className="px-4 py-3 text-sm text-muted-foreground">Ningún código coincide con los filtros.</li>
          ) : null}
        </ul>
        {filtrados.length > 0 && (
          <Paginacion
            {...pag}
            unidad={hayFiltros ? ["código encontrado", "códigos encontrados"] : ["código", "códigos"]}
          />
        )}
      </CardContent>
    </Card>
  )
}

/* ================================ Página ================================ */

export default function Administracion() {
  const { user, loading } = useAuth()

  const [miembros, setMiembros] = useState<Miembro[]>([])
  const [codigos, setCodigos] = useState<Codigo[]>([])
  const [cargando, setCargando] = useState(true)
  // La pestaña inicial puede venir en la URL (?tab=catalogos), p. ej. desde Lu.
  const tabUrl = useTabUrl(["clinica", "equipo", "codigos", "catalogos"] as const, "clinica")
  const [tab, setTab] = useState<string>(tabUrl)
  useEffect(() => setTab(tabUrl), [tabUrl])
  const [accion, setAccion] = useState<number | null>(null) // membresiaId en curso
  const [generating, setGenerating] = useState(false)
  const [borrando, setBorrando] = useState<number | null>(null)
  const [copiado, setCopiado] = useState<string | null>(null)
  const [alcanceDestino, setAlcanceDestino] = useState<AlcanceDestino | null>(null)
  const [alcanceModo, setAlcanceModo] = useState<"interno" | "obra_social">("interno")
  // Fase K: id de la obra social del catálogo ("" = sin elegir).
  const [alcanceOs, setAlcanceOs] = useState("")
  const { datos: obrasSociales } = useObrasSociales()

  // Fase L: solo se ofrecen los roles que el plan de la clínica incluye (el miembro que
  // ya tiene un rol lo conserva aunque el plan cambie).
  const conRecepcion = tieneFeature(user?.plan, "recepcion")
  const conAuditoria = tieneFeature(user?.plan, "auditoria")
  const rolesDisponibles = (Object.keys(ROL_META) as Rol[]).filter(
    (r) => (r !== "recepcion" || conRecepcion) && (r !== "auditor" || conAuditoria)
  )

  // `silencioso`: recarga tras una acción sin volver al esqueleto (no pierde pestaña ni filtros).
  const cargar = useCallback(async (silencioso = false) => {
    if (!silencioso) setCargando(true)
    try {
      const [m, c] = await Promise.all([
        api.get<{ miembros: Miembro[] }>("/admin/miembros"),
        api.get<{ codigos: Codigo[] }>("/clinica/codigos"),
      ])
      setMiembros(m.miembros || [])
      setCodigos(c.codigos || [])
    } catch {
      toast.error("No se pudo cargar la administración.")
    } finally {
      setCargando(false)
    }
  }, [])

  useEffect(() => {
    if (user?.esAdmin) cargar()
  }, [user?.esAdmin, cargar])

  // Solo el admin de la clínica activa. (El backend además lo exige en cada endpoint.)
  if (!loading && user && !user.esAdmin) {
    return <Navigate to="/dashboard" replace />
  }

  async function cambiar(
    m: Miembro,
    patch: { activo?: boolean; rol?: Rol; alcanceIdObraSocial?: number | null }
  ) {
    setAccion(m.id)
    try {
      await api.patch(`/admin/miembros/${m.id}`, patch)
      toast.success("Miembro actualizado.")
      await cargar(true)
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : "No se pudo actualizar el miembro."
      toast.error(msg)
    } finally {
      setAccion(null)
    }
  }

  async function generarCodigo(rol: RolCodigo, alcanceIdObraSocial: number | null = null) {
    setGenerating(true)
    try {
      const d = await api.post<{ codigo?: string }>("/clinica/generar-codigo", {
        rol,
        ...(rol === "auditor" ? { alcanceIdObraSocial } : {}),
      })
      toast.success(`Código generado: ${d.codigo}`)
      await cargar(true)
    } catch (err) {
      // Fase L: el backend explica si se llegó al tope del plan.
      toast.error(err instanceof ApiError ? err.message : "No se pudo generar el código.")
    } finally {
      setGenerating(false)
    }
  }

  function abrirAlcance(destino: AlcanceDestino) {
    const m = destino.tipo === "miembro" ? destino.miembro : null
    setAlcanceModo(m && (m.alcanceIdObraSocial || m.alcanceObraSocial) ? "obra_social" : "interno")
    setAlcanceOs(m?.alcanceIdObraSocial ? String(m.alcanceIdObraSocial) : "")
    setAlcanceDestino(destino)
  }

  async function confirmarAlcance() {
    if (!alcanceDestino) return
    const os = alcanceModo === "obra_social" && alcanceOs ? Number(alcanceOs) : null
    if (alcanceModo === "obra_social" && !os) {
      toast.error("Elegí la obra social que audita.")
      return
    }
    const destino = alcanceDestino
    setAlcanceDestino(null)
    if (destino.tipo === "codigo") {
      await generarCodigo("auditor", os)
    } else {
      await cambiar(destino.miembro, { rol: "auditor", alcanceIdObraSocial: os })
    }
  }

  async function eliminarCodigo(c: Codigo) {
    setBorrando(c.id)
    try {
      await api.del(`/clinica/codigos/${c.id}`)
      toast.success("Código eliminado.")
      await cargar(true)
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : "No se pudo eliminar el código."
      toast.error(msg)
    } finally {
      setBorrando(null)
    }
  }

  async function copiar(codigo: string) {
    try {
      await navigator.clipboard.writeText(codigo)
      setCopiado(codigo)
      setTimeout(() => setCopiado(null), 1500)
    } catch {
      toast.error("No se pudo copiar.")
    }
  }

  if (loading || cargando) return <PageSkeleton />

  const disponibles = codigos.filter((c) => estadoDe(c) === "disponible").length

  return (
    <Container className="py-8 sm:py-12">
      <div className="mb-8">
        <h1 className="text-2xl font-semibold sm:text-3xl">Administración</h1>
        <p className="mt-1 text-muted-foreground">
          Gestioná los datos de tu clínica, su equipo, los códigos de activación y los catálogos.
        </p>
      </div>

      <Tabs value={tab} onValueChange={setTab} className="gap-6">
        <div className="overflow-x-auto overflow-y-hidden border-b border-border">
          <TabsList variant="line">
            <TabsTrigger value="clinica">Clínica</TabsTrigger>
            <TabsTrigger value="equipo">
              Equipo
              <Badge variant="secondary" className="font-normal">
                {miembros.length}
              </Badge>
            </TabsTrigger>
            <TabsTrigger value="codigos">
              Códigos
              {disponibles > 0 && (
                <Badge variant="secondary" className="font-normal" title="Disponibles para compartir">
                  {disponibles}
                </Badge>
              )}
            </TabsTrigger>
            <TabsTrigger value="catalogos">Catálogos</TabsTrigger>
          </TabsList>
        </div>

        {/* Fase N: dirección y descripción que ve el paciente al reservar */}
        <TabsContent value="clinica">
          <DatosClinica />
        </TabsContent>

        <TabsContent value="equipo">
          <EquipoCard
            miembros={miembros}
            accion={accion}
            rolesDisponibles={rolesDisponibles}
            onCambiar={cambiar}
            onAlcance={(m) => abrirAlcance({ tipo: "miembro", miembro: m })}
          />
        </TabsContent>

        <TabsContent value="codigos">
          <CodigosCard
            codigos={codigos}
            generating={generating}
            borrando={borrando}
            copiado={copiado}
            conRecepcion={conRecepcion}
            conAuditoria={conAuditoria}
            onGenerar={(rol) => generarCodigo(rol)}
            onGenerarAuditor={() => abrirAlcance({ tipo: "codigo" })}
            onEliminar={eliminarCodigo}
            onCopiar={copiar}
          />
        </TabsContent>

        {/* Fase K: catálogos propios de la clínica (Fase L: desde el plan Equipo). */}
        <TabsContent value="catalogos" className="[&>*:first-child]:mt-0">
          <FeatureGate feature="catalogos" compacto>
            <CatalogosClinica />
          </FeatureGate>
        </TabsContent>
      </Tabs>

      {/* Fase J: alcance del auditor (al asignar el rol o generar su código) */}
      <Dialog open={!!alcanceDestino} onOpenChange={(o) => !o && setAlcanceDestino(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Alcance de la auditoría</DialogTitle>
            <DialogDescription>
              {alcanceDestino?.tipo === "codigo"
                ? "Quien se registre con este código va a quedar en auditoría con este alcance."
                : "Solo va a ver las historias clínicas dentro de este alcance. No puede cargar ni modificar registros."}
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4">
            <div className="grid gap-2">
              <Label htmlFor="alcance-modo">Qué puede auditar</Label>
              <Select
                value={alcanceModo}
                onValueChange={(v) => setAlcanceModo(v as "interno" | "obra_social")}
              >
                <SelectTrigger id="alcance-modo" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="interno">Toda la clínica (auditoría interna)</SelectItem>
                  <SelectItem value="obra_social">Solo pacientes de una obra social</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {alcanceModo === "obra_social" && (
              <div className="grid gap-2">
                <Label htmlFor="alcance-os">Obra social</Label>
                <SelectField
                  id="alcance-os"
                  value={alcanceOs}
                  onValueChange={setAlcanceOs}
                  options={obrasSociales.map((o) => ({ value: String(o.id), label: o.nombre }))}
                  placeholder="Elegí la obra social"
                />
                <p className="text-xs text-muted-foreground">
                  Solo va a ver a los pacientes que tengan esta obra social en su cobertura.
                </p>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAlcanceDestino(null)}>
              Cancelar
            </Button>
            <Button onClick={confirmarAlcance}>
              {alcanceDestino?.tipo === "codigo" ? "Generar código" : "Guardar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Container>
  )
}
