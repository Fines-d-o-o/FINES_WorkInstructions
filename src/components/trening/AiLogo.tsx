import { Bot } from "lucide-react";
import type { AiModel } from "@/lib/trening";

/** Logotip AI-ja iz nastavitev (pot v public/ ali data URL); brez njega ikona robota. */
export function AiLogo({ ai, className = "h-5 w-5" }: { ai: Pick<AiModel, "logo" | "naziv">; className?: string }) {
  if (!ai.logo) return <Bot className={`shrink-0 text-ink-500 ${className}`} aria-label={ai.naziv} />;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- majhen logotip iz nastavitev
    <img src={ai.logo} alt={ai.naziv} className={`shrink-0 object-contain ${className}`} />
  );
}
