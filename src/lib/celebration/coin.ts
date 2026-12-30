import {
  CanvasTexture,
  CircleGeometry,
  LatheGeometry,
  Mesh,
  MeshStandardMaterial,
  RepeatWrapping,
  SRGBColorSpace,
  Vector2,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { drawTexture } from "./texture";

const SIZE = 256;
const CENTER = SIZE / 2;

type Colors = { base: string; ring: string; mark: string };
type Draw = (ctx: CanvasRenderingContext2D) => void;

// Makin terang makin menonjol
const RELIEF: Colors = { base: "#555555", ring: "#ffffff", mark: "#ffffff" };

function drawFace({ base, ring, mark }: Colors, drawMark: Draw): CanvasTexture {
  return drawTexture(SIZE, SIZE, (ctx) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, SIZE, SIZE);
    ctx.strokeStyle = ring;
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(CENTER, CENTER, 106, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = ctx.strokeStyle = mark;
    drawMark(ctx);
  });
}

// Gambar yang sama dipakai dua kali: sebagai warna dan sebagai timbulnya
function faceMaterial(colors: Colors, metalness: number, drawMark: Draw) {
  const map = drawFace(colors, drawMark);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 4;
  return new MeshStandardMaterial({
    map,
    bumpMap: drawFace(RELIEF, drawMark),
    bumpScale: 3,
    roughness: 0.32,
    metalness,
  });
}

const drawRupiah: Draw = (ctx) => {
  ctx.font = "800 112px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("Rp", CENTER, CENTER + 6);
};

const drawCheck: Draw = (ctx) => {
  ctx.lineWidth = 28;
  ctx.lineCap = ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(78, 132);
  ctx.lineTo(114, 168);
  ctx.lineTo(180, 94);
  ctx.stroke();
};

// Gerigi hanya di sisi samping koin (bagian tengah gambar); bibirnya mulus
function rimMaterial() {
  const ridges = drawTexture(8, 14, (ctx) => {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, 8, 14);
    ctx.fillStyle = "#000000";
    ctx.fillRect(0, 6, 4, 2);
  });
  ridges.wrapS = RepeatWrapping;
  ridges.repeat.set(90, 1);
  return new MeshStandardMaterial({
    color: "#f2b01e",
    bumpMap: ridges,
    bumpScale: 1.5,
    roughness: 0.25,
    metalness: 0.75,
  });
}

// Bibir koin sedikit lebih tinggi dari permukaannya, dengan tepi yang landai
function coinGeometry() {
  const profile = [
    [0.4, -0.045],
    [0.42, -0.065],
    [0.45, -0.065],
    [0.47, -0.045],
    [0.47, 0.045],
    [0.45, 0.065],
    [0.42, 0.065],
    [0.4, 0.045],
  ].map(([radius, height]) => new Vector2(radius, height));

  const rim = new LatheGeometry(profile, 72).rotateX(Math.PI / 2);
  const front = new CircleGeometry(0.41, 72).translate(0, 0, 0.045);
  const back = new CircleGeometry(0.41, 72).translate(0, 0, 0.045).rotateY(Math.PI);
  const parts = [rim, front, back];
  const coin = mergeGeometries(parts, true);
  parts.forEach((part) => part.dispose());
  return coin;
}

// Pembuat koin: depannya "Rp", belakangnya centang. Semua koin berbagi bentuk
// dan bahan yang sama.
export function createCoinFactory() {
  const geometry = coinGeometry();
  const materials = [
    rimMaterial(),
    faceMaterial({ base: "#ffc42e", ring: "#e39a0c", mark: "#a86400" }, 0.35, drawRupiah),
    faceMaterial({ base: "#0a776e", ring: "#ffc83d", mark: "#ffffff" }, 0.2, drawCheck),
  ];
  return () => new Mesh(geometry, materials);
}
