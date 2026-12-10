import { useEffect, useRef, useState } from "react"
import { toast } from "sonner"
import {
  Loader2,
  Camera,
  Save,
  Plus,
  Pencil,
  Trash2,
  FileText,
  Clock,
  CalendarCheck,
  Eye,
  UserRound,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Switch } from "@/components/ui/switch"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Card, CardContent } from "@/components/ui/card"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Field } from "@/components/form/Field"
import { Container } from "@/components/site/Section"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog"
import { api, ApiError } from "@/lib/api"
import { useAuth } from "@/contexts/AuthContext"
import { useTabUrl } from "@/hooks/useTabUrl"
import { SkeletonTabla } from "@/components/site/Skeletons"
import { PerfilProfesionalContenido } from "@/components/site/PerfilProfesional"
import { normalizar } from "@/lib/texto"
import { cn } from "cn"

type Datos = {
  nombre?: string
  apellido?: string
  descripcion?: string
  // Fase N3: si aparece en la reserva pública de turnos.
  turnos_online?: boolean
  // Fase AF: perfil público (lo que ve el paciente al sacar turno).
  matricula?: string | null
  perfil_publico?: boolean
  foto?: string | null
}
type Horario = {
  id: string | number
  dia: string
  horario_inicio: string
  horario_fin: string
}

const DIAS = [
  "Lunes",
  "Martes",
  "Miércoles",
  "Jueves",
  "Viernes",
  "Sábado",
  "Domingo",
].map((d) => ({ value: d, label: d }))

export default function Config() {
  const { user } = useAuth()
  const tabUrl = useTabUrl(["perfil", "horarios"] as const, "perfil")
  const [datos, setDatos] = useState<Datos>({})
  const [esp, setEsp] = useState("")

  useEffect(() => {
    if (!user) return
    api
      .post<Datos>("/profesional/get-datos-prof", { user_id: user.id })
      .then(setDatos)
      .catch(() => {})
    api
      .post<{ especialidad_profesional?: string }>("/profesional/get-esp-prof", {
        user_id: user.idRole,
      })
      .then((d) => setEsp(d.especialidad_profesional || ""))
      .catch(() => {})
  }, [user])

  const nombre = [datos.nombre, datos.apellido].filter(Boolean).join(" ")

  return (
    <Container className="py-8 sm:py-12">
      <h1 className="text-2xl font-semibold sm:text-3xl">Configuración</h1>
      <p className="mt-1 text-muted-foreground">
        Administrá tu perfil y tus horarios de atención.
      </p>

      {/* Cabecera de perfil */}
      <Card className="mt-6">
        <CardContent className="flex flex-col items-center gap-4 p-6 sm:flex-row sm:items-center">
          <AvatarUploader
            avatar={datos.foto || ""}
            userId={user?.id || ""}
            onChange={(url) => setDatos((d) => ({ ...d, foto: url || null }))}
            nombre={nombre}
          />
          <div className="text-center sm:text-left">
            <h2 className="text-xl font-semibold">{nombre || "—"}</h2>
            <p className="text-sm text-muted-foreground">
              {esp || "Especialidad no definida"}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Tu foto se muestra a los pacientes cuando sacan turno.
            </p>
          </div>
        </CardContent>
      </Card>

      <Tabs key={tabUrl} defaultValue={tabUrl} className="mt-6">
        <TabsList>
          <TabsTrigger value="perfil">Perfil</TabsTrigger>
          <TabsTrigger value="horarios">Horarios</TabsTrigger>
        </TabsList>

        <TabsContent value="perfil">
          <PerfilEditor
            datos={datos}
            nombre={nombre}
            especialidad={esp}
            idRole={user?.idRole ?? 0}
            onSaved={(patch) => setDatos((d) => ({ ...d, ...patch }))}
          />
        </TabsContent>

        <TabsContent value="horarios">
          <HorariosEditor idRole={user?.idRole ?? 0} />
        </TabsContent>
      </Tabs>
    </Container>
  )
}

