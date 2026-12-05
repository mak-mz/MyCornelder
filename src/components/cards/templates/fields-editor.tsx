"use client";

import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { FormField, fieldControlProps } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import {
  FIELD_EDIT,
  FIELD_TYPES,
  type FieldDef,
  type FieldSource,
} from "@/modules/cards/schemas";
import {
  addField,
  availableSources,
  moveField,
  removeField,
  updateField,
} from "@/modules/cards/template-designer";
import type { SectionProps } from "./designer-sections";

const SHOW_KEYS = ["web", "vcard", "appleFront", "appleBack", "google"] as const;

/** The template's fields: order, names, who fills them in and where they show. */
export function FieldsEditor({ draft, onChange, errorFor }: SectionProps) {
  const t = useTranslations("adminCards.templates.fields");
  const sources = availableSources(draft.fields);
  const [toAdd, setToAdd] = useState<FieldSource>("custom");
  const setFields = (fields: FieldDef[]) => onChange({ ...draft, fields });
  const addable = sources.includes(toAdd) ? toAdd : "custom";

  return (
    <div className="space-y-4">
      {draft.fields.length === 0 ? (
        <p className="text-muted-foreground text-sm">{t("empty")}</p>
      ) : (
        <ol className="space-y-3">
          {draft.fields.map((field, index) => (
            <li key={`${field.key}-${index}`}>
              <FieldCard
                field={field}
                index={index}
                last={index === draft.fields.length - 1}
                errorFor={(path) => errorFor(`fields.${index}.${path}`)}
                onChange={(patch) => setFields(updateField(draft.fields, index, patch))}
                onMove={(delta) => setFields(moveField(draft.fields, index, delta))}
                onRemove={() => setFields(removeField(draft.fields, index))}
              />
            </li>
          ))}
        </ol>
      )}
      <div className="flex flex-wrap items-end gap-3">
        <FormField id="field-add" label={t("addSource")}>
          <Select
            id="field-add"
            value={addable}
            onChange={(event) => setToAdd(event.target.value as FieldSource)}
            className="sm:w-64"
          >
            {sources.map((source) => (
              <option key={source} value={source}>
                {t(`sources.${source}`)}
              </option>
            ))}
          </Select>
        </FormField>
        <Button
          type="button"
          variant="secondary"
          onClick={() => setFields(addField(draft.fields, addable))}
        >
          <Plus aria-hidden="true" />
          {t("add")}
        </Button>
      </div>
    </div>
  );
}

interface FieldCardProps {
  field: FieldDef;
  index: number;
  last: boolean;
  errorFor: (path: string) => string | undefined;
  onChange: (patch: Partial<FieldDef>) => void;
  onMove: (delta: -1 | 1) => void;
  onRemove: () => void;
}

function FieldCard({
  field,
  index,
  last,
  errorFor,
  onChange,
  onMove,
  onRemove,
}: FieldCardProps) {
  const t = useTranslations("adminCards.templates.fields");
  const name = field.label.pt || field.key;
  const hasError = [
    "key",
    "type",
    "edit",
    "defaultValue",
    "privacy",
    "source",
    "label.pt",
    "label.en",
  ].some((path) => errorFor(path));
  return (
    <details
      className="border-border bg-surface rounded-lg border"
      open={hasError || undefined}
    >
      <summary className="flex cursor-pointer items-center gap-3 px-4 py-3">
        <span className="min-w-0 flex-1">
          <span className="font-medium">{name}</span>
          <span className="text-muted-foreground ml-2 text-xs">
            {t(`sources.${field.source}`)}
          </span>
          {hasError ? <span className="text-danger ml-2 text-xs">●</span> : null}
        </span>
        <FieldButton
          label={t("moveUp", { name })}
          disabled={index === 0}
          onClick={() => onMove(-1)}
        >
          <ArrowUp aria-hidden="true" />
        </FieldButton>
        <FieldButton
          label={t("moveDown", { name })}
          disabled={last}
          onClick={() => onMove(1)}
        >
          <ArrowDown aria-hidden="true" />
        </FieldButton>
        <FieldButton label={t("remove", { name })} onClick={onRemove}>
          <Trash2 aria-hidden="true" />
        </FieldButton>
      </summary>
      <div className="border-border space-y-4 border-t p-4">
        <FieldBody field={field} index={index} errorFor={errorFor} onChange={onChange} />
      </div>
    </details>
  );
}

