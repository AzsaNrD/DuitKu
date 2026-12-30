import {
  EquirectangularReflectionMapping,
  Group,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  RingGeometry,
  SRGBColorSpace,
  type Texture,
} from "three";
import { HERO_SCALE, LANDED, easeOut, progress } from "./acts";
import { drawTexture } from "./texture";

const RAYS = 14;

// Ruangan studio sederhana yang terpantul di logam koin: langit-langit terang,
// lantai hangat, dan beberapa lampu kotak
export function createStudio(): Texture {
  const texture = drawTexture(512, 256, (ctx) => {
    const room = ctx.createLinearGradient(0, 0, 0, 256);
    room.addColorStop(0, "#ffffff");
    room.addColorStop(0.45, "#b9b2a4");
    room.addColorStop(0.55, "#6f6455");
    room.addColorStop(1, "#d9cdb8");
    ctx.fillStyle = room;
    ctx.fillRect(0, 0, 512, 256);
    ctx.fillStyle = "#ffffff";
    for (const [x, width] of [[30, 46], [150, 20], [250, 64], [400, 28]]) {
      ctx.fillRect(x, 50, width, 100);
    }
  });
  texture.mapping = EquirectangularReflectionMapping;
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

// Berkas cahaya yang memudar ke tepi
function raysTexture(): Texture {
  const texture = drawTexture(512, 512, (ctx) => {
    ctx.translate(256, 256);
    const fade = ctx.createRadialGradient(0, 0, 40, 0, 0, 256);
    fade.addColorStop(0, "rgba(255, 196, 46, 0.5)");
    fade.addColorStop(1, "rgba(255, 196, 46, 0)");
    ctx.fillStyle = fade;
    ctx.fillRect(-256, -256, 512, 512);
    const step = (Math.PI * 2) / RAYS;
    for (let i = 0; i < RAYS; i++) {
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, 256, i * step, (i + 0.5) * step);
      ctx.fill();
    }
  });
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

// Di belakang koin utama: cahaya yang mekar saat koin mendarat lalu berputar
// pelan, dan satu gelombang yang melebar
export function createBackdrop() {
  const rays = new Mesh(
    new PlaneGeometry(6.6, 6.6),
    new MeshBasicMaterial({ map: raysTexture(), transparent: true, depthWrite: false })
  );
  const wave = new Mesh(
    new RingGeometry(0.94, 1, 72),
    new MeshBasicMaterial({ color: "#ffc42e", transparent: true, depthWrite: false })
  );
  const group = new Group();
  group.add(rays, wave);
  group.position.z = -3;

  return {
    group,
    update(t: number) {
      const bloom = easeOut(progress(t, LANDED - 0.05, 0.7));
      rays.scale.setScalar(Math.max(0.001, bloom * (1 + 0.04 * Math.sin(t * 1.8))));
      rays.rotation.z = t * 0.18;

      const spread = progress(t, LANDED, 0.7);
      wave.visible = spread > 0 && spread < 1;
      wave.scale.setScalar(HERO_SCALE * (0.45 + 1.1 * easeOut(spread)));
      wave.material.opacity = 0.8 * (1 - spread);
    },
  };
}