/* --------------------------- Avatar --------------------------- */
function AvatarUploader({
  avatar,
  userId,
  onChange,
  nombre,
}: {
  avatar: string
  userId: string
  onChange: (url: string) => void
  nombre: string
}) {
  const [open, setOpen] = useState(false)
  const [preview, setPreview] = useState<string>("")
  const [file, setFile] = useState<File | null>(null)
  const [saving, setSaving] = useState(false)
  const [quitando, setQuitando] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  const initials =
    (nombre || "?")
      .split(" ")
      .map((s) => s[0])
      .slice(0, 2)
      .join("")
      .toUpperCase() || "?"

  function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]
    if (f) {
      setFile(f)
      setPreview(URL.createObjectURL(f))
    }
  }

  async function subir() {
    if (!file) {
      toast.warning("Elegí una imagen primero.")
      return
    }
    setSaving(true)
    try {
      const form = new FormData()
      form.append("avatar", file)
      form.append("user_id", userId)
      const d = await api.upload<{ url?: string; error?: string }>(
        "/avatars/upload",
        form
      )
      if (d.url) {
        onChange(d.url)
        setOpen(false)
        setFile(null)
        setPreview("")
        toast.success("Foto actualizada")
      } else {
        toast.error(d.error || "No se pudo subir la imagen.")
      }
    } catch {
      toast.error("No se pudo subir la imagen.")
    } finally {
      setSaving(false)
    }
  }

  // Fase AF: quitar la foto (deja de mostrarse en el perfil público).
  async function quitar() {
    setQuitando(true)
    try {
      await api.del("/avatars")
      onChange("")
      setOpen(false)
      setFile(null)
      setPreview("")
      toast.success("Quitaste tu foto")
    } catch {
      toast.error("No se pudo quitar la foto.")
    } finally {
      setQuitando(false)
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="group relative size-20 shrink-0 overflow-hidden rounded-full ring-2 ring-border"
        aria-label="Cambiar foto de perfil"
      >
        {avatar ? (
          <img src={avatar} alt="" className="size-full object-cover" />
        ) : (
          <span className="grid size-full place-items-center bg-primary text-xl font-semibold text-primary-foreground">
            {initials}
          </span>
        )}
        <span aria-hidden className="absolute inset-0 grid place-items-center bg-black/40 text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
          <Camera className="size-5" />
        </span>
      </button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Cambiar foto de perfil</DialogTitle>
            <DialogDescription>
              Se muestra a los pacientes al sacar turno, salvo que ocultes tu perfil público.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col items-center gap-4">
            <div className="size-32 overflow-hidden rounded-full ring-2 ring-border">
              {preview || avatar ? (
                <img
                  src={preview || avatar}
                  alt="Vista previa de tu foto de perfil"
                  className="size-full object-cover"
                />
              ) : (
                <span className="grid size-full place-items-center bg-muted text-2xl font-semibold text-muted-foreground">
                  {initials}
                </span>
              )}
            </div>
            <input
              ref={inputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={onPick}
              className="hidden"
            />
            <div className="flex flex-wrap justify-center gap-2">
              <Button variant="outline" onClick={() => inputRef.current?.click()}>
                <Camera /> Elegir imagen
              </Button>
              {avatar && !preview && (
                <Button variant="ghost" onClick={quitar} disabled={quitando || saving}>
                  {quitando ? <Loader2 className="animate-spin" /> : <Trash2 />}
                  Quitar foto
                </Button>
              )}
            </div>
            <p className="text-center text-xs text-muted-foreground">PNG, JPG o WebP de hasta 2 MB.</p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)} disabled={saving}>
              Cancelar
            </Button>
            <Button onClick={subir} disabled={saving}>
              {saving ? <Loader2 className="animate-spin" /> : <Save />}
              Guardar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}

/* --------------------------- Perfil --------------------------- */
function PerfilEditor({
  datos,
  nombre,
  especialidad,
  idRole,
  onSaved,
}: {
  datos: Datos
  nombre: string
  especialidad: string
  idRole: number
  onSaved: (patch: Partial<Datos>) => void
}) {
  return (
    <div className="mt-4 grid gap-4">
      <TurnosOnlineCard
        activo={datos.turnos_online !== false}
        onSaved={(v) => onSaved({ turnos_online: v })}
      />
      <PerfilPublicoCard
        datos={datos}
        nombre={nombre}
        especialidad={especialidad}
        onSaved={(v) => onSaved({ perfil_publico: v })}
      />
      {/* Fase AF: la descripción es el "Sobre mí" del perfil público. (La dirección
          del profesional ya no se pide: se muestran las de las clínicas donde atiende.) */}
      <SaveRow
        icon={FileText}
        label="Sobre mí"
        hint="Contale a los pacientes tu experiencia, a quién atendés y cómo trabajás. Se muestra en tu perfil público."
        endpoint="/profesional/save-desc"
        field="descripcion"
        multiline
        maxLength={2000}
        idRole={idRole}
        initial={datos.descripcion ?? ""}
        onSaved={(v) => onSaved({ descripcion: v })}
      />
    </div>
  )
}

