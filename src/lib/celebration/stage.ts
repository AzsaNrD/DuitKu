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
import { ACTS, type ActName } from "./acts";
import { createCoinFactory } from "./coin";
import { createConfetti } from "./confetti";

const FOV = 28;
// tinggi dunia yang terlihat di layar, dalam satuan yang dipakai acts.ts
const VIEW_HEIGHT = 8.6;
// koin utama (y = 0) berada sedikit di atas tengah layar, di atas tulisannya
const CENTER_Y = -0.1 * VIEW_HEIGHT;

// Memainkan satu adegan di dalam `container` dan mengembalikan fungsi untuk
// membereskannya. Melempar error kalau WebGL tidak tersedia.
export function playScene(container: HTMLElement, name: ActName) {
  const renderer = new WebGLRenderer({ alpha: true, antialias: true });
  const canvas = renderer.domElement;
  canvas.style.display = "block";
  container.append(canvas);

  const scene = new Scene();
  const camera = new PerspectiveCamera(FOV, 1, 0.1, 100);
  const distance = VIEW_HEIGHT / 2 / Math.tan((FOV * Math.PI) / 360);
  camera.position.set(0, CENTER_Y, distance);

  const key = new DirectionalLight("#ffffff", 2.4);
  key.position.set(3, 6, 6);
  const rim = new DirectionalLight("#d6fff8", 1.4);
  rim.position.set(-5, 3, -3);
  scene.add(new HemisphereLight("#ffffff", "#c9dcd8", 1.7), key, rim);

  const act = ACTS[name];
  const createCoin = createCoinFactory();
  const coins: Mesh[] = [];
  let confetti: ReturnType<typeof createConfetti> | null = null;
  let clock = 0;
  let last = 0;

  function frame(ms: number) {
    // jeda panjang (tab ditinggal) tidak boleh membuat gerakan melompat
    const dt = last ? Math.min(0.05, (ms - last) / 1000) : 0;
    last = ms;
    clock += dt;

    act.pose(clock, (VIEW_HEIGHT / 2) * camera.aspect).forEach((pose, i) => {
      if (!coins[i]) {
        coins[i] = createCoin();
        scene.add(coins[i]);
      }
      const coin = coins[i];
      coin.visible = pose.scale > 0;
      if (!coin.visible) return;
      coin.position.set(pose.x, pose.y, pose.z);
      coin.rotation.y = pose.spin;
      coin.scale.setScalar(pose.scale);
    });

    if (act.confetti && !confetti && clock >= act.confetti.at) {
      confetti = createConfetti(act.confetti.count);
      scene.add(confetti.mesh);
    }
    confetti?.update(dt);
    renderer.render(scene, camera);
  }

  const resize = new ResizeObserver(() => {
    const { clientWidth: width, clientHeight: height } = container;
    if (!width || !height) return;
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
    renderer.setSize(width, height);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setAnimationLoop(frame);
  });
  resize.observe(container);

  return () => {
    renderer.setAnimationLoop(null);
    resize.disconnect();
    confetti?.mesh.dispose();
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
  };
}
