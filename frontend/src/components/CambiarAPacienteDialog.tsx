import { useState } from "react"
import { toast } from "sonner"
import { Loader2, UserRound } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { ApiError } from "@/lib/api"
import { activarPerfilPaciente } from "@/lib/perfil"

/**
 * Fase AJ: una cuenta del equipo que todavía no es paciente activa ese perfil.
 * Se crea su ficha personal (sin clínica, como un autoregistro) con los datos de la
 * cuenta y entra como paciente; vuelve al panel desde el header cuando quiera.
 */
export function CambiarAPacienteDialog({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const [activando, setActivando] = useState(false)

  async function activar() {
    setActivando(true)
    try {
      window.location.assign(await activarPerfilPaciente())
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "No se pudo activar tu perfil de paciente.")
      setActivando(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !activando && onOpenChange(o)}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Usar Medilu como paciente</DialogTitle>
          <DialogDescription>
            Vas a tener tu perfil de paciente con la misma cuenta: pedir turnos, ver tus turnos,
            tus estudios y tu historia clínica.
          </DialogDescription>
        </DialogHeader>
        <ul className="list-disc space-y-1.5 pl-5 text-sm text-muted-foreground">
          <li>Usamos tu nombre, DNI y fecha de nacimiento de la cuenta. Podés completar tu obra social en «Mi perfil».</li>
          <li>Tu ficha es personal: no aparece en la lista de pacientes de tu clínica.</li>
          <li>Para volver a tu panel de trabajo, usá el botón del menú de arriba.</li>
        </ul>
        <DialogFooter>
          <Button variant="outline" disabled={activando} onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button disabled={activando} onClick={activar}>
            {activando ? <Loader2 className="animate-spin" /> : <UserRound />}
            Activar y entrar como paciente
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
