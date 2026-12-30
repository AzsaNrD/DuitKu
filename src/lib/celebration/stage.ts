import {
  DirectionalLight,
  HemisphereLight,
  InstancedMesh,
  Mesh,
  PerspectiveCamera,
  Scene,
  Texture,
  WebGLRenderer,
  type Material,
} from "three";
import { ACTS, LANDED, arc, type ActName } from "./acts";
import { createBackdrop, createStudio } from "./backdrop";
import { createCoinFactory } from "./coin";
import { createConfetti, createSparks, createTwinkles, type Particles } from "./particles";

const FOV = 28;
// tinggi dunia yang terlihat di layar, dalam satuan yang dipakai acts.ts
const VIEW_HEIGHT = 8.6;
// koin utama (y = 0) berada sedikit di atas tengah layar, di atas tulisannya
const CENTER_Y = -0.1 * VIEW_HEIGHT;

const HOP_SPEED = 6;
const HOP_GRAVITY = 20;
const HOP_SQUASH = 0.18;

export type Playing = {
  // layar diketuk: koinnya melompat dan berputar sekali
  poke: () => void;
  stop: () => void;
};

function disposeMesh(mesh: Mesh) {
  mesh.geometry.dispose();
  for (const material of [mesh.material].flat() as Material[]) {
    for (const value of Object.values(material)) {
      if (value instanceof Texture) value.dispose();
    }
    material.dispose();
  }
  if (mesh instanceof InstancedMesh) mesh.dispose();
}

// Lompatan karena ketukan, ditambahkan di atas gerakan dari acts.ts. Ketukan
// beruntun menyambung, tidak mengulang dari awal.
function createHop() {
  let y = 0;
  let speed = 0;
  let spin = 0;
  let spinTarget = 0;
  let squash = 1;

  return {
    start() {
      speed = HOP_SPEED;
      spinTarget += Math.PI * 2;
    },
    update(dt: number) {
      const airborne = y > 0 || speed > 0;
      if (airborne) {
        speed -= HOP_GRAVITY * dt;
        y = Math.max(0, y + speed * dt);
        if (y === 0) {
          speed = 0;
          squash = 0;
        }
      }
      squash = Math.min(1, squash + dt / 0.2);
      spin += (spinTarget - spin) * (1 - Math.exp(-7 * dt));
      return { y, spin, stretch: 1 - HOP_SQUASH * arc(squash) };
    },
  };
}

// Memainkan satu adegan di dalam `container`. Melempar error kalau WebGL tidak
// tersedia.
export function playScene(container: HTMLElement, name: ActName): Playing {
  const renderer = new WebGLRenderer({ alpha: true, antialias: true });
  const canvas = renderer.domElement;
  canvas.style.display = "block";
  container.append(canvas);

  const scene = new Scene();
  const camera = new PerspectiveCamera(FOV, 1, 0.1, 100);
  const distance = VIEW_HEIGHT / 2 / Math.tan((FOV * Math.PI) / 360);
  camera.position.set(0, CENTER_Y, distance);

  const studio = createStudio();
  scene.environment = studio;
  const key = new DirectionalLight("#ffffff", 1.8);
  key.position.set(3, 6, 6);
  scene.add(new HemisphereLight("#ffffff", "#c9dcd8", 0.9), key);

  const act = ACTS[name];
  const createCoin = createCoinFactory();
  const coins: Mesh[] = [];
  const backdrop = createBackdrop();
  scene.add(backdrop.group);
  const hop = createHop();

  let particles: Particles[] = [];
  const add = (added: Particles) => {
    particles.push(added);
    scene.add(added.mesh);
  };
  const cues = [
    { at: LANDED, play: () => add(createSparks(16, 0)) },
    { at: 1.4, play: () => add(createTwinkles(5)) },
    ...(act.bursts ?? []).map((burst) => ({
      at: burst.at,
      play: () => add(createConfetti(burst, halfWidth())),
    })),
  ].sort((a, b) => a.at - b.at);

  let clock = 0;
  let last = 0;
  const halfWidth = () => (VIEW_HEIGHT / 2) * camera.aspect;

  function placeCoins(dt: number) {
    const jump = hop.update(dt);
    act.pose(clock, halfWidth()).forEach((pose, i) => {
      if (!coins[i]) {
        coins[i] = createCoin();
        scene.add(coins[i]);
      }
      const coin = coins[i];
      coin.visible = pose.scale > 0;
      if (!coin.visible) return;
      const isHero = i === 0;
      const stretch = (pose.stretch ?? 1) * (isHero ? jump.stretch : 1);
      coin.position.set(pose.x, pose.y + (isHero ? jump.y : 0), pose.z);
      coin.rotation.y = pose.spin + (isHero ? jump.spin : 0);
      coin.scale.set(pose.scale / stretch, pose.scale * stretch, pose.scale / stretch);
    });
  }

  function frame(ms: number) {
    // jeda panjang (tab ditinggal) tidak boleh membuat gerakan melompat
    const dt = last ? Math.min(0.05, (ms - last) / 1000) : 0;
    last = ms;
    clock += dt;

    placeCoins(dt);
    backdrop.update(clock);
    while (cues.length > 0 && clock >= cues[0].at) cues.shift()!.play();
    particles = particles.filter((item) => {
      if (item.update(dt)) return true;
      scene.remove(item.mesh);
      disposeMesh(item.mesh);
      return false;
    });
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

  return {
    poke() {
      // koinnya masih dalam perjalanan masuk
      if (clock < LANDED) return;
      hop.start();
      add(createSparks(12, coins[0].position.y));
    },
    stop() {
      renderer.setAnimationLoop(null);
      resize.disconnect();
      scene.traverse((object) => {
        if (object instanceof Mesh) disposeMesh(object);
      });
      studio.dispose();
      renderer.dispose();
      // browser membatasi jumlah konteks WebGL yang hidup bersamaan
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
