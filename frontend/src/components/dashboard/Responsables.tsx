import { useEffect, useState } from "react"
import { toast } from "sonner"
import { Loader2, MailCheck, Plus, TriangleAlert, UserPlus, Users, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Alert, AlertTitle, AlertDescription } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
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
import { api, ApiError } from "@/lib/api"
import {
  PARENTESCO_LABEL,
  PARENTESCO_OPCIONES,
  RESPONSABLE_VACIO,
  parentescoPayload,
  type CuentaFamilia,
  type Parentesco,
  type Responsable,
  type ResponsableAlta,
  type ResultadoResponsable,
} from "@/lib/familia"

// Fase AC: responsables (madre, padre, tutor) de un menor, del lado del profesional.

const MAX_RESPONSABLES = 4

/** Emails de los responsables en el alta de un menor (en vez del email del paciente). */
export function ResponsablesFields({
  value,
  onChange,
}: {
  value: ResponsableAlta[]
  onChange: (v: ResponsableAlta[]) => void
}) {
  const cambiar = (i: number, cambio: Partial<ResponsableAlta>) =>
    onChange(value.map((r, j) => (j === i ? { ...r, ...cambio } : r)))

  return (
    <div className="space-y-3">
      {value.map((r, i) => (
        <div key={i} className="grid gap-3 sm:grid-cols-[1fr_10rem_auto] sm:items-end">
          <Field label={`Email del responsable ${i + 1}`} htmlFor={`resp-email-${i}`} required={i === 0}>
            <Input
              id={`resp-email-${i}`}
              type="email"
              autoComplete="off"
              className="h-10"
              value={r.email}
              onChange={(e) => cambiar(i, { email: e.target.value })}
            />
          </Field>
          <Field label="Parentesco" htmlFor={`resp-parentesco-${i}`}>
            <SelectField
              id={`resp-parentesco-${i}`}
              value={r.parentesco}
              onValueChange={(v) => cambiar(i, { parentesco: v as Parentesco })}
              options={PARENTESCO_OPCIONES}
            />
          </Field>
          {value.length > 1 ? (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={`Quitar responsable ${i + 1}`}
              onClick={() => onChange(value.filter((_, j) => j !== i))}
            >
              <X />
            </Button>
          ) : (
            <span className="hidden sm:block sm:w-9" />
          )}
        </div>
      ))}
      {value.length < MAX_RESPONSABLES && (
        <Button type="button" variant="outline" size="sm" onClick={() => onChange([...value, { ...RESPONSABLE_VACIO }])}>
          <Plus /> Sumar otro responsable
        </Button>
      )}
    </div>
  )
}

/** Qué pasó con cada responsable, para mostrárselo al profesional. */
export function ResultadoResponsables({ resultados }: { resultados: ResultadoResponsable[] }) {
  return (
    <ul className="space-y-3">
      {resultados.map((r) => (
        <li key={r.email}>
          <ResultadoUno r={r} />
        </li>
      ))}
    </ul>
  )
}

function ResultadoUno({ r }: { r: ResultadoResponsable }) {
  const email = <strong className="break-all text-foreground">{r.email}</strong>
  if (r.estado === "error") {
    return (
      <Alert>
        <TriangleAlert aria-hidden />
        <AlertTitle>No pudimos sumar a {r.email}</AlertTitle>
        <AlertDescription>
          <p>{r.error || "Probá de nuevo desde su ficha, en “Responsables”."}</p>
        </AlertDescription>
      </Alert>
    )
  }
  if (r.estado === "creada" && r.claveTemporal) {
    return (
      <div className="space-y-2">
        <Alert>
          <TriangleAlert aria-hidden />
          <AlertTitle>No pudimos enviar el email a {r.email}</AlertTitle>
          <AlertDescription>
            <p>La cuenta quedó creada. Dale esta contraseña temporal para que entre y la cambie.</p>
          </AlertDescription>
        </Alert>
        <div className="rounded-lg border border-border bg-muted/40 p-4 text-center">
          <p className="text-xs text-muted-foreground">Contraseña temporal</p>
          <p className="mt-1 font-mono text-xl font-semibold">{r.claveTemporal}</p>
        </div>
      </div>
    )
  }
  return (
    <Alert>
      <MailCheck aria-hidden />
      <AlertTitle>
        {r.estado === "creada"
          ? "Le creamos una cuenta"
          : r.estado === "ya_vinculado"
            ? "Ya era responsable"
            : "Ya tenía cuenta en Medilu"}
      </AlertTitle>
      <AlertDescription>
        <p>
          {r.estado === "creada" ? (
            <>A {email} le llegan sus datos para entrar a Medilu y ver la historia del paciente.</>
          ) : r.estado === "ya_vinculado" ? (
            <>{email} ya gestionaba esta cuenta.</>
          ) : (
            <>Le avisamos a {email}: entra con su cuenta de siempre y lo ve en “Mi familia”.</>
          )}
        </p>
      </AlertDescription>
    </Alert>
  )
}

/** Resultado del alta de un menor (cuenta gestionada + responsables). */
export function ResultadoFamilia({ cuenta }: { cuenta: CuentaFamilia }) {
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">
        {cuenta.reutilizada
          ? "Ya tenía una cuenta familiar en Medilu (de otro centro de salud): sumamos esta ficha a esa cuenta."
          : "Su cuenta queda a cargo de sus responsables: cada uno entra con su propio email."}
      </p>
      <ResultadoResponsables resultados={cuenta.responsables} />
    </div>
  )
}

type EstadoResponsables = {
  gestionada: boolean
  cuentaPropia: boolean
  responsables: Responsable[]
}

