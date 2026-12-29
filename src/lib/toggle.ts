// Pilihan nyala/mati yang disimpan per perangkat di localStorage, bawaannya
// nyala. Bentuknya cocok untuk useSyncExternalStore.
export function createToggle(storageKey: string) {
  const listeners = new Set<() => void>();

  return {
    subscribe(callback: () => void) {
      listeners.add(callback);
      return () => {
        listeners.delete(callback);
      };
    },
    isOn() {
      try {
        return localStorage.getItem(storageKey) !== "off";
      } catch {
        return true;
      }
    },
    set(on: boolean) {
      try {
        localStorage.setItem(storageKey, on ? "on" : "off");
      } catch {
        // mode privat: pilihannya tidak tersimpan
      }
      listeners.forEach((notify) => notify());
    },
  };
}
