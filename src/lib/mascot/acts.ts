// Koreografi maskot. Tiap adegan adalah fungsi murni dari waktu (detik) ke
// pose, jadi stage.ts tinggal menerapkannya ke model setiap frame.
//
// Satuan jarak: badan ayam berjari-jari 1, kakinya di y = 0, dan lubang
// koinnya di sekitar y = SLOT_Y.
const SLOT_Y = 1.9;

export type CoinPose = { x: number; y: number; spin: number; scale: number };

export type Pose = {
  // tinggi lompatan
  y: number;
  // 1 = normal, < 1 gepeng, > 1 memanjang
  squash: number;
  // putaran badan ke kiri/kanan, dalam radian
  turn: number;
  // sayap terangkat, 0 sampai 1
  wings: number;
  happy: boolean;
  coins: CoinPose[];
};

type Act = {
  duration: number;
  confetti?: { at: number; count: number };
  pose: (t: number) => Pose;
};

export type ActName = "expense" | "income" | "transfer" | "saving" | "goal" | "hop";

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const progress = (t: number, start: number, duration: number) =>
  clamp01((t - start) / duration);
const easeInOut = (p: number) => p * p * (3 - 2 * p);
// 0 ke 1 lalu kembali ke 0
const bump = (p: number) => Math.sin(clamp01(p) * Math.PI);

const CROUCH = 0.16;
const LAND = 0.24;

// Lompatan lengkap dengan ancang-ancang dan pendaratan
function jump(t: number, start: number, duration: number, height: number) {
  const p = progress(t, start, duration);
  return {
    y: 4 * height * p * (1 - p),
    squash:
      -0.2 * bump(progress(t, start - CROUCH, CROUCH)) +
      0.14 * bump(p) -
      0.18 * bump(progress(t, start + duration, LAND)),
  };
}

const FALL = 0.45;

// Koin jatuh dari atas lalu masuk ke lubang; putarannya berhenti menghadap
// depan supaya pas dengan celahnya
function fall(t: number, start: number): CoinPose[] {
  const p = progress(t, start, FALL);
  if (p <= 0 || p >= 1) return [];
  return [
    {
      x: 0,
      y: 6 - (6 - SLOT_Y + 0.5) * p * p,
      spin: (1 - p) * Math.PI * 4,
      scale: Math.min(1, p * 5),
    },
  ];
}

const gulp = (t: number, start: number) =>
  -0.12 * bump(progress(t, start + FALL - 0.04, 0.18));

function collect(starts: number[], jumps: { at: number; height: number; spin?: boolean }[]) {
  return (t: number): Pose => {
    let y = 0;
    let squash = 1;
    let turn = 0;
    let wings = 0;
    for (const start of starts) squash += gulp(t, start);
    for (const { at, height, spin } of jumps) {
      const j = jump(t, at, 0.5, height);
      y += j.y;
      squash += j.squash;
      wings = Math.max(wings, bump(progress(t, at - 0.05, 0.7)));
      if (spin) turn += easeInOut(progress(t, at, 0.5)) * Math.PI * 2;
    }
    return {
      y,
      squash,
      turn,
      wings,
      happy: t > starts[0] + FALL,
      coins: starts.flatMap((start) => fall(t, start)),
    };
  };
}

export const ACTS: Record<ActName, Act> = {
  // koin meloncat keluar dari lubang, ayam melambaikan sayap
  expense: {
    duration: 1.9,
    pose(t) {
      const j = jump(t, 0.45, 0.42, 0.45);
      const p = progress(t, 0.5, 0.85);
      return {
        y: j.y,
        squash: 1 + j.squash,
        turn: 0.35 * bump(progress(t, 0.5, 1.1)),
        wings: progress(t, 0.5, 0.15) * (1 - progress(t, 1.5, 0.25)) * (0.75 + 0.25 * Math.sin(t * 16)),
        happy: t > 0.45,
        coins:
          p > 0 && p < 1
            ? [
                {
                  x: 2.1 * p,
                  y: SLOT_Y + 5.6 * p * (1.25 - p),
                  spin: p * Math.PI * 5,
                  scale: 1 - easeInOut(progress(p, 0.75, 0.25)),
                },
              ]
            : [],
      };
    },
  },
  income: {
    duration: 2.3,
    confetti: { at: 1.35, count: 70 },
    pose: collect([0.25, 0.4, 0.55, 0.7], [{ at: 1.35, height: 0.8, spin: true }]),
  },
  // koin melengkung dari kiri ke kanan dan ayam mengikutinya
  transfer: {
    duration: 1.9,
    pose(t) {
      const p = progress(t, 0.3, 1);
      const x = -2 + 4 * easeInOut(p);
      const j = jump(t, 0.6, 0.42, 0.35);
      return {
        y: j.y,
        squash: 1 + j.squash,
        turn: x * 0.3 * bump(p * 0.8 + 0.2),
        wings: 0.8 * bump(progress(t, 0.55, 0.6)),
        happy: t > 1.05,
        coins:
          p > 0 && p < 1
            ? [
                {
                  x,
                  y: 0.8 + 2.9 * bump(p),
                  spin: p * Math.PI * 4,
                  scale: Math.min(1, bump(p) * 4),
                },
              ]
            : [],
      };
    },
  },
  saving: {
    duration: 1.9,
    confetti: { at: 0.95, count: 36 },
    pose: collect([0.3], [{ at: 0.95, height: 0.6 }]),
  },
  goal: {
    duration: 3.2,
    confetti: { at: 1.5, count: 140 },
    pose: collect(
      [0.25, 0.37, 0.49, 0.61, 0.73, 0.85],
      [
        { at: 1.5, height: 1, spin: true },
        { at: 2.3, height: 0.5 },
      ]
    ),
  },
  // disapa di Dashboard
  hop: {
    duration: 1.1,
    pose: collect([0], [{ at: 0.5, height: 0.3 }]),
  },
};

const BLINK_EVERY = 3.6;

// Diam: bernapas pelan
export function idlePose(t: number): Pose {
  return {
    y: 0,
    squash: 1 + 0.018 * Math.sin(t * 2.2),
    turn: 0,
    wings: 0.06 + 0.06 * Math.sin(t * 2.2),
    happy: false,
    coins: [],
  };
}

export const isBlinking = (t: number) => t % BLINK_EVERY > BLINK_EVERY - 0.14;
