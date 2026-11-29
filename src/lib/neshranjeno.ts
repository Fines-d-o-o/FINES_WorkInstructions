import { useEffect } from "react";

// Neshranjene spremembe vseh obrazcev na strani (vsak ima svojo oznako, da eden ne izbriše stanja drugega).
// Gumb Nazaj in navigacija pred odhodom vprašata za potrditev.

const neshranjeni = new Set<object>();

/** true = lahko zapustimo stran (ni sprememb ali je uporabnik potrdil). */
export function lahkoZapustim(): boolean {
  if (!neshranjeni.size) return true;
  const ok = window.confirm("Imaš neshranjene spremembe. Jih želiš zavreči?");
  if (ok) neshranjeni.clear();
  return ok;
}

/** Komponenta s spremembami javi stanje; ob zapiranju zavihka brskalnik opozori. */
export function useNeshranjeno(imaSpremembe: boolean) {
  useEffect(() => {
    if (!imaSpremembe) return;
    const oznaka = {};
    neshranjeni.add(oznaka);
    const opozori = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", opozori);
    return () => {
      window.removeEventListener("beforeunload", opozori);
      neshranjeni.delete(oznaka);
    };
  }, [imaSpremembe]);
}
