/**
 * Administrator-controlled switches and their defaults (ADR-015). Defaults apply
 * until a value is saved. Kept free of server-only imports so tests and client
 * code can read them; `service.ts` reads and writes the saved values.
 */
export const BOOLEAN_SETTINGS = {
  "feedback.allowAnonymous": true,
  "recognition.requireModeration": true,
  "dashboard.showCelebrations": true,
  /** CdM Cards: off until the roll-out (see docs/CDM_CARDS_PLAN.md, phase 10). */
  "cards.enabled": false,
  /** CdM Cards: count QR, NFC and link scans (no IP, user agent or cookies). */
  "cards.scanAnalytics": false,
} as const;

export type BooleanSettingKey = keyof typeof BOOLEAN_SETTINGS;

export const BOOLEAN_SETTING_KEYS = Object.keys(BOOLEAN_SETTINGS) as BooleanSettingKey[];