function FieldButton(props: {
  label: string;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      aria-label={props.label}
      title={props.label}
      disabled={props.disabled}
      onClick={(event) => {
        // Inside <summary>: act without opening or closing the block.
        event.preventDefault();
        props.onClick();
      }}
      className="size-8"
    >
      {props.children}
    </Button>
  );
}

function FieldBody({
  field,
  index,
  errorFor,
  onChange,
}: Pick<FieldCardProps, "field" | "index" | "errorFor" | "onChange">) {
  const t = useTranslations("adminCards.templates.fields");
  const id = (name: string) => `field-${index}-${name}`;
  const errors = (path: string) => {
    const message = errorFor(path);
    return message ? [message] : undefined;
  };
  const custom = field.source === "custom";

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        {(["pt", "en"] as const).map((language) => (
          <FormField
            key={language}
            id={id(`label-${language}`)}
            label={language === "pt" ? t("labelPt") : t("labelEn")}
            errors={errors(`label.${language}`)}
          >
            <Input
              {...fieldControlProps(id(`label-${language}`), errors(`label.${language}`))}
              value={field.label[language]}
              maxLength={40}
              onChange={(event) =>
                onChange({ label: { ...field.label, [language]: event.target.value } })
              }
            />
          </FormField>
        ))}
      </div>
      {custom ? (
        <CustomFieldControls field={field} id={id} errors={errors} onChange={onChange} />
      ) : (
        <p className="text-muted-foreground text-sm">
          {t("fromProfile")} {field.privacy ? t("privacyTied") : null}
        </p>
      )}
      <Checkbox
        id={id("required")}
        label={t("required")}
        checked={field.required}
        onChange={(event) => onChange({ required: event.target.checked })}
      />
      <fieldset>
        <legend className="mb-2 text-sm font-medium">{t("show")}</legend>
        <div className="flex flex-wrap gap-x-6 gap-y-2">
          {SHOW_KEYS.map((key) => (
            <Checkbox
              key={key}
              id={id(`show-${key}`)}
              label={t(`shows.${key}`)}
              checked={field.show[key]}
              onChange={(event) =>
                onChange({ show: { ...field.show, [key]: event.target.checked } })
              }
            />
          ))}
        </div>
      </fieldset>
    </>
  );
}

function CustomFieldControls({
  field,
  id,
  errors,
  onChange,
}: {
  field: FieldDef;
  id: (name: string) => string;
  errors: (path: string) => string[] | undefined;
  onChange: (patch: Partial<FieldDef>) => void;
}) {
  const t = useTranslations("adminCards.templates.fields");
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <FormField id={id("key")} label={t("key")} errors={errors("key")}>
        <Input
          {...fieldControlProps(id("key"), errors("key"))}
          value={field.key}
          maxLength={40}
          spellCheck={false}
          className="font-mono"
          onChange={(event) => onChange({ key: event.target.value.trim() })}
        />
      </FormField>
      <FormField id={id("type")} label={t("type")} errors={errors("type")}>
        <Select
          {...fieldControlProps(id("type"), errors("type"))}
          value={field.type}
          onChange={(event) => onChange({ type: event.target.value as FieldDef["type"] })}
        >
          {FIELD_TYPES.map((type) => (
            <option key={type} value={type}>
              {t(`types.${type}`)}
            </option>
          ))}
        </Select>
      </FormField>
      <FormField id={id("edit")} label={t("edit")} errors={errors("edit")}>
        <Select
          {...fieldControlProps(id("edit"), errors("edit"))}
          value={field.edit}
          onChange={(event) => onChange({ edit: event.target.value as FieldDef["edit"] })}
        >
          {FIELD_EDIT.map((edit) => (
            <option key={edit} value={edit}>
              {t(`edits.${edit}`)}
            </option>
          ))}
        </Select>
      </FormField>
      <FormField
        id={id("default")}
        label={t("defaultValue")}
        errors={errors("defaultValue")}
      >
        <Input
          {...fieldControlProps(id("default"), errors("defaultValue"))}
          value={field.defaultValue ?? ""}
          maxLength={200}
          onChange={(event) =>
            onChange({
              defaultValue: event.target.value === "" ? undefined : event.target.value,
            })
          }
        />
      </FormField>
    </div>
  );
}
