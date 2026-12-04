import { useEffect, useState } from "react"
import { toast } from "sonner"
import { Building2, Clock, FileCheck, FileClock, Loader2 } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Field } from "@/components/form/Field"
import { SelectField } from "@/components/form/SelectField"
import { SkeletonLista } from "@/components/site/Skeletons"
import { api, ApiError } from "@/lib/api"

/**
 * Fase AE (etapa 3): el paciente pide la copia de su historia clínica a una de sus
 * clínicas. Ley 26.529, art. 14: se la tienen que entregar dentro de las 48 horas.
 * Ver backend/utils/hcSolicitudes.js.
 */

type Solicitud = {
  id: number
  clinicaId: string
  clinica: string
  estado: "pendiente" | "entregada" | "entregada_auto"
  creadoEn: string
  venceEn: string
  entregadaEn: string | null
}

type Datos = { clinicas: { clinicaId: string; clinica: string }[]; solicitudes: Solicitud[] }

const TZ = "America/Argentina/Buenos_Aires"

function fmt(iso: string) {
  return new Date(iso).toLocaleString("es-AR", {
    timeZone: TZ,
    day: "numeric",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  })
}

export function PedirCopiaHC() {
  const [datos, setDatos] = useState<Datos | null>(null)
  const [clinicaId, setClinicaId] = useState("")
  const [enviando, setEnviando] = useState(false)

  function cargar() {
    api
      .get<Datos>("/api/mi-cuenta/hc-solicitudes")
      .then((d) => {
        setDatos(d)
        if (d.clinicas.length === 1) setClinicaId(d.clinicas[0].clinicaId)
      })
      .catch(() => setDatos({ clinicas: [], solicitudes: [] }))
  }

  useEffect(cargar, [])

  if (datos && datos.clinicas.length === 0) return null

  const pendienteEn = new Set(
    (datos?.solicitudes || []).filter((s) => s.estado === "pendiente").map((s) => s.clinicaId)
  )
  const yaPendiente = !!clinicaId && pendienteEn.has(clinicaId)

  async function pedir() {
    if (!clinicaId) {
      toast.warning("Elegí el lugar de atención.")
      return
    }
    setEnviando(true)
    try {
      const r = await api.post<{ existente: boolean; solicitud: Solicitud }>("/api/mi-cuenta/hc-solicitudes", {
        clinicaId,
      })
      toast.success(
        r.existente
          ? "Ya tenías un pedido en curso en ese lugar."
          : `Listo: ${r.solicitud.clinica || "el lugar de atención"} tiene hasta el ${fmt(r.solicitud.venceEn)} para entregártela.`
      )
      cargar()
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "No se pudo enviar el pedido.")
    } finally {
      setEnviando(false)
    }
  }

  return (
    <Card className="mt-8">
      <CardContent className="p-4 sm:p-6">
        <h3 className="flex items-center gap-2 font-semibold">
          <FileClock className="size-5 text-primary" /> Pedir la copia de mi historia clínica
        </h3>
        <p className="mt-1 text-sm text-muted-foreground">
          Tu historia clínica es tuya. Si la pedís, el lugar donde te atendiste te tiene que entregar
          una copia completa dentro de las 48 horas (Ley 26.529). Te avisamos por email cuando esté.
        </p>

        {!datos ? (
          <SkeletonLista filas={1} accion={false} className="mt-4" />
        ) : (
          <>
            <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
              {datos.clinicas.length > 1 && (
                <Field label="Lugar de atención" htmlFor="pedir-hc-clinica" className="flex-1">
                  <SelectField
                    id="pedir-hc-clinica"
                    value={clinicaId}
                    onValueChange={setClinicaId}
                    placeholder="Elegí dónde pedirla"
                    options={datos.clinicas.map((c) => ({ value: c.clinicaId, label: c.clinica || "Sin nombre" }))}
                  />
                </Field>
              )}
              <Button onClick={pedir} disabled={enviando || yaPendiente || !clinicaId}>
                {enviando ? <Loader2 className="animate-spin" /> : <FileClock />}
                {yaPendiente ? "Pedido en curso" : "Pedir copia"}
              </Button>
            </div>

            {datos.solicitudes.length > 0 && (
              <ul className="mt-5 space-y-2 border-t border-border pt-4 text-sm">
                {datos.solicitudes.map((s) => (
                  <li key={s.id} className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    {s.clinica && (
                      <span className="flex items-center gap-1.5">
                        <Building2 className="size-3.5 text-muted-foreground" /> {s.clinica}
                      </span>
                    )}
                    <span className="text-muted-foreground">Pedida el {fmt(s.creadoEn)}</span>
                    {s.estado === "pendiente" ? (
                      <Badge variant="outline" className="font-normal">
                        <Clock /> En curso: vence el {fmt(s.venceEn)}
                      </Badge>
                    ) : (
                      <Badge variant="secondary" className="font-normal">
                        <FileCheck /> Entregada el {s.entregadaEn ? fmt(s.entregadaEn) : "—"}
                      </Badge>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </CardContent>
    </Card>
  )
}
