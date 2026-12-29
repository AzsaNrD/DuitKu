import { useSyncExternalStore } from "react";
import { createToggle } from "@/lib/toggle";

// Maskot dan animasi perayaan 3D. Mati kalau dimatikan di menu tema atau kalau
// perangkat meminta gerakan dikurangi.
const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

const toggle = createToggle("duitku-3d");
export const setEffects3D = toggle.set;

const reducedMotion = () => window.matchMedia(REDUCED_MOTION).matches;

export const effects3DActive = () => toggle.isOn() && !reducedMotion();

function subscribe(callback: () => void) {
  const query = window.matchMedia(REDUCED_MOTION);
  const unsubscribe = toggle.subscribe(callback);
  query.addEventListener("change", callback);
  return () => {
    unsubscribe();
    query.removeEventListener("change", callback);
  };
}

// available: false saat perangkat meminta gerakan dikurangi, jadi pilihannya
// tidak perlu ditawarkan
export function useEffects3D(): { available: boolean; on: boolean } {
  const available = useSyncExternalStore(subscribe, () => !reducedMotion(), () => false);
  const on = useSyncExternalStore(subscribe, effects3DActive, () => false);
  return { available, on };
}
