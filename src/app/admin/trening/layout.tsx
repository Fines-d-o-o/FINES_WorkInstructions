import type { ReactNode } from "react";
import { Trening } from "@/components/trening/Trening";

/**
 * AI trening: /admin/trening = Pregled, /admin/trening/<model> = Trening modela.
 * Trening je v layoutu, da ob menjavi pogleda podatki ostanejo naloženi; pogled določa URL (gumb nazaj deluje).
 */
export default function TreningLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <Trening />
      {children}
    </>
  );
}
