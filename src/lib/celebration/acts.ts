// Koreografi perayaan. Tiap adegan adalah fungsi murni dari waktu (detik) ke
// posisi koin, jadi stage.ts tinggal menerapkannya setiap frame. Koin utama
// berhenti di x = 0, y = 0.

export type CoinPose = {
  x: number;
  y: number;
  z: number;
  spin: number;
  scale: number;
};

type Act = {
  duration: number;
  confetti?: { at: number; count: number };
  // halfWidth: jarak dari tengah ke tepi layar
  pose: (t: number, halfWidth: number) => CoinPose[];
};

export type ActName = "expense" | "income" | "transfer" | "saving" | "goal";

const progress = (t: number, start: number, duration: number) =>
  Math.min(1, Math.max(0, (t - start) / duration));
const easeOut = (p: number) => 1 - (1 - p) ** 3;
// 0 ke 1 lalu kembali ke 0, seperti lintasan lemparan
const arc = (p: number) => 4 * p * (1 - p);

const HERO_SCALE = 2.6;
const LANDED = 0.6;

// Koin utama: datang dari arah tertentu, memantul dua kali, dan berhenti di
// sisi centang (putaran ganjil dari PI). Sesudah itu bergoyang pelan.
function hero(t: number, enter: (p: number) => { x: number; y: number }): CoinPose {
  const { x, y } = enter(progress(t, 0, LANDED));
  const bounce =
    0.55 * arc(progress(t, LANDED, 0.34)) + 0.14 * arc(progress(t, LANDED + 0.34, 0.2));
  const settled = progress(t, 1.2, 0.4);
  return {
    x,
    y: y + bounce,
    z: 0,
    spin: easeOut(progress(t, 0, 1.25)) * Math.PI * 5 + settled * 0.22 * Math.sin((t - 1.2) * 3),
    scale: HERO_SCALE,
  };
}

const fromAbove = (p: number) => ({ x: 0, y: 6.5 * (1 - p * p) });
const tossed = (p: number) => ({ x: 0, y: -6.5 * (1 - p) + 2 * arc(p) });

// Koin kecil yang turun di belakang koin utama. Sebarannya tetap memakai rasio
// emas, supaya merata tanpa pola yang kentara.
function rain(t: number, halfWidth: number, count: number): CoinPose[] {
  return Array.from({ length: count }, (_, i) => {
    const spread = ((i + 1) * 0.618034) % 1;
    const vary = ((i + 1) * 0.754878) % 1;
    const fall = t - 0.15 - i * 0.09;
    const y = 5.2 - 1.5 * fall - 3.2 * fall * fall;
    return {
      x: (spread * 2 - 1) * Math.min(halfWidth, 5),
      y,
      z: -1.5 - vary,
      spin: fall * (4 + vary * 5),
      // mengecil habis sebelum sampai ke tulisan
      scale: fall > 0 ? (0.7 + vary * 0.5) * progress(y, -1.6, 1) : 0,
    };
  });
}

export const ACTS: Record<ActName, Act> = {
  // dilempar dari bawah, seperti uang yang dikeluarkan dari saku
  expense: {
    duration: 1.8,
    pose: (t) => [hero(t, tossed)],
  },
  income: {
    duration: 2.3,
    confetti: { at: LANDED, count: 70 },
    pose: (t, halfWidth) => [hero(t, fromAbove), ...rain(t, halfWidth, 10)],
  },
  // melengkung masuk dari sisi kiri
  transfer: {
    duration: 1.8,
    pose: (t, halfWidth) => [
      hero(t, (p) => ({ x: -(halfWidth + 1.5) * (1 - p), y: 1.6 * arc(p) })),
    ],
  },
  saving: {
    duration: 2,
    confetti: { at: LANDED, count: 36 },
    pose: (t) => [hero(t, fromAbove)],
  },
  goal: {
    duration: 3.2,
    confetti: { at: LANDED, count: 150 },
    pose: (t, halfWidth) => [hero(t, fromAbove), ...rain(t, halfWidth, 22)],
  },
};
