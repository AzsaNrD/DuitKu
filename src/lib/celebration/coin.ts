import {
  CanvasTexture,
  CylinderGeometry,
  Mesh,
  MeshStandardMaterial,
  SRGBColorSpace,
} from "three";

const SIZE = 256;
const CENTER = SIZE / 2;

function face(background: string, ring: string, draw: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIZE;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, SIZE, SIZE);
  ctx.strokeStyle = ring;
  ctx.lineWidth = 13;
  ctx.beginPath();
  ctx.arc(CENTER, CENTER, 98, 0, Math.PI * 2);
  ctx.stroke();
  draw(ctx);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

const rupiahFace = () =>
  face("#ffc83d", "#e09b12", (ctx) => {
    ctx.fillStyle = "#a86400";
    ctx.font = "800 100px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("Rp", CENTER, CENTER + 6);
  });

const checkFace = () =>
  face("#0f8a80", "#ffc83d", (ctx) => {
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 26;
    ctx.lineCap = ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(84, 132);
    ctx.lineTo(116, 164);
    ctx.lineTo(174, 98);
    ctx.stroke();
  });

// Pembuat koin: depannya "Rp", belakangnya centang. Semua koin berbagi bentuk
// dan bahan yang sama.
export function createCoinFactory() {
  const geometry = new CylinderGeometry(0.46, 0.46, 0.09, 72);
  // sisi datar silinder dihadapkan ke depan dengan tulisan tegak
  geometry.rotateY(Math.PI / 2);
  geometry.rotateX(Math.PI / 2);

  // gambar di tutup belakang silinder terpasang terbalik dari tutup depan
  const back = checkFace();
  back.center.set(0.5, 0.5);
  back.rotation = Math.PI;

  const materials = [
    new MeshStandardMaterial({ color: "#eda91c", roughness: 0.3, metalness: 0.25 }),
    new MeshStandardMaterial({ map: rupiahFace(), roughness: 0.35, metalness: 0.1 }),
    new MeshStandardMaterial({ map: back, roughness: 0.35, metalness: 0.1 }),
  ];
  return () => new Mesh(geometry, materials);
}