// Fase AF: el profesional decide si muestra su perfil público al sacar turno. Oculto,
// aparece solo con su nombre y especialidad y le pueden seguir sacando turno.
function PerfilPublicoCard({
  datos,
  nombre,
  especialidad,
  onSaved,
}: {
  datos: Datos
  nombre: string
  especialidad: string
  onSaved: (activo: boolean) => void
}) {
  const [saving, setSaving] = useState(false)
  const [vistaPrevia, setVistaPrevia] = useState(false)
  const activo = datos.perfil_publico !== false

  async function cambiar(v: boolean) {
    setSaving(true)
    try {
      await api.post("/profesional/save-perfil-publico", { activo: v })
      onSaved(v)
      toast.success(v ? "Tu perfil ahora es visible para los pacientes." : "Ocultaste tu perfil público.")
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "No se pudo cambiar la opción.")
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card>
      <CardContent className="p-5">
        <div className="flex items-start justify-between gap-4">
          <div className="flex min-w-0 gap-3">
            <span className="mt-0.5 hidden text-muted-foreground sm:block">
              <UserRound className="size-5" />
            </span>
            <div className="min-w-0">
              <Label htmlFor="perfil-publico" className="text-sm font-medium">
                Mostrar mi perfil público
              </Label>
              <p id="perfil-publico-hint" className="mt-1 text-sm text-muted-foreground">
                {activo
                  ? "Al sacar turno, los pacientes ven tu foto, tu matrícula y tu “Sobre mí”."
                  : "Los pacientes solo ven tu nombre y tu especialidad. Te pueden seguir sacando turno."}
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2 pt-0.5">
            {saving && <Loader2 className="size-4 animate-spin text-muted-foreground" />}
            <Switch
              id="perfil-publico"
              aria-describedby="perfil-publico-hint"
              checked={activo}
              disabled={saving}
              onCheckedChange={cambiar}
            />
          </div>
        </div>
        <Button variant="outline" size="sm" className="mt-4 sm:ml-8" onClick={() => setVistaPrevia(true)}>
          <Eye /> Ver cómo te ven
        </Button>
      </CardContent>

      <Dialog open={vistaPrevia} onOpenChange={setVistaPrevia}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Así te ven los pacientes</DialogTitle>
            <DialogDescription>
              Además se muestran las clínicas donde atendés, con su dirección.
            </DialogDescription>
          </DialogHeader>
          <PerfilProfesionalContenido
            prof={{
              nombre: nombre || "Profesional",
              especialidades: especialidad ? [especialidad] : [],
              foto: activo ? datos.foto ?? null : null,
              matricula: activo ? datos.matricula ?? null : null,
              sobreMi: activo ? datos.descripcion?.trim() || null : null,
              perfilPublico: activo,
            }}
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setVistaPrevia(false)}>
              Cerrar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  )
}

