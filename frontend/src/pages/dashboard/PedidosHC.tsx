import { useCallback, useEffect, useState } from "react"
import { Link } from "react-router-dom"
import { toast } from "sonner"
import { Clock, FileClock, FileStack, Loader2, User } from "lucide-react"
import { cn } from "cn"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Textarea } from "@/components/ui/textarea"
import { Alert, AlertDescription } from "@/components/ui/alert"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Field } from "@/components/form/Field"
import { Container } from "@/components/site/Section"
import { SkeletonLista } from "@/components/site/Skeletons"
import { api, ApiError } from "@/lib/api"

/**
 * Fase AE (etapa 3): pedidos de copia de la historia clínica que hicieron los
 * pacientes. Ley 26.529, art. 14: se entregan dentro de las 48 h, sin recortes; si
 * nadie la entrega, Medilu la entrega sola al vencer el plazo.
 * Ver backend/utils/hcSolicitudes.js.
 */

type Pedido = {
  id: number
  estado: "pendiente" | "entregada" | "entregada_auto"
  creadoEn: string
  venceEn: string
  entregadaEn: string | null
  solicitante: string
  paciente: string
  dni: string
  entregadaPor: string
}

const TZ = "America/Argentina/Buenos_Aires"

function fmtFechaHora(iso: string) {
  return new Date(iso).toLocaleString("es-AR", {
    timeZone: TZ,
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  })
}

function faltan(iso: string) {
  const h = (new Date(iso).getTime() - Date.now()) / 3_600_000
  if (h <= 0) return { texto: "Venció: se entrega sola en minutos", urgente: true }
  if (h < 1) return { texto: `Faltan ${Math.max(1, Math.round(h * 60))} min`, urgente: true }
  return { texto: `Faltan ${Math.floor(h)} h`, urgente: h <= 6 }
}

