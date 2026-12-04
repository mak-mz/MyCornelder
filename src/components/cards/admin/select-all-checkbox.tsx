"use client";

interface SelectAllCheckboxProps {
  formId: string;
  label: string;
}

/** Ticks or clears every `userId` checkbox that belongs to the given form. */
export function SelectAllCheckbox({ formId, label }: SelectAllCheckboxProps) {
  return (
    <input
      type="checkbox"
      aria-label={label}
      className="accent-accent size-4"
      onChange={(event) => {
        const checked = event.currentTarget.checked;
        document
          .querySelectorAll<HTMLInputElement>(`input[name="userId"][form="${formId}"]`)
          .forEach((box) => {
            box.checked = checked;
          });
      }}
    />
  );
}