// Fase N3: el profesional decide si aparece en la reserva online. Se guarda al
// instante. Si la clínica tiene los turnos online apagados, manda la clínica.
function TurnosOnlineCard({
  activo,
  onSaved,
}: {
  activo: boolean
  onSaved: (activo: boolean) => void
}) {
  const [saving, setSaving] = useState(false)
  const [clinicaApagada, setClinicaApagada] = useState(false)

  useEffect(() => {
    api
      .get<{ clinica?: { turnos_online?: boolean } | null }>("/clinica/info")
      .then((d) => setClinicaApagada(d.clinica?.turnos_online === false))
      .catch(() => {})
  }, [])

  async function cambiar(v: boolean) {
    setSaving(true)
    try {
      await api.post("/profesional/save-turnos-online", { activo: v })
      onSaved(v)
      toast.success(
        v
          ? "Ya aparecés para que te saquen turnos online."
          : "Dejaste de aparecer para turnos online."
      )
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "No se pudo cambiar la opción.")
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card>
      <CardContent className="flex items-start justify-between gap-4 p-5">
        <div className="flex min-w-0 gap-3">
          <span className="mt-0.5 hidden text-muted-foreground sm:block">
            <CalendarCheck className="size-5" />
          </span>
          <div className="min-w-0">
            <Label htmlFor="turnos-online" className="text-sm font-medium">
              Recibir turnos online
            </Label>
            <p id="turnos-online-hint" className="mt-1 text-sm text-muted-foreground">
              {activo
                ? "Los pacientes pueden sacarte turno desde la web."
                : "No aparecés en la reserva online. La recepción puede seguir cargándote turnos desde el panel."}
            </p>
            {clinicaApagada && (
              <p className="mt-2 text-sm text-muted-foreground" role="status">
                Tu clínica tiene los turnos online desactivados, así que por ahora
                no aparecés aunque esta opción esté activa.
              </p>
            )}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2 pt-0.5">
          {saving && <Loader2 className="size-4 animate-spin text-muted-foreground" />}
          <Switch
            id="turnos-online"
            aria-describedby="turnos-online-hint"
            checked={activo}
            disabled={saving}
            onCheckedChange={cambiar}
          />
        </div>
      </CardContent>
    </Card>
  )
}

