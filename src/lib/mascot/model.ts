import {
  CanvasTexture,
  ConeGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  SphereGeometry,
  SRGBColorSpace,
  TorusGeometry,
  type BufferGeometry,
  type Material,
} from "three";
import type { Pose } from "./acts";

type Vec3 = [number, number, number];

function part(
  geometry: BufferGeometry,
  material: Material,
  position: Vec3,
  scale: Vec3 = [1, 1, 1],
  rotation: Vec3 = [0, 0, 0]
) {
  const mesh = new Mesh(geometry, material);
  mesh.position.set(...position);
  mesh.scale.set(...scale);
  mesh.rotation.set(...rotation);
  return mesh;
}

const glazed = (color: string) =>
  new MeshStandardMaterial({ color, roughness: 0.32, metalness: 0.02 });

// Celengan ayam: badan bulat dengan lubang koin di punggung. Semuanya dari
// bentuk dasar, jadi tidak ada berkas model yang perlu diunduh.
export function createChicken() {
  const teal = glazed("#14a89a");
  const deepTeal = glazed("#0f7f76");
  const cream = glazed("#fff4dc");
  const coral = glazed("#f4574d");
  const orange = glazed("#ffa726");
  const white = glazed("#ffffff");
  const ink = new MeshBasicMaterial({ color: "#10242b" });
  const shine = new MeshBasicMaterial({ color: "#ffffff" });
  const ball = new SphereGeometry(1, 72, 48);

  const root = new Group();
  // titik nolnya di kaki, jadi badan gepeng ke arah lantai
  const body = new Group();
  root.add(body);

  body.add(
    part(ball, teal, [0, 1.05, 0], [1.08, 1, 0.98]),
    part(ball, cream, [0, 0.78, 0.4], [0.74, 0.66, 0.68]),
    // jengger
    part(ball, coral, [0, 2.13, 0.42], [0.13, 0.24, 0.2]),
    part(ball, coral, [0, 2.12, 0.22], [0.12, 0.2, 0.17]),
    part(ball, coral, [0, 1.94, 0.66], [0.12, 0.2, 0.17]),
    // lubang koin, melengkung mengikuti punggung
    part(new TorusGeometry(0.965, 0.04, 8, 24, 0.7), ink, [0, 1.05, 0], [1.08, 1, 1], [0, 0, Math.PI / 2 - 0.35]),
    // paruh dan gelambir
    part(new ConeGeometry(0.2, 0.42, 24), orange, [0, 1.2, 1.14], [1.1, 1, 0.8], [Math.PI / 2, 0, 0]),
    part(ball, coral, [0, 0.98, 1.03], [0.1, 0.15, 0.08])
  );

  for (const angle of [-0.45, 0, 0.45]) {
    body.add(part(ball, deepTeal, [angle * 0.6, 1.45, -1.02], [0.17, 0.5, 0.2], [-0.7, 0, -angle]));
  }

  const eyes: Group[] = [];
  const smiles: Mesh[] = [];
  const wings: Group[] = [];
  const smile = new TorusGeometry(0.15, 0.045, 10, 24, Math.PI);

  for (const side of [-1, 1]) {
    const eye = new Group();
    eye.position.set(side * 0.4, 1.46, 0.8);
    eye.rotation.set(-0.3, side * 0.38, 0);
    eye.add(
      part(ball, white, [0, 0, 0], [0.25, 0.28, 0.12]),
      part(ball, ink, [-side * 0.03, 0, 0.08], [0.15, 0.18, 0.07]),
      part(ball, shine, [0.03, 0.07, 0.145], [0.05, 0.055, 0.02])
    );
    eyes.push(eye);

    const happyEye = part(smile, ink, [side * 0.4, 1.42, 0.93], [1, 1, 1], [-0.3, side * 0.38, 0]);
    smiles.push(happyEye);

    // porosnya di bahu supaya sayap mengepak, bukan bergeser
    const wing = new Group();
    wing.position.set(side * 1, 1.25, 0.05);
    wing.add(part(ball, deepTeal, [side * 0.06, -0.32, 0], [0.16, 0.46, 0.4]));
    wings.push(wing);

    body.add(eye, happyEye, wing);
    root.add(part(ball, orange, [side * 0.38, 0.06, 0.22], [0.24, 0.1, 0.32]));
  }

  return {
    root,
    apply({ y, squash, turn, wings: lift, happy }: Pose, blinking: boolean) {
      root.position.y = y;
      root.rotation.y = turn;
      const spread = 1 / Math.sqrt(squash);
      body.scale.set(spread, squash, spread);
      eyes.forEach((eye) => {
        eye.visible = !happy;
        eye.scale.y = blinking ? 0.08 : 1;
      });
      smiles.forEach((arc) => (arc.visible = happy));
      wings[0].rotation.z = -0.12 - lift * 1.9;
      wings[1].rotation.z = 0.12 + lift * 1.9;
    },
  };
}

function coinFace() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#ffc83d";
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = "#e09b12";
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.arc(64, 64, 48, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = "#a86400";
  ctx.font = "800 50px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("Rp", 64, 67);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

// Pembuat koin; semua koin berbagi bentuk dan bahan yang sama
export function createCoinFactory() {
  const geometry = new CylinderGeometry(0.46, 0.46, 0.1, 40);
  // sisi datar silinder dihadapkan ke depan dengan tulisan tegak
  geometry.rotateY(Math.PI / 2);
  geometry.rotateX(Math.PI / 2);
  // gambar di tutup belakang silinder terpasang terbalik dari tutup depan
  const backFace = coinFace();
  backFace.center.set(0.5, 0.5);
  backFace.rotation = Math.PI;
  const edge = new MeshStandardMaterial({ color: "#eda91c", roughness: 0.3, metalness: 0.25 });
  const [front, back] = [coinFace(), backFace].map(
    (map) => new MeshStandardMaterial({ map, roughness: 0.35, metalness: 0.1 })
  );
  return () => new Mesh(geometry, [edge, front, back]);
}
