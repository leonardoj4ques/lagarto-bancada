/**
 * Lightweight print-capability check kept separate from pdfExport.ts so the
 * jsPDF bundle can be code-split and loaded on demand when exporting PDFs.
 */
export function isRunningInIframe(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top || window.frameElement !== null;
  } catch {
    return true;
  }
}

export function canUseDirectPrint(): boolean {
  if (typeof window === 'undefined') return false;
  if (typeof window.print !== 'function') return false;
  return !isRunningInIframe();
}
