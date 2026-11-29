"use client";

/** Opens the browser's print dialog, where the CV can also be saved as a PDF. */
export function PrintButton() {
  return (
    <button type="button" className="chip solid" onClick={() => window.print()}>
      Print or save as PDF
    </button>
  );
}
