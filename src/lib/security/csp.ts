/**
 * Content-Security-Policy for every page.
 *
 * - Scripts: only same-origin scripts carrying this request's nonce
 *   ('strict-dynamic' lets them load their own chunks). Dev adds 'unsafe-eval'
 *   for React Refresh.
 * - Styles: 'unsafe-inline' is kept because React `style` attributes (e.g. the
 *   logo width) are inline styles; style injection cannot execute code.
 * - No framing, no plugins, forms only post back to this origin.
 */
export function buildContentSecurityPolicy(nonce: string, isDev: boolean): string {
  const directives = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    // Uploaded video, and local previews while converting to WebM.
    "media-src 'self' blob:",
    `connect-src 'self'${isDev ? " ws: wss:" : ""}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(isDev ? [] : ["upgrade-insecure-requests"]),
  ];
  return directives.join("; ");
}
