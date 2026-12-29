import {
  Color,
  DoubleSide,
  DynamicDrawUsage,
  InstancedMesh,
  MeshBasicMaterial,
  Object3D,
  PlaneGeometry,
} from "three";

const COLORS = ["#14a89a", "#ffc83d", "#f4574d", "#38a3e8", "#9b7bf0"];
const GRAVITY = 7;

type Piece = { x: number; y: number; z: number; vx: number; vy: number; vz: number; tumble: number };

const between = (min: number, max: number) => min + Math.random() * (max - min);

// Potongan kertas yang meletup dari sekitar koin lalu melayang turun
export function createConfetti(count: number) {
  const mesh = new InstancedMesh(
    new PlaneGeometry(0.17, 0.25),
    new MeshBasicMaterial({ side: DoubleSide }),
    count
  );
  mesh.instanceMatrix.setUsage(DynamicDrawUsage);
  // batas geometrinya dihitung dari posisi awal, padahal potongannya menyebar
  mesh.frustumCulled = false;

  const color = new Color();
  const pieces: Piece[] = Array.from({ length: count }, (_, i) => {
    mesh.setColorAt(i, color.set(COLORS[i % COLORS.length]));
    const angle = between(0, Math.PI * 2);
    const speed = between(1.5, 5.5);
    return {
      x: Math.cos(angle) * 0.5,
      y: between(-0.3, 0.8),
      z: between(-0.8, 1.2),
      vx: Math.cos(angle) * speed,
      vy: between(3, 8),
      vz: Math.sin(angle) * 1.2,
      tumble: between(4, 11),
    };
  });

  const dummy = new Object3D();
  let age = 0;

  return {
    mesh,
    update(dt: number) {
      age += dt;
      // hambatan udara, supaya letupannya cepat melambat
      const drag = Math.exp(-1.6 * dt);
      pieces.forEach((p, i) => {
        p.vx *= drag;
        p.vz *= drag;
        p.vy = p.vy * drag - GRAVITY * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        dummy.position.set(p.x, p.y, p.z);
        dummy.rotation.set(age * p.tumble, i, age * p.tumble * 0.6);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
