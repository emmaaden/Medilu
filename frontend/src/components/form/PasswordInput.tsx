import { useState } from "react"
import { Eye, EyeOff } from "lucide-react"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"
import { cn } from "cn"

/**
 * Campo de contraseña con un botón (ojo) para mostrarla u ocultarla. Recibe las mismas
 * props que un <Input> (incluido el `register` de react-hook-form y lo que inyecta <Field>).
 */
export function PasswordInput({ className, ...props }: Omit<React.ComponentProps<"input">, "type">) {
  const [visible, setVisible] = useState(false)
  return (
    <InputGroup className={cn("pointer-coarse:h-11", className)}>
      <InputGroupInput
        {...props}
        type={visible ? "text" : "password"}
        // Visible como texto: que el teclado no la corrija ni la capitalice.
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        className="h-full"
      />
      <InputGroupAddon align="inline-end">
        <InputGroupButton
          size="icon-xs"
          aria-label={visible ? "Ocultar contraseña" : "Mostrar contraseña"}
          aria-pressed={visible}
          title={visible ? "Ocultar contraseña" : "Mostrar contraseña"}
          onClick={() => setVisible((v) => !v)}
          disabled={props.disabled}
        >
          {visible ? <EyeOff /> : <Eye />}
        </InputGroupButton>
      </InputGroupAddon>
    </InputGroup>
  )
}