export default function PedidosHC() {
  const [datos, setDatos] = useState<{ pendientes: Pedido[]; entregadas: Pedido[] } | null>(null)
  const [error, setError] = useState("")
  const [entregar, setEntregar] = useState<Pedido | null>(null)

  const cargar = useCallback(() => {
    api
      .get<{ pendientes: Pedido[]; entregadas: Pedido[] }>("/pacient/hc-solicitudes")
      .then((d) => {
        setDatos(d)
        setError("")
      })
      .catch((err) => setError(err instanceof ApiError ? err.message : "No se pudieron cargar los pedidos."))
  }, [])

  useEffect(() => {
    cargar()
  }, [cargar])

  return (
    <Container className="py-8 sm:py-12">
      <div className="mb-8">
        <h1 className="text-2xl font-semibold sm:text-3xl">Pedidos de historia clínica</h1>
        <p className="mt-1 max-w-2xl text-muted-foreground">
          Pacientes que pidieron la copia de su historia clínica. Hay que entregarla dentro de las 48
          horas y completa (Ley 26.529, art. 14). Si nadie la entrega a tiempo, Medilu la entrega sola.
        </p>
      </div>

      {error ? (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : !datos ? (
        <SkeletonLista filas={3} />
      ) : (
        <div className="space-y-10">
          <section>
            <h2 className="mb-3 flex items-center gap-2 font-semibold">
              <FileClock className="size-4 text-muted-foreground" /> Pendientes
              <Badge variant="secondary" className="font-normal">
                {datos.pendientes.length}
              </Badge>
            </h2>
            {datos.pendientes.length === 0 ? (
              <Card>
                <CardContent className="p-8 text-center text-sm text-muted-foreground">
                  No hay pedidos pendientes.
                </CardContent>
              </Card>
            ) : (
              <div className="space-y-3">
                {datos.pendientes.map((p) => {
                  const f = faltan(p.venceEn)
                  return (
                    <Card key={p.id}>
                      <CardContent className="flex flex-wrap items-center gap-4 p-4 sm:p-5">
                        <div className="min-w-0 flex-1">
                          <p className="flex items-center gap-2 font-medium">
                            <User className="size-4 text-muted-foreground" /> {p.paciente || "Paciente"}
                          </p>
                          <p className="mt-1 text-sm text-muted-foreground">
                            DNI {p.dni} · Pedido el {fmtFechaHora(p.creadoEn)}
                            {p.solicitante && p.solicitante !== p.paciente ? ` por ${p.solicitante}` : ""}
                          </p>
                          <p
                            className={cn(
                              "mt-1 flex items-center gap-1.5 text-sm",
                              f.urgente ? "font-medium text-destructive" : "text-muted-foreground"
                            )}
                          >
                            <Clock className="size-3.5" /> {f.texto} (vence el {fmtFechaHora(p.venceEn)})
                          </p>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <Button variant="outline" asChild>
                            <Link to="/dashboard/registro-clinico" state={{ dni: p.dni }}>
                              Ver ficha
                            </Link>
                          </Button>
                          <Button onClick={() => setEntregar(p)}>
                            <FileStack /> Entregar copia completa
                          </Button>
                        </div>
                      </CardContent>
                    </Card>
                  )
                })}
              </div>
            )}
          </section>

          {datos.entregadas.length > 0 && (
            <section>
              <h2 className="mb-3 font-semibold">Entregados</h2>
              <ul className="divide-y divide-border rounded-xl border border-border">
                {datos.entregadas.map((p) => (
                  <li key={p.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 text-sm">
                    <span className="font-medium">{p.paciente || "Paciente"}</span>
                    <span className="text-muted-foreground">DNI {p.dni}</span>
                    <span className="text-muted-foreground">
                      Entregada el {p.entregadaEn ? fmtFechaHora(p.entregadaEn) : "—"}
                    </span>
                    {p.estado === "entregada_auto" ? (
                      <Badge variant="outline" className="font-normal">
                        Automática (venció el plazo)
                      </Badge>
                    ) : (
                      p.entregadaPor && <span className="text-muted-foreground">por {p.entregadaPor}</span>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}

      <EntregarDialog
        pedido={entregar}
        onClose={() => setEntregar(null)}
        onEntregado={() => {
          setEntregar(null)
          cargar()
        }}
      />
    </Container>
  )
}

function EntregarDialog({
  pedido,
  onClose,
  onEntregado,
}: {
  pedido: Pedido | null
  onClose: () => void
  onEntregado: () => void
}) {
  const [nota, setNota] = useState("")
  const [enviando, setEnviando] = useState(false)

  useEffect(() => {
    if (pedido) setNota("")
  }, [pedido])

  async function confirmar() {
    if (!pedido) return
    setEnviando(true)
    try {
      await api.post(`/pacient/hc-solicitudes/${pedido.id}/entregar`, nota.trim() ? { nota: nota.trim() } : {})
      toast.success(`Le entregaste la copia completa a ${pedido.paciente || "el paciente"}`)
      onEntregado()
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "No se pudo entregar la copia.")
      if (err instanceof ApiError && err.status === 409) onEntregado()
    } finally {
      setEnviando(false)
    }
  }

  return (
    <Dialog open={!!pedido} onOpenChange={(o) => !o && !enviando && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Entregar copia completa</DialogTitle>
          <DialogDescription>
            {pedido?.paciente || "El paciente"} la va a ver en su cuenta, en "Mi historia", y le avisamos
            por email. Incluye toda la historia clínica de tu clínica: no se puede recortar.
          </DialogDescription>
        </DialogHeader>
        <Field
          label="Nota para el paciente (opcional)"
          htmlFor="entregar-nota"
          hint="Por ejemplo, una explicación en palabras simples de lo más importante."
        >
          <Textarea
            id="entregar-nota"
            rows={4}
            maxLength={10000}
            value={nota}
            onChange={(e) => setNota(e.target.value)}
          />
        </Field>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={enviando}>
            Cancelar
          </Button>
          <Button onClick={confirmar} disabled={enviando}>
            {enviando ? <Loader2 className="animate-spin" /> : <FileStack />}
            Entregar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
