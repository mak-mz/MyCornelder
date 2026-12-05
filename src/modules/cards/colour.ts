/** Colour helpers for card templates. Colours are `#RRGGBB` strings. */

export const HEX_COLOUR = /^#[0-9A-Fa-f]{6}$/;

/** Minimum contrast for body text (WCAG 2.2 AA). */
export const TEXT_MIN_CONTRAST = 4.5;
/** Minimum contrast for large labels and decorative text (WCAG 2.2 AA, large text). */
export const LABEL_MIN_CONTRAST = 3;
/** Minimum contrast for QR modules; below this, phone cameras misread codes. */
export const QR_MIN_CONTRAST = 4;

function channel(hex: string, offset: number): number {
  const value = Number.parseInt(hex.slice(offset, offset + 2), 16) / 255;
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

/** WCAG relative luminance, 0 (black) to 1 (white). */
export function relativeLuminance(hex: string): number {
  return 0.2126 * channel(hex, 1) + 0.7152 * channel(hex, 3) + 0.0722 * channel(hex, 5);
}

/** WCAG contrast ratio between two colours, 1 to 21, order-independent. */
export function contrastRatio(a: string, b: string): number {
  const [light, dark] = [relativeLuminance(a), relativeLuminance(b)].sort(
    (x, y) => y - x,
  );
  return (light + 0.05) / (dark + 0.05);
}

const LIGHT_TEXT = "#FFFFFF";
/** Cornelder Preto, the brand's text colour. */
const DARK_TEXT = "#1F140F";

/** The text colour, white or Preto, that reads best on `background`. */
export function readableTextOn(background: string): string {
  return contrastRatio(LIGHT_TEXT, background) >= contrastRatio(DARK_TEXT, background)
    ? LIGHT_TEXT
    : DARK_TEXT;
}
