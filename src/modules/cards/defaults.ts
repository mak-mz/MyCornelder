import {
  ALL_PERMISSION_KEYS,
  type PermissionKey,
} from "@/modules/authorization/permissions";
import type { CardBrand, CardQr, CardWallet, FieldDef } from "./schemas";

/** Every `cards:*` permission, read from the catalogue so the list can't drift. */
export const CARD_PERMISSION_KEYS: readonly PermissionKey[] = ALL_PERMISSION_KEYS.filter(
  (key) => key.startsWith("cards:"),
);

export interface CardTemplateContent {
  brand: CardBrand;
  fields: readonly FieldDef[];
  wallet: CardWallet;
  qr: CardQr;
}

/** Written as the vCard ORG. */
export const CARD_ORGANISATION = "Cornelder de Moçambique";

const ALL = { web: true, vcard: true, appleFront: false, appleBack: true, google: true };
const FRONT = { ...ALL, appleFront: true, appleBack: false };

/**
 * The template seeded by the `cdm_cards` migration, in Cornelder colours
 * (ADR-010). The migration's JSON must match this exactly; a test checks it.
 */
export const DEFAULT_CARD_TEMPLATE: CardTemplateContent = {
  brand: {
    primaryColor: "#2E2E6F",
    accentColor: "#FF9012",
    textColor: "#1F140F",
    backgroundColor: "#FFFFFF",
    font: "dax",
    corner: "rounded",
  },
  fields: [
    {
      key: "displayName",
      source: "profile.displayName",
      type: "text",
      label: { pt: "Nome", en: "Name" },
      edit: "locked",
      required: true,
      show: FRONT,
    },
    {
      key: "jobTitle",
      source: "profile.jobTitle",
      type: "text",
      label: { pt: "Cargo", en: "Job title" },
      edit: "locked",
      required: false,
      show: FRONT,
    },
    {
      key: "department",
      source: "department.name",
      type: "text",
      label: { pt: "Departamento", en: "Department" },
      edit: "locked",
      required: false,
      show: ALL,
    },
    {
      key: "email",
      source: "user.email",
      type: "email",
      label: { pt: "E-mail", en: "Email" },
      edit: "locked",
      required: true,
      show: ALL,
    },
    {
      key: "mobilePhone",
      source: "profile.mobilePhone",
      type: "phone",
      label: { pt: "Telemóvel", en: "Mobile" },
      edit: "locked",
      required: false,
      privacy: "showMobilePhone",
      show: ALL,
    },
    {
      key: "phoneExt",
      source: "profile.phoneExt",
      type: "text",
      label: { pt: "Extensão", en: "Extension" },
      edit: "locked",
      required: false,
      show: { ...ALL, google: false },
    },
    {
      key: "location",
      source: "location.name",
      type: "text",
      label: { pt: "Local", en: "Location" },
      edit: "locked",
      required: false,
      show: { ...ALL, vcard: false },
    },
    {
      key: "linkedin",
      source: "custom",
      type: "url",
      label: { pt: "LinkedIn", en: "LinkedIn" },
      edit: "employee",
      required: false,
      show: ALL,
    },
    {
      key: "website",
      source: "custom",
      type: "url",
      label: { pt: "Website", en: "Website" },
      edit: "locked",
      required: false,
      defaultValue: "https://www.cornelder.co.mz",
      show: ALL,
    },
  ],
  wallet: {
    apple: {
      backgroundColor: "#2E2E6F",
      foregroundColor: "#FFFFFF",
      labelColor: "#FF9012",
    },
    google: {
      backgroundColor: "#2E2E6F",
      cardTitle: { pt: "Cornelder de Moçambique", en: "Cornelder de Moçambique" },
    },
  },
  qr: {
    foregroundColor: "#2E2E6F",
    backgroundColor: "#FFFFFF",
    withLogo: true,
    errorCorrection: "H",
    frameText: { pt: "Guarde o meu contacto", en: "Save my contact" },
  },
};
