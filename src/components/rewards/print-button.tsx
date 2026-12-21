"use client";

import { Printer } from "lucide-react";

export function PrintButton() {
  return (
    <button type="button" className="button button-surya" onClick={() => window.print()}>
      <Printer size={15} aria-hidden="true" /> Print or save as PDF
    </button>
  );
}
