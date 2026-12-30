import {
  Color,
  DoubleSide,
  DynamicDrawUsage,
  InstancedMesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  Object3D,
  PlaneGeometry,
  Shape,
  ShapeGeometry,
  type BufferGeometry,
  type Material,
} from "three";
import { arc, type Burst } from "./acts";

const CONFETTI_COLORS = ["#14a89a", "#ffc83d", "#f4574d", "#38a3e8", "#9b7bf0"];
const SPARK_COLORS = ["#ffc42e", "#ffdf85", "#14a89a"];
const GRAVITY = 7;
// setelah ini semua kertas sudah jatuh ke luar layar
const CONFETTI_LIFE = 5;
const SPARK_LIFE = 0.75;

export type Particles = {
  mesh: InstancedMesh;
  // false kalau sudah selesai dan boleh dibuang
  update: (dt: number) => boolean;
};

const between = (min: number, max: number) => min + Math.random() * (max - min);
const dummy = new Object3D();

function instances(geometry: BufferGeometry, material: Material, colors: string[], count: number) {
  const mesh = new InstancedMesh(geometry, material, count);
  mesh.instanceMatrix.setUsage(DynamicDrawUsage);
  // batas geometrinya dihitung dari posisi awal, padahal potongannya menyebar
  mesh.frustumCulled = false;
  const color = new Color();
  for (let i = 0; i < count; i++) mesh.setColorAt(i, color.set(colors[i % colors.length]));
  return mesh;
}

function place(mesh: InstancedMesh, i: number) {
  dummy.updateMatrix();
  mesh.setMatrixAt(i, dummy.matrix);
  mesh.instanceMatrix.needsUpdate = true;
}

// Dari koin kertasnya menyebar ke segala arah; dari tepi layar ditembakkan
// miring ke tengah
function launch(from: Burst["from"], i: number, halfWidth: number) {
  if (from === "coin") {
    const angle = between(0, Math.PI * 2);
    const speed = between(1.5, 5.5);
    return {
      x: Math.cos(angle) * 0.5,
      y: between(-0.3, 0.8),
      z: between(-0.8, 1.2),
      vx: Math.cos(angle) * speed,
      vy: between(3, 8),
      vz: Math.sin(angle) * 1.2,
    };
  }
  const side = i % 2 ? 1 : -1;
  return {
    x: side * (halfWidth + 0.3),
    y: between(-3.4, -2.6),
    z: between(-0.8, 0.8),
    vx: -side * between(0.5, 2.2) * halfWidth,
    vy: between(8, 14),
    vz: between(-0.6, 0.6),
  };
}

// Potongan kertas yang meletup lalu melayang turun
export function createConfetti({ count, from }: Burst, halfWidth: number): Particles {
  const mesh = instances(
    new PlaneGeometry(0.2, 0.2),
    new MeshLambertMaterial({ side: DoubleSide }),
    CONFETTI_COLORS,
    count
  );
  const pieces = Array.from({ length: count }, (_, i) => ({
    ...launch(from, i, halfWidth),
    tumble: between(4, 11),
    sway: between(0, Math.PI * 2),
    // sebagian kotak, sebagian pita panjang
    width: between(0.4, 1),
    height: between(0.8, 1.5),
  }));
  let age = 0;

  return {
    mesh,
    update(dt) {
      age += dt;
      // hambatan udara, supaya letupannya cepat melambat
      const drag = Math.exp(-1.6 * dt);
      pieces.forEach((p, i) => {
        p.vx *= drag;
        p.vz *= drag;
        p.vy = p.vy * drag - GRAVITY * dt;
        p.x += (p.vx + Math.sin(age * 3 + p.sway) * 0.5) * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        dummy.position.set(p.x, p.y, p.z);
        dummy.rotation.set(age * p.tumble, i, age * p.tumble * 0.6);
        dummy.scale.set(p.width, p.height, 1);
        place(mesh, i);
      });
      return age < CONFETTI_LIFE;
    },
  };
}

// Bintang bersudut empat
function starGeometry() {
  const star = new Shape();
  star.moveTo(0, 1);
  for (const [x, y] of [[1, 0], [0, -1], [-1, 0], [0, 1]]) star.quadraticCurveTo(0, 0, x, y);
  return new ShapeGeometry(star, 6);
}

const sparkMaterial = () => new MeshBasicMaterial({ side: DoubleSide });

// Percikan bintang yang memancar dari tepi koin
export function createSparks(count: number, y: number): Particles {
  const mesh = instances(starGeometry(), sparkMaterial(), SPARK_COLORS, count);
  const stars = Array.from({ length: count }, (_, i) => ({
    angle: ((i + between(-0.3, 0.3)) / count) * Math.PI * 2,
    reach: between(0.9, 2),
    size: between(0.12, 0.26),
  }));
  let age = 0;

  return {
    mesh,
    update(dt) {
      age += dt;
      const p = Math.min(1, age / SPARK_LIFE);
      const travelled = 1 - (1 - p) ** 3;
      stars.forEach(({ angle, reach, size }, i) => {
        const radius = 1.1 + reach * travelled;
        dummy.position.set(Math.cos(angle) * radius, y + Math.sin(angle) * radius, 0.5);
        dummy.rotation.set(0, 0, angle + p * 2);
        dummy.scale.setScalar(size * (1 - p * p));
        place(mesh, i);
      });
      return p < 1;
    },
  };
}

// Kelip bintang yang terus berganti tempat di sekitar koin selama layarnya
// dibiarkan terbuka
export function createTwinkles(count: number): Particles {
  const mesh = instances(starGeometry(), sparkMaterial(), SPARK_COLORS, count);
  let age = 0;

  return {
    mesh,
    update(dt) {
      age += dt;
      for (let i = 0; i < count; i++) {
        const turn = age * 0.45 + i / count;
        const angle = (Math.floor(turn) * count + i) * 2.399963;
        const radius = 1.45 + 0.45 * ((i * 0.618034) % 1);
        dummy.position.set(Math.cos(angle) * radius, Math.sin(angle) * radius, 0.6);
        dummy.rotation.set(0, 0, turn);
        dummy.scale.setScalar(0.2 * arc(turn % 1));
        place(mesh, i);
      }
      return true;
    },
  };
}
