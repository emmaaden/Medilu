import { Search } from "lucide-react"
import { Field } from "@/components/form/Field"
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group"

/** Campo de búsqueda con lupa, con su etiqueta. */
export function Buscador({
  id,
  label = "Buscar",
  value,
  onChange,
  placeholder,
  className,
}: {
  id: string
  label?: string
  value: string
  onChange: (v: string) => void
  placeholder?: string
  className?: string
}) {
  return (
    <Field label={label} htmlFor={id} className={className}>
      <InputGroup className="h-10">
        <InputGroupAddon>
          <Search />
        </InputGroupAddon>
        <InputGroupInput
          id={id}
          type="search"
          placeholder={placeholder}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      </InputGroup>
    </Field>
  )
}
