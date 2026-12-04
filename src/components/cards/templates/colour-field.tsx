"use client";

import { FormField, fieldControlProps } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { HEX_COLOUR } from "@/modules/cards/colour";

interface ColourFieldProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  /** Extra line under the control, e.g. the contrast ratio. */
  hint?: string;
}

/** A colour picker and the same colour as #RRGGBB text, kept in step. */
export function ColourField({
  id,
  label,
  value,
  onChange,
  error,
  hint,
}: ColourFieldProps) {
  const errors = error ? [error] : undefined;
  return (
    <FormField id={id} label={label} errors={errors} hint={hint}>
      <div className="flex items-center gap-2">
        <input
          type="color"
          aria-label={label}
          value={HEX_COLOUR.test(value) ? value.toLowerCase() : "#000000"}
          onChange={(event) => onChange(event.target.value.toUpperCase())}
          className="border-border h-10 w-12 shrink-0 cursor-pointer rounded-md border bg-transparent p-1"
        />
        <Input
          {...fieldControlProps(id, errors, hint)}
          value={value}
          maxLength={7}
          spellCheck={false}
          onChange={(event) => onChange(event.target.value.trim().toUpperCase())}
          className="font-mono uppercase"
        />
      </div>
    </FormField>
  );
}
