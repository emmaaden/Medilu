import { useState } from "react"
import { UserRound, UserSearch } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { ListaPacientes, nombrePaciente } from "@/components/dashboard/ListaPacientes"

export type PacienteElegido = { dni: string; nombre?: string }

/**
 * Campo de formulario para elegir un paciente de la clínica con el mismo buscador
 * del registro clínico (nombre, apellido o DNI), en un diálogo.
 */
export function PacienteSelector({
  id,
  value,
  onChange,
  disabled,
}: {
  id?: string
  value: PacienteElegido | null
  onChange: (p: PacienteElegido | null) => void
  disabled?: boolean
}) {
  const [abierto, setAbierto] = useState(false)

  return (
    <>
      {value ? (
        <div className="flex min-h-10 items-center gap-3 rounded-md border border-input px-3 py-1.5">
          <UserRound className="size-4 shrink-0 text-muted-foreground" />
          <div className="min-w-0 flex-1 text-sm">
            <p className="truncate font-medium">{value.nombre || `DNI ${value.dni}`}</p>
            {value.nombre && <p className="truncate text-xs text-muted-foreground">DNI {value.dni}</p>}
          </div>
          <Button
            id={id}
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setAbierto(true)}
            disabled={disabled}
          >
            Cambiar
          </Button>
        </div>
      ) : (
        <Button
          id={id}
          type="button"
          variant="outline"
          className="h-10 w-full justify-start font-normal text-muted-foreground"
          onClick={() => setAbierto(true)}
          disabled={disabled}
        >
          <UserSearch /> Elegir paciente
        </Button>
      )}

      <Dialog open={abierto} onOpenChange={setAbierto}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Elegir paciente</DialogTitle>
            <DialogDescription>Buscá por nombre, apellido o DNI.</DialogDescription>
          </DialogHeader>
          <ListaPacientes
            bare
            onElegir={(p) => {
              onChange({ dni: p.dni, nombre: nombrePaciente(p) })
              setAbierto(false)
            }}
          />
        </DialogContent>
      </Dialog>
    </>
  )
}
