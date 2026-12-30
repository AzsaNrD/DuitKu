// Koreografi perayaan. Tiap adegan adalah fungsi murni dari waktu (detik) ke
// posisi koin, jadi stage.ts tinggal menerapkannya setiap frame. Koin utama
// berhenti di x = 0, y = 0.

export type CoinPose = {
  x: number;
  y: number;
  z: number;
  spin: number;
  scale: number;
  // 1 = bentuk asli, di bawah 1 = gepeng karena mendarat
  stretch?: number;
};

// Letupan kertas: dari koin, atau dari tepi kiri dan kanan layar
export type Burst = { at: number; count: number; from: "coin" | "sides" };

type Act = {
  bursts?: Burst[];
  // halfWidth: jarak dari tengah ke tepi layar
  pose: (t: number, halfWidth: number) => CoinPose[];
};

export type ActName = "expense" | "income" | "transfer" | "saving" | "goal";

export const progress = (t: number, start: number, duration: number) =>
  Math.min(1, Math.max(0, (t - start) / duration));
export const easeOut = (p: number) => 1 - (1 - p) ** 3;
// 0 ke 1 lalu kembali ke 0, seperti lintasan lemparan
export const arc = (p: number) => 4 * p * (1 - p);

export const HERO_SCALE = 2.6;
// saat koin utama mendarat
export const LANDED = 0.6;

// Sebaran memakai rasio emas, supaya merata tanpa pola yang kentara
const spread = (i: number) => ((i + 1) * 0.618034) % 1;
const vary = (i: number) => ((i + 1) * 0.754878) % 1;

// Koin utama: datang dari arah tertentu, memantul dua kali, dan berhenti di
// sisi centang (putaran ganjil dari PI). Sesudah itu melayang pelan.
function hero(t: number, enter: (p: number) => { x: number; y: number }): CoinPose {
  const { x, y } = enter(progress(t, 0, LANDED));
  const bounce =
    0.55 * arc(progress(t, LANDED, 0.34)) + 0.14 * arc(progress(t, LANDED + 0.34, 0.2));
  const settled = progress(t, 1.2, 0.6);
  return {
    x,
    y: y + bounce + settled * 0.07 * Math.sin((t - 1.2) * 2),
    z: 0,
    spin: easeOut(progress(t, 0, 1.25)) * Math.PI * 5 + settled * 0.3 * Math.sin((t - 1.2) * 1.7),
    scale: HERO_SCALE,
    stretch:
      1 -
      0.2 * arc(progress(t, LANDED - 0.05, 0.16)) -
      0.08 * arc(progress(t, LANDED + 0.3, 0.12)),
  };
}

const fromAbove = (p: number) => ({ x: 0, y: 6.5 * (1 - p * p) });
const tossed = (p: number) => ({ x: 0, y: -6.5 * (1 - p) + 2 * arc(p) });
const fromLeft = (halfWidth: number) => (p: number) => ({
  x: -(halfWidth + 1.5) * (1 - p),
  y: 1.6 * arc(p),
});

// Koin kecil yang turun di belakang koin utama
function rain(t: number, halfWidth: number, count: number): CoinPose[] {
  return Array.from({ length: count }, (_, i) => {
    const fall = t - 0.15 - i * 0.09;
    const y = 5.2 - 1.5 * fall - 3.2 * fall * fall;
    return {
      x: (spread(i) * 2 - 1) * Math.min(halfWidth, 5),
      y,
      z: -1.5 - vary(i),
      spin: fall * (4 + vary(i) * 5),
      // mengecil habis sebelum sampai ke tulisan
      scale: fall > 0 ? (0.7 + vary(i) * 0.5) * progress(y, -1.6, 1) : 0,
    };
  });
}

// Koin kecil yang mengekor di lintasan koin utama lalu menyatu dengannya
function trail(t: number, halfWidth: number, count: number): CoinPose[] {
  const path = fromLeft(halfWidth);
  return Array.from({ length: count }, (_, i) => {
    const p = progress(t, 0.1 + i * 0.08, LANDED);
    return {
      ...path(p),
      z: -0.8,
      spin: p * Math.PI * (4 + i),
      scale: p > 0 ? (1.1 - i * 0.12) * (1 - p ** 4) : 0,
    };
  });
}

// Koin kecil yang berputar masuk dari sekeliling, seperti ditabung
function gather(t: number, count: number): CoinPose[] {
  return Array.from({ length: count }, (_, i) => {
    const p = progress(t, LANDED - 0.1 + i * 0.07, 0.7);
    const angle = spread(i) * Math.PI * 2 + p * 2.4;
    const radius = 3.4 * (1 - p * p);
    return {
      x: Math.cos(angle) * radius,
      y: Math.sin(angle) * radius,
      z: -0.8,
      spin: p * Math.PI * 5,
      scale: (0.8 + vary(i) * 0.4) * Math.sqrt(arc(p)),
    };
  });
}

export const ACTS: Record<ActName, Act> = {
  // dilempar dari bawah, seperti uang yang dikeluarkan dari saku
  expense: {
    pose: (t) => [hero(t, tossed)],
  },
  income: {
    bursts: [{ at: LANDED, count: 80, from: "coin" }],
    pose: (t, halfWidth) => [hero(t, fromAbove), ...rain(t, halfWidth, 12)],
  },
  transfer: {
    pose: (t, halfWidth) => [hero(t, fromLeft(halfWidth)), ...trail(t, halfWidth, 6)],
  },
  saving: {
    bursts: [{ at: 1.4, count: 50, from: "coin" }],
    pose: (t) => [hero(t, fromAbove), ...gather(t, 10)],
  },
  goal: {
    bursts: [
      { at: LANDED, count: 110, from: "coin" },
      { at: 1.2, count: 90, from: "sides" },
      { at: 2, count: 90, from: "sides" },
    ],
    pose: (t, halfWidth) => [hero(t, fromAbove), ...rain(t, halfWidth, 22)],
  },
};
