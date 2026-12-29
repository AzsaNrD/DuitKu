type StageModule = typeof import("./stage");

let pending: Promise<StageModule> | null = null;
let loaded = false;

export const isStageLoaded = () => loaded;

// Three.js cukup besar, jadi hanya diunduh saat dibutuhkan dan cuma sekali
export function loadStage(): Promise<StageModule> {
  pending ??= import("./stage").then(
    (stage) => {
      loaded = true;
      return stage;
    },
    (error) => {
      // mis. koneksi putus: boleh dicoba lagi di kesempatan berikutnya
      pending = null;
      throw error;
    }
  );
  return pending;
}
