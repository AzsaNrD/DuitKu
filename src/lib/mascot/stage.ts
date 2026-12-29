import {
  DirectionalLight,
  HemisphereLight,
  Mesh,
  PerspectiveCamera,
  Scene,
  Texture,
  WebGLRenderer,
  type Material,
} from "three";
import { ACTS, idlePose, isBlinking, type ActName } from "./acts";
import { createConfetti } from "./confetti";
import { createChicken, createCoinFactory } from "./model";

const FOV = 28;

export type StageView = {
  // tinggi dunia yang terlihat; makin besar, makin kecil ayamnya
  height: number;
  // titik tengah pandangan, diukur dari kaki ayam
  centerY: number;
  // batas frame per detik untuk adegan yang tampil terus-menerus
  maxFps?: number;
};

// Panggung 3D di dalam `container`. Melempar error kalau WebGL tidak tersedia.
export function createStage(container: HTMLElement, view: StageView) {
  const renderer = new WebGLRenderer({ alpha: true, antialias: true });
  const canvas = renderer.domElement;
  canvas.style.display = "block";
  container.append(canvas);

  const scene = new Scene();
  const camera = new PerspectiveCamera(FOV, 1, 0.1, 100);
  const distance = view.height / 2 / Math.tan((FOV * Math.PI) / 360);
  // sedikit dari atas, supaya lubang koinnya kelihatan
  camera.position.set(0, view.centerY + distance * 0.2, distance);
  camera.lookAt(0, view.centerY, 0);

  const key = new DirectionalLight("#ffffff", 2.4);
  key.position.set(3, 6, 6);
  const rim = new DirectionalLight("#d6fff8", 1.4);
  rim.position.set(-5, 3, -3);
  scene.add(new HemisphereLight("#ffffff", "#c9dcd8", 1.7), key, rim);

  const chicken = createChicken();
  scene.add(chicken.root);
  const createCoin = createCoinFactory();
  const coins: Mesh[] = [];

  let act: { name: ActName; startedAt: number } | null = null;
  let confetti: ReturnType<typeof createConfetti> | null = null;
  // arah pandang ayam: tujuan dan posisi sekarang, -1 sampai 1
  const look = { x: 0, y: 0, toX: 0, toY: 0 };

  function removeConfetti() {
    if (!confetti) return;
    scene.remove(confetti.mesh);
    confetti.mesh.geometry.dispose();
    (confetti.mesh.material as Material).dispose();
    confetti.mesh.dispose();
    confetti = null;
  }

  function update(now: number, dt: number) {
    let pose = idlePose(now);
    if (act) {
      const { duration, confetti: burst, pose: poseAt } = ACTS[act.name];
      const t = now - act.startedAt;
      if (t < duration) {
        pose = poseAt(t);
        if (burst && t >= burst.at && !confetti) {
          confetti = createConfetti(burst.count);
          scene.add(confetti.mesh);
        }
      } else {
        act = null;
      }
    }
    chicken.apply(pose, isBlinking(now));

    const follow = 1 - Math.exp(-6 * dt);
    look.x += (look.toX - look.x) * follow;
    look.y += (look.toY - look.y) * follow;
    chicken.root.rotation.y += look.x * 0.5;
    chicken.root.rotation.x = look.y * 0.18;

    while (coins.length < pose.coins.length) {
      const coin = createCoin();
      coins.push(coin);
      scene.add(coin);
    }
    coins.forEach((coin, i) => {
      const at = pose.coins[i];
      coin.visible = !!at;
      if (!at) return;
      coin.position.set(at.x, at.y, 0);
      coin.rotation.y = at.spin;
      // skala 0 membuat matriksnya tidak bisa dibalik
      coin.scale.setScalar(Math.max(0.001, at.scale));
    });
    confetti?.update(dt);
  }

  const minFrame = view.maxFps ? 1000 / view.maxFps - 2 : 0;
  let last = 0;
  let clock = 0;
  function frame(ms: number) {
    if (last && ms - last < minFrame) return;
    // jeda panjang (tab ditinggal) tidak boleh membuat gerakan melompat
    const dt = last ? Math.min(0.05, (ms - last) / 1000) : 0;
    last = ms;
    clock += dt;
    update(clock, dt);
    renderer.render(scene, camera);
  }

  const resize = new ResizeObserver(() => {
    const { clientWidth: width, clientHeight: height } = container;
    if (!width || !height) return;
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
    renderer.setSize(width, height);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
  });
  resize.observe(container);

  // berhenti menggambar saat tidak terlihat supaya hemat baterai
  const visibility = new IntersectionObserver(([entry]) => {
    last = 0;
    renderer.setAnimationLoop(entry.isIntersecting ? frame : null);
  });
  visibility.observe(container);
  update(0, 0);

  return {
    play(name: ActName) {
      removeConfetti();
      act = { name, startedAt: clock };
    },
    lookAt(x: number, y: number) {
      look.toX = x;
      look.toY = y;
    },
    dispose() {
      renderer.setAnimationLoop(null);
      resize.disconnect();
      visibility.disconnect();
      removeConfetti();
      scene.traverse((object) => {
        if (!(object instanceof Mesh)) return;
        object.geometry.dispose();
        for (const material of [object.material].flat() as Material[]) {
          for (const value of Object.values(material)) {
            if (value instanceof Texture) value.dispose();
          }
          material.dispose();
        }
      });
      renderer.dispose();
      // browser membatasi jumlah konteks WebGL yang hidup bersamaan
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}

export type Stage = ReturnType<typeof createStage>;