/** Ficha del paciente: ver, sumar y sacar responsables. */
export function ResponsablesDialog({
  dni,
  nombre,
  open,
  onOpenChange,
  onCambio,
}: {
  dni: string
  nombre: string
  open: boolean
  onOpenChange: (o: boolean) => void
  /** Se llama cuando la ficha pasa a tener cuenta (para refrescar la ficha). */
  onCambio?: () => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        {open && <ResponsablesContenido dni={dni} nombre={nombre} onCambio={onCambio} onClose={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  )
}

function ResponsablesContenido({
  dni,
  nombre,
  onCambio,
  onClose,
}: {
  dni: string
  nombre: string
  onCambio?: () => void
  onClose: () => void
}) {
  const [estado, setEstado] = useState<EstadoResponsables | null>(null)
  const [nuevo, setNuevo] = useState<ResponsableAlta>({ ...RESPONSABLE_VACIO })
  const [guardando, setGuardando] = useState(false)
  const [quitando, setQuitando] = useState<string | null>(null)
  const [resultado, setResultado] = useState<ResultadoResponsable | null>(null)

  useEffect(() => {
    api
      .post<EstadoResponsables>("/pacient/responsables", { dni })
      .then(setEstado)
      .catch(() => toast.error("No se pudieron cargar los responsables."))
  }, [dni])

  async function agregar(e: React.FormEvent) {
    e.preventDefault()
    if (!nuevo.email.trim()) {
      toast.warning("Cargá el email del responsable.")
      return
    }
    setGuardando(true)
    setResultado(null)
    try {
      const r = await api.post<EstadoResponsables & { resultado: ResultadoResponsable }>(
        "/pacient/responsables/agregar",
        { dni, ...parentescoPayload(nuevo) }
      )
      const eraSinCuenta = estado && !estado.gestionada
      setEstado(r)
      setResultado(r.resultado)
      setNuevo({ ...RESPONSABLE_VACIO })
      if (eraSinCuenta) onCambio?.()
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "No se pudo sumar al responsable.")
    } finally {
      setGuardando(false)
    }
  }

  async function quitar(email: string) {
    setQuitando(email)
    try {
      setEstado(await api.post<EstadoResponsables>("/pacient/responsables/quitar", { dni, email }))
      toast.success("Responsable quitado.")
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "No se pudo quitar al responsable.")
    } finally {
      setQuitando(null)
    }
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>Responsables de {nombre}</DialogTitle>
        <DialogDescription>
          Madre, padre o tutor que gestionan su cuenta. Cada uno entra a Medilu con su propio email
          y ve su historia clínica, estudios y turnos.
        </DialogDescription>
      </DialogHeader>

      {!estado ? (
        <div className="flex justify-center py-6">
          <Loader2 className="size-5 animate-spin text-muted-foreground" aria-label="Cargando" />
        </div>
      ) : estado.cuentaPropia ? (
        <Alert>
          <Users aria-hidden />
          <AlertTitle>Tiene su propia cuenta</AlertTitle>
          <AlertDescription>
            <p>El paciente entra a Medilu con su email: no se le pueden sumar responsables.</p>
          </AlertDescription>
        </Alert>
      ) : (
        <div className="space-y-5">
          {estado.responsables.length > 0 ? (
            <ul className="divide-y divide-border rounded-lg border border-border">
              {estado.responsables.map((r) => (
                <li key={r.email ?? ""} className="flex items-center gap-3 p-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{r.nombre || r.email}</p>
                    {r.nombre && <p className="truncate text-xs text-muted-foreground">{r.email}</p>}
                  </div>
                  {r.parentesco && <Badge variant="secondary">{PARENTESCO_LABEL[r.parentesco]}</Badge>}
                  {estado.responsables.length > 1 && r.email && (
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Quitar a ${r.email}`}
                      disabled={quitando === r.email}
                      onClick={() => quitar(r.email as string)}
                    >
                      {quitando === r.email ? <Loader2 className="animate-spin" /> : <X />}
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">
              Todavía no tiene cuenta. Si es menor o no tiene email, sumá a sus responsables: así ven
              su historia desde sus propias cuentas.
            </p>
          )}

          {resultado && <ResultadoResponsables resultados={[resultado]} />}

          <form onSubmit={agregar} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-[1fr_9rem]">
              <Field label="Email del responsable" htmlFor="nuevo-resp-email" hint="Tiene que ser el suyo: ahí le llega el acceso.">
                <Input
                  id="nuevo-resp-email"
                  type="email"
                  autoComplete="off"
                  className="h-10"
                  value={nuevo.email}
                  onChange={(e) => setNuevo((n) => ({ ...n, email: e.target.value }))}
                />
              </Field>
              <Field label="Parentesco" htmlFor="nuevo-resp-parentesco">
                <SelectField
                  id="nuevo-resp-parentesco"
                  value={nuevo.parentesco}
                  onValueChange={(v) => setNuevo((n) => ({ ...n, parentesco: v as Parentesco }))}
                  options={PARENTESCO_OPCIONES}
                />
              </Field>
            </div>
            <Button type="submit" disabled={guardando}>
              {guardando ? <Loader2 className="animate-spin" /> : <UserPlus />} Sumar responsable
            </Button>
          </form>
          {estado.responsables.length === 1 && (
            <p className="text-xs text-muted-foreground">
              Para cambiar al único responsable, primero sumá al nuevo y después sacá al anterior.
            </p>
          )}
        </div>
      )}

      <DialogFooter>
        <Button variant="outline" onClick={onClose}>
          Cerrar
        </Button>
      </DialogFooter>
    </>
  )
}