function SaveRow({
  icon: Icon,
  label,
  endpoint,
  field,
  idRole,
  initial,
  type = "text",
  multiline,
  hint,
  maxLength,
  onSaved,
}: {
  icon: React.ComponentType<{ className?: string }>
  label: string
  endpoint: string
  field: string
  idRole: number
  initial: string
  type?: string
  multiline?: boolean
  hint?: string
  maxLength?: number
  onSaved: (value: string) => void
}) {
  const [value, setValue] = useState(initial)
  const [saving, setSaving] = useState(false)
  useEffect(() => setValue(initial), [initial])

  async function guardar() {
    setSaving(true)
    try {
      // Los endpoints usan la clave del campo en el body (direccion/descripcion).
      await api.post(endpoint, { user_id: idRole, [field]: value })
      toast.success("Cambios guardados")
      onSaved(value)
    } catch {
      toast.error("No se pudieron guardar los cambios.")
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card>
      <CardContent className="p-5">
        <Field label={label} htmlFor={field} hint={hint}>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
            <span className="mt-2 hidden text-muted-foreground sm:block">
              <Icon className="size-5" />
            </span>
            {multiline ? (
              <Textarea
                id={field}
                rows={4}
                maxLength={maxLength}
                value={value}
                onChange={(e) => setValue(e.target.value)}
                className="flex-1"
              />
            ) : (
              <Input
                id={field}
                type={type}
                value={value}
                onChange={(e) => setValue(e.target.value)}
                className="h-10 flex-1"
              />
            )}
            <Button onClick={guardar} disabled={saving} size="lg">
              {saving ? <Loader2 className="animate-spin" /> : <Save />}
              Guardar
            </Button>
          </div>
        </Field>
      </CardContent>
    </Card>
  )
}

/* --------------------------- Horarios --------------------------- */
const hhmm = (t: string) => String(t || "").slice(0, 5)
const DIAS_CORTOS: Record<string, string> = {
  Lunes: "Lun",
  Martes: "Mar",
  Miércoles: "Mié",
  Jueves: "Jue",
  Viernes: "Vie",
  Sábado: "Sáb",
  Domingo: "Dom",
}
const LUN_A_VIE = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes"]

/** Día canónico ("Miércoles") de lo guardado en la base, aunque venga sin tilde o en minúsculas. */
function diaCanonico(d: string) {
  return DIAS.find((x) => normalizar(x.value) === normalizar(d.trim()))?.value ?? d
}

function HorariosEditor({ idRole }: { idRole: number }) {
  // Fase U: cada clínica tiene sus horarios; se editan los de la clínica activa.
  const { user } = useAuth()
  const clinicaActiva =
    (user?.clinicas?.length ?? 0) > 1
      ? user?.clinicas?.find((c) => c.clinicaId === user?.clinicaId)
      : undefined
  const [horarios, setHorarios] = useState<Horario[]>([])
  const [loading, setLoading] = useState(true)
  // Alta/edición en un diálogo, así siempre queda a la vista (antes el formulario
  // aparecía debajo de la tabla y con varios horarios no se veía).
  const [editId, setEditId] = useState<string | number | null>(null)
  const [showForm, setShowForm] = useState(false)
  const [dias, setDias] = useState<string[]>([])
  const [startHour, setStartHour] = useState("")
  const [endHour, setEndHour] = useState("")
  const [intentoGuardar, setIntentoGuardar] = useState(false)
  const [saving, setSaving] = useState(false)
  const [aBorrar, setABorrar] = useState<Horario | null>(null)

  function cargar() {
    setLoading(true)
    api
      .get<Horario[]>(`/hour/get-horarios?user_id=${idRole}`)
      .then((d) => setHorarios(Array.isArray(d) ? d : []))
      .catch(() => {})
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    if (idRole) cargar()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idRole])

  // Franjas agrupadas por día de la semana, ordenadas por hora de inicio.
  const porDia = new Map<string, Horario[]>(DIAS.map((d) => [d.value, []]))
  for (const h of horarios) {
    const d = diaCanonico(h.dia)
    if (!porDia.has(d)) porDia.set(d, [])
    porDia.get(d)!.push(h)
  }
  for (const lista of porDia.values()) {
    lista.sort((a, b) => hhmm(a.horario_inicio).localeCompare(hhmm(b.horario_inicio)))
  }
  const diasConHorario = [...porDia.values()].filter((l) => l.length).length

  function nuevo(dia?: string) {
    setEditId(null)
    setDias(dia ? [dia] : [])
    setStartHour("")
    setEndHour("")
    setIntentoGuardar(false)
    setShowForm(true)
  }
  function editar(h: Horario) {
    setEditId(h.id)
    setDias([diaCanonico(h.dia)])
    setStartHour(hhmm(h.horario_inicio))
    setEndHour(hhmm(h.horario_fin))
    setIntentoGuardar(false)
    setShowForm(true)
  }

  function toggleDia(d: string) {
    if (editId) {
      setDias([d]) // una franja existente pertenece a un solo día
      return
    }
    setDias((prev) => (prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d]))
  }

  // Validación en vivo (se muestra recién al intentar guardar o cuando ya hay datos).
  const errorDias = !dias.length ? "Elegí al menos un día." : ""
  const errorHoras =
    !startHour || !endHour
      ? "Completá la hora de inicio y de fin."
      : endHour <= startHour
        ? "La hora de fin tiene que ser posterior a la de inicio."
        : ""
  const solapes =
    startHour && endHour && endHour > startHour
      ? dias.flatMap((d) =>
          (porDia.get(d) ?? [])
            .filter(
              (h) =>
                h.id !== editId &&
                hhmm(h.horario_inicio) < endHour &&
                hhmm(h.horario_fin) > startHour
            )
            .map((h) => `${d} ${hhmm(h.horario_inicio)} a ${hhmm(h.horario_fin)}`)
        )
      : []
  const errorSolape = solapes.length
    ? `Se superpone con ${solapes.length === 1 ? "la franja" : "las franjas"}: ${solapes.join(", ")}.`
    : ""
  const formValido = !errorDias && !errorHoras && !errorSolape

  async function guardar(e: React.FormEvent) {
    e.preventDefault()
    setIntentoGuardar(true)
    if (!formValido) return
    setSaving(true)
    try {
      if (editId) {
        const r = await api.post<{ success?: boolean; message?: string; error?: string }>(
          "/hour/save-hours",
          { id: editId, user_id: idRole, dia: dias[0], startHour, endHour }
        )
        if (!r.success) throw new Error(r.error || "No se pudo guardar el horario.")
        toast.success("Horario actualizado")
      } else {
        // Un alta por día elegido (el backend guarda de a una franja).
        const ordenados = DIAS.map((d) => d.value).filter((d) => dias.includes(d))
        const fallidos: string[] = []
        let ultimoError = ""
        for (const dia of ordenados) {
          try {
            const r = await api.post<{ success?: boolean; error?: string }>(
              "/hour/insert-hours",
              { user_id: idRole, dia, startHour, endHour }
            )
            if (!r.success) throw new Error(r.error || "")
          } catch (err) {
            fallidos.push(dia)
            ultimoError = err instanceof Error ? err.message : ""
          }
        }
        const ok = ordenados.length - fallidos.length
        if (fallidos.length) {
          toast.error(
            `No se pudo agregar en ${fallidos.join(", ")}.` + (ultimoError ? ` ${ultimoError}` : "")
          )
          if (ok) cargar()
          setDias(fallidos) // deja abiertos solo los que fallaron, para reintentar
          return
        }
        toast.success(ok === 1 ? "Horario agregado" : `Horario agregado en ${ok} días`)
      }
      setShowForm(false)
      cargar()
    } catch (err) {
      toast.error(
        err instanceof ApiError || err instanceof Error
          ? err.message
          : "No se pudo guardar el horario."
      )
    } finally {
      setSaving(false)
    }
  }

  async function borrar(h: Horario) {
    setSaving(true)
    try {
      const r = await api.post<{ success?: boolean; error?: string }>(
        "/hour/delete-hours",
        { id: h.id, user_id: idRole }
      )
      if (r.success) {
        toast.success("Horario eliminado")
        setABorrar(null)
        setShowForm(false)
        cargar()
      } else {
        toast.error(r.error || "No se pudo eliminar.")
      }
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "No se pudo eliminar.")
    } finally {
      setSaving(false)
    }
  }

  const horarioEditado = editId ? horarios.find((h) => h.id === editId) : undefined

  return (
    <div className="mt-4 space-y-4">
      <Card>
        <CardContent className="p-5">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 className="flex items-center gap-2 font-semibold">
                <Clock className="size-5 text-primary" /> Horarios de atención
              </h3>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {clinicaActiva
                  ? `En ${clinicaActiva.nombre ?? "esta clínica"}. Cada clínica tiene sus propios horarios. `
                  : ""}
                Tocá una franja para cambiarla. Podés tener más de una por día (por ejemplo,
                mañana y tarde).
              </p>
            </div>
            <Button size="sm" onClick={() => nuevo()}>
              <Plus /> Agregar horario
            </Button>
          </div>

          {loading ? (
            <SkeletonTabla filas={7} />
          ) : (
            <>
              {!diasConHorario && (
                <div className="mb-3 rounded-lg border border-dashed border-border bg-muted/40 p-4 text-sm text-muted-foreground">
                  Todavía no cargaste horarios. Sin horarios los pacientes no pueden sacar
                  turno online con vos: empezá tocando <span className="font-medium text-foreground">Agregar</span> en
                  un día, o <span className="font-medium text-foreground">Agregar horario</span> para cargar
                  varios días juntos.
                </div>
              )}
              <ul className="divide-y divide-border rounded-lg border border-border">
                {[...porDia.entries()].map(([dia, franjas]) => (
                  <li
                    key={dia}
                    className="flex flex-col gap-2 px-3 py-2.5 sm:flex-row sm:items-center sm:gap-4"
                  >
                    <span
                      className={cn(
                        "w-24 shrink-0 text-sm font-medium",
                        !franjas.length && "text-muted-foreground"
                      )}
                    >
                      {dia}
                    </span>
                    <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                      {franjas.length ? (
                        franjas.map((h) => (
                          <span
                            key={h.id}
                            className="inline-flex items-center rounded-lg border border-primary/30 bg-primary/5"
                          >
                            <Button
                              variant="ghost"
                              size="sm"
                              className="rounded-r-none font-medium tabular-nums text-primary hover:bg-primary/10 hover:text-primary"
                              aria-label={`Editar ${dia} de ${hhmm(h.horario_inicio)} a ${hhmm(h.horario_fin)}`}
                              onClick={() => editar(h)}
                            >
                              {hhmm(h.horario_inicio)} – {hhmm(h.horario_fin)}
                              <Pencil className="opacity-60" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              className="rounded-l-none border-l border-primary/20 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                              aria-label={`Eliminar ${dia} de ${hhmm(h.horario_inicio)} a ${hhmm(h.horario_fin)}`}
                              onClick={() => setABorrar(h)}
                            >
                              <Trash2 />
                            </Button>
                          </span>
                        ))
                      ) : (
                        <span className="text-sm text-muted-foreground">No atendés</span>
                      )}
                      <Button
                        variant="outline"
                        size="sm"
                        className="border-dashed"
                        onClick={() => nuevo(dia)}
                        aria-label={`Agregar horario el ${dia}`}
                      >
                        <Plus /> Agregar
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            </>
          )}
        </CardContent>
      </Card>

      {/* Alta / edición */}
      <Dialog open={showForm} onOpenChange={(o) => !saving && setShowForm(o)}>
        <DialogContent>
          <form onSubmit={guardar} className="grid gap-5">
            <DialogHeader>
              <DialogTitle>{editId ? "Editar horario" : "Agregar horario"}</DialogTitle>
              <DialogDescription>
                {editId
                  ? "Cambiá el día o las horas de esta franja."
                  : "Elegí uno o varios días y la franja en que atendés."}
              </DialogDescription>
            </DialogHeader>

            <div className="grid gap-2">
              <div className="flex items-center justify-between gap-2">
                <Label>{editId ? "Día" : "Días"}</Label>
                {!editId && (
                  <Button
                    type="button"
                    variant="link"
                    size="xs"
                    className="h-auto px-0"
                    onClick={() =>
                      setDias((prev) =>
                        LUN_A_VIE.every((d) => prev.includes(d)) ? [] : LUN_A_VIE
                      )
                    }
                  >
                    {LUN_A_VIE.every((d) => dias.includes(d)) ? "Quitar todos" : "Lunes a viernes"}
                  </Button>
                )}
              </div>
              <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-7" role="group" aria-label="Días">
                {DIAS.map(({ value }) => {
                  const activo = dias.includes(value)
                  return (
                    <Button
                      key={value}
                      type="button"
                      variant={activo ? "default" : "outline"}
                      size="sm"
                      aria-pressed={activo}
                      aria-label={value}
                      onClick={() => toggleDia(value)}
                    >
                      {DIAS_CORTOS[value]}
                    </Button>
                  )
                })}
              </div>
              {intentoGuardar && errorDias && (
                <p role="alert" className="text-xs font-medium text-destructive">
                  {errorDias}
                </p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-4">
              <Field label="Desde" htmlFor="startHour">
                <Input
                  id="startHour"
                  type="time"
                  value={startHour}
                  onChange={(e) => setStartHour(e.target.value)}
                  className="h-10"
                  aria-invalid={intentoGuardar && !!errorHoras}
                />
              </Field>
              <Field label="Hasta" htmlFor="endHour">
                <Input
                  id="endHour"
                  type="time"
                  value={endHour}
                  onChange={(e) => setEndHour(e.target.value)}
                  className="h-10"
                  aria-invalid={(intentoGuardar || !!(startHour && endHour)) && !!errorHoras}
                />
              </Field>
            </div>
            {((intentoGuardar && errorHoras) ||
              (startHour && endHour && errorHoras) ||
              errorSolape) && (
              <p role="alert" className="-mt-2 text-xs font-medium text-destructive">
                {errorHoras || errorSolape}
              </p>
            )}

            <DialogFooter className="sm:justify-between">
              {horarioEditado ? (
                <Button
                  type="button"
                  variant="ghost"
                  className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                  onClick={() => {
                    // Cierra la edición antes de confirmar: dos diálogos apilados confunden.
                    setShowForm(false)
                    setABorrar(horarioEditado)
                  }}
                  disabled={saving}
                >
                  <Trash2 /> Eliminar
                </Button>
              ) : (
                <span className="hidden sm:block" />
              )}
              <div className="flex flex-col-reverse gap-2 sm:flex-row">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowForm(false)}
                  disabled={saving}
                >
                  Cancelar
                </Button>
                <Button type="submit" disabled={saving}>
                  {saving ? <Loader2 className="animate-spin" /> : <Save />}
                  {editId
                    ? "Guardar cambios"
                    : dias.length > 1
                      ? `Agregar en ${dias.length} días`
                      : "Agregar"}
                </Button>
              </div>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Confirmación de borrado */}
      <Dialog open={!!aBorrar} onOpenChange={(o) => !o && !saving && setABorrar(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>¿Eliminar este horario?</DialogTitle>
            <DialogDescription>
              {aBorrar &&
                `${diaCanonico(aBorrar.dia)} de ${hhmm(aBorrar.horario_inicio)} a ${hhmm(aBorrar.horario_fin)}. `}
              Los turnos ya reservados no se cancelan, pero no se podrán sacar turnos nuevos en
              esa franja.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setABorrar(null)} disabled={saving}>
              Cancelar
            </Button>
            <Button variant="destructive" onClick={() => aBorrar && borrar(aBorrar)} disabled={saving}>
              {saving ? <Loader2 className="animate-spin" /> : <Trash2 />}
              Eliminar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
