import { useCallback, useEffect, useState } from "react"
import { Link, Navigate } from "react-router-dom"
import { toast } from "sonner"
import {
  ArrowLeft,
  Eye,
  Loader2,
  LogOut,
  MailCheck,
  Unlink,
  User,
  UserPlus,
  Users,
} from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Alert, AlertTitle, AlertDescription } from "@/components/ui/alert"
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
import { SkeletonTarjetas, PageSkeleton } from "@/components/site/Skeletons"
import { api, ApiError } from "@/lib/api"
import { useUser } from "@/hooks/useUser"
import {
  PARENTESCO_LABEL,
  PARENTESCO_OPCIONES,
  verCuentaDe,
  type Dependiente,
  type Parentesco,
  type Responsable,
  type ResumenFamilia,
} from "@/lib/familia"

function fmtFecha(iso: string) {
  if (!iso) return ""
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (m) return `${m[3]}/${m[2]}/${m[1]}`
  return new Date(iso).toLocaleDateString("es-AR", { timeZone: "America/Argentina/Buenos_Aires" })
}

function mensaje(err: unknown, porDefecto: string) {
  return err instanceof ApiError ? err.message : porDefecto
}

export default function MiFamilia() {
  const { user, loading: loadingUser } = useUser()
  const [resumen, setResumen] = useState<ResumenFamilia | null>(null)
  const [cambiando, setCambiando] = useState<string | null>(null)

  const cargar = useCallback(() => {
    api
      .get<ResumenFamilia>("/api/familia")
      .then(setResumen)
      .catch(() => toast.error("No se pudo cargar tu familia."))
  }, [])

  const esPaciente = user?.role === "paciente"
  useEffect(() => {
    if (esPaciente) cargar()
  }, [esPaciente, cargar])

  if (loadingUser) return <PageSkeleton />
  if (!user) return <Navigate to="/login" replace />
  if (!esPaciente) return <Navigate to="/" replace />

  async function ver(menor: string | null) {
    setCambiando(menor ?? "yo")
    try {
      await verCuentaDe(menor)
    } catch (err) {
      toast.error(mensaje(err, "No se pudo cambiar de cuenta."))
      setCambiando(null)
    }
  }

  return (
    <>
      <PageHero
        eyebrow="Mi cuenta"
        title="Mi familia"
        description="Las cuentas de tus hijos o de quienes tenés a cargo. Desde acá ves su historia clínica, sus estudios y sus turnos."
      />
      <Container className="py-12">
        <div className="mx-auto max-w-2xl space-y-6">
          <Button asChild variant="ghost" className="-ml-3">
            <Link to="/mis-turnos">
              <ArrowLeft /> Volver
            </Link>
          </Button>

          {!resumen ? (
            <SkeletonTarjetas />
          ) : (
            <>
              {resumen.tengoFicha && (
                <Card>
                  <CardContent className="flex items-center gap-4 p-4 sm:p-5">
                    <div className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
                      <User className="size-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-medium">Yo</p>
                      <p className="truncate text-sm text-muted-foreground">Tu propia historia clínica</p>
                    </div>
                    {resumen.viendo ? (
                      <Button variant="outline" size="sm" disabled={!!cambiando} onClick={() => ver(null)}>
                        {cambiando === "yo" ? <Loader2 className="animate-spin" /> : <Eye />} Ver mi cuenta
                      </Button>
                    ) : (
                      <Badge>Viendo ahora</Badge>
                    )}
                  </CardContent>
                </Card>
              )}

              {resumen.dependientes.length === 0 ? (
                <Card>
                  <CardContent className="p-6 text-center">
                    <Users className="mx-auto size-8 text-muted-foreground" aria-hidden />
                    <p className="mt-3 font-medium">Todavía no tenés a nadie a cargo</p>
                    <p className="mt-1 text-sm text-muted-foreground">
                      Cuando lleves a tu hijo o hija a atenderse, pedile al profesional que te cargue
                      como responsable con tu email. Va a aparecer acá.
                    </p>
                  </CardContent>
                </Card>
              ) : (
                <ul className="space-y-4">
                  {resumen.dependientes.map((d) => (
                    <li key={d.authId}>
                      <DependienteCard
                        dependiente={d}
                        viendo={resumen.viendo?.authId === d.authId}
                        cambiando={cambiando}
                        onVer={() => ver(d.authId)}
                        onCambio={cargar}
                        soloUnaCuenta={!resumen.tengoFicha && resumen.dependientes.length === 1}
                      />
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </div>
      </Container>
    </>
  )
}

function DependienteCard({
  dependiente: d,
  viendo,
  cambiando,
  onVer,
  onCambio,
  soloUnaCuenta,
}: {
  dependiente: Dependiente
  viendo: boolean
  cambiando: string | null
  onVer: () => void
  onCambio: () => void
  soloUnaCuenta: boolean
}) {
  const [responsables, setResponsables] = useState<Responsable[] | null>(null)
  const [sumar, setSumar] = useState(false)
  const [desvincular, setDesvincular] = useState(false)
  const [dejar, setDejar] = useState(false)
  const [cancelando, setCancelando] = useState(false)

  const cargarResponsables = useCallback(() => {
    api
      .get<{ responsables: Responsable[] }>(`/api/familia/${d.authId}/responsables`)
      .then((r) => setResponsables(r.responsables))
      .catch(() => setResponsables([]))
  }, [d.authId])

  useEffect(() => {
    cargarResponsables()
  }, [cargarResponsables])

  async function cancelarPedido() {
    setCancelando(true)
    try {
      await api.del(`/api/familia/${d.authId}/desvincular`)
      toast.success("Cancelaste el pedido de desvinculación.")
      onCambio()
    } catch (err) {
      toast.error(mensaje(err, "No se pudo cancelar el pedido."))
    } finally {
      setCancelando(false)
    }
  }

  const otros = (responsables || []).filter((r) => !r.soyYo)

  return (
    <Card>
      <CardContent className="space-y-4 p-4 sm:p-5">
        <div className="flex items-start gap-4">
          <div className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
            <Users className="size-5" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="font-medium">{d.nombre}</p>
            <p className="text-sm text-muted-foreground">
              {[d.dni && `DNI ${d.dni}`, d.fechaNacimiento && `Nació el ${fmtFecha(d.fechaNacimiento)}`]
                .filter(Boolean)
                .join(" · ")}
            </p>
            {d.clinicas.length > 0 && (
              <p className="mt-0.5 text-xs text-muted-foreground">Se atiende en {d.clinicas.join(", ")}</p>
            )}
          </div>
          {viendo ? (
            <Badge>Viendo ahora</Badge>
          ) : (
            <Button size="sm" disabled={!!cambiando} onClick={onVer}>
              {cambiando === d.authId ? <Loader2 className="animate-spin" /> : <Eye />} Ver su cuenta
            </Button>
          )}
        </div>

        <div className="rounded-lg border border-border p-3">
          <p className="text-xs font-medium text-muted-foreground">Responsables</p>
          {!responsables ? (
            <Loader2 className="mt-2 size-4 animate-spin text-muted-foreground" aria-label="Cargando" />
          ) : (
            <ul className="mt-2 space-y-1.5">
              {responsables.map((r) => (
                <li key={r.email ?? ""} className="flex flex-wrap items-center gap-2 text-sm">
                  <span className="min-w-0 truncate">{r.soyYo ? "Vos" : r.nombre || r.email}</span>
                  {!r.soyYo && r.nombre && <span className="truncate text-xs text-muted-foreground">{r.email}</span>}
                  {r.parentesco && <Badge variant="secondary">{PARENTESCO_LABEL[r.parentesco]}</Badge>}
                </li>
              ))}
            </ul>
          )}
        </div>

        {d.desvinculacion && (
          <Alert>
            <MailCheck aria-hidden />
            <AlertTitle>Desvinculación pendiente</AlertTitle>
            <AlertDescription>
              <p>
                Le mandamos un link a <strong className="break-all text-foreground">{d.desvinculacion.email}</strong>{" "}
                (vence el {fmtFecha(d.desvinculacion.venceEn)}). Cuando lo use, la cuenta pasa a ser
                suya y dejás de verla.
              </p>
              <Button variant="outline" size="sm" className="mt-2" disabled={cancelando} onClick={cancelarPedido}>
                {cancelando && <Loader2 className="animate-spin" />} Cancelar pedido
              </Button>
            </AlertDescription>
          </Alert>
        )}

        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => setSumar(true)}>
            <UserPlus /> Sumar otro responsable
          </Button>
          <Button variant="outline" size="sm" onClick={() => setDesvincular(true)}>
            <Unlink /> {d.desvinculacion ? "Reenviar o cambiar email" : "Desvincular cuenta"}
          </Button>
          {otros.length > 0 && (
            <Button variant="ghost" size="sm" onClick={() => setDejar(true)}>
              <LogOut /> Dejar de ser responsable
            </Button>
          )}
        </div>
      </CardContent>

      <SumarResponsableDialog
        dependiente={d}
        open={sumar}
        onOpenChange={setSumar}
        onListo={cargarResponsables}
      />
      <DesvincularDialog dependiente={d} open={desvincular} onOpenChange={setDesvincular} onListo={onCambio} />
      <DejarDialog
        dependiente={d}
        open={dejar}
        onOpenChange={setDejar}
        viendo={viendo || soloUnaCuenta}
        onListo={onCambio}
      />
    </Card>
  )
}

function SumarResponsableDialog({
  dependiente: d,
  open,
  onOpenChange,
  onListo,
}: {
  dependiente: Dependiente
  open: boolean
  onOpenChange: (o: boolean) => void
  onListo: () => void
}) {
  const [email, setEmail] = useState("")
  const [parentesco, setParentesco] = useState<Parentesco | "">("")
  const [enviando, setEnviando] = useState(false)

  async function enviar(e: React.FormEvent) {
    e.preventDefault()
    if (!email.trim()) {
      toast.warning("Cargá el email.")
      return
    }
    setEnviando(true)
    try {
      const r = await api.post<{ estado: string }>(`/api/familia/${d.authId}/responsables`, {
        email: email.trim(),
        ...(parentesco ? { parentesco } : {}),
      })
      toast.success(
        r.estado === "ya_vinculado"
          ? "Esa persona ya era responsable."
          : r.estado === "creada"
            ? "Listo: le llega un email con sus datos para entrar."
            : "Listo: le avisamos por email."
      )
      setEmail("")
      setParentesco("")
      onOpenChange(false)
      onListo()
    } catch (err) {
      toast.error(mensaje(err, "No se pudo sumar al responsable."))
    } finally {
      setEnviando(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form onSubmit={enviar} className="space-y-4">
          <DialogHeader>
            <DialogTitle>Sumar otro responsable de {d.nombre}</DialogTitle>
            <DialogDescription>
              Por ejemplo, el otro progenitor. Entra con su propio email y ve la historia clínica, los
              estudios y los turnos. Si no tiene cuenta en Medilu, se la creamos.
            </DialogDescription>
          </DialogHeader>
          <Field label="Email" htmlFor={`sumar-email-${d.authId}`} required hint="Revisá que esté bien escrito: esa persona va a ver la historia clínica.">
            <Input
              id={`sumar-email-${d.authId}`}
              type="email"
              autoComplete="off"
              className="h-10"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </Field>
          <Field label="Parentesco" htmlFor={`sumar-parentesco-${d.authId}`}>
            <SelectField
              id={`sumar-parentesco-${d.authId}`}
              value={parentesco}
              onValueChange={(v) => setParentesco(v as Parentesco)}
              options={PARENTESCO_OPCIONES}
            />
          </Field>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={enviando}>
              {enviando ? <Loader2 className="animate-spin" /> : <UserPlus />} Sumar
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function DesvincularDialog({
  dependiente: d,
  open,
  onOpenChange,
  onListo,
}: {
  dependiente: Dependiente
  open: boolean
  onOpenChange: (o: boolean) => void
  onListo: () => void
}) {
  const [email, setEmail] = useState("")
  const [enviando, setEnviando] = useState(false)

  async function enviar(e: React.FormEvent) {
    e.preventDefault()
    if (!email.trim()) {
      toast.warning("Cargá su email.")
      return
    }
    setEnviando(true)
    try {
      const r = await api.post<{ mailEnviado: boolean; tipo: "nueva" | "unir" }>(
        `/api/familia/${d.authId}/desvincular`,
        { email: email.trim() }
      )
      if (r.mailEnviado) toast.success(`Le mandamos el link a ${email.trim()}.`)
      else toast.warning("Guardamos el pedido, pero no pudimos mandar el email. Probá de nuevo en un rato.")
      setEmail("")
      onOpenChange(false)
      onListo()
    } catch (err) {
      toast.error(mensaje(err, "No se pudo pedir la desvinculación."))
    } finally {
      setEnviando(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form onSubmit={enviar} className="space-y-4">
          <DialogHeader>
            <DialogTitle>Desvincular la cuenta de {d.nombre}</DialogTitle>
            <DialogDescription>
              Para cuando ya es mayor de edad o tiene su propio email. Le mandamos un link a su email
              para que cree su contraseña. Hasta que lo use, seguís teniendo acceso; después, la cuenta
              es solo suya. Les avisamos a todos los responsables.
            </DialogDescription>
          </DialogHeader>
          <Field label={`Email de ${d.nombre.split(" ")[0]}`} htmlFor={`desv-email-${d.authId}`} required>
            <Input
              id={`desv-email-${d.authId}`}
              type="email"
              autoComplete="off"
              className="h-10"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </Field>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={enviando}>
              {enviando ? <Loader2 className="animate-spin" /> : <Unlink />} Mandar link
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function DejarDialog({
  dependiente: d,
  open,
  onOpenChange,
  viendo,
  onListo,
}: {
  dependiente: Dependiente
  open: boolean
  onOpenChange: (o: boolean) => void
  viendo: boolean
  onListo: () => void
}) {
  const [enviando, setEnviando] = useState(false)

  async function confirmar() {
    setEnviando(true)
    try {
      await api.del(`/api/familia/${d.authId}/responsables/yo`)
      toast.success(`Ya no sos responsable de ${d.nombre}.`)
      onOpenChange(false)
      // Si estaba viendo esa cuenta, la sesión cambió: recarga completa.
      if (viendo) window.location.assign("/mi-familia")
      else onListo()
    } catch (err) {
      toast.error(mensaje(err, "No se pudo quitar el vínculo."))
    } finally {
      setEnviando(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>¿Dejar de ser responsable de {d.nombre}?</DialogTitle>
          <DialogDescription>
            Vas a dejar de ver su historia clínica, sus estudios y sus turnos. Los otros responsables
            siguen teniendo acceso. Para volver, te tiene que sumar uno de ellos o el profesional.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button variant="destructive" disabled={enviando} onClick={confirmar}>
            {enviando && <Loader2 className="animate-spin" />} Dejar de ser responsable
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
