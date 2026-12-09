import * as THREE from "three";
import type { PlacedHomeDecoration } from "@/game/types";

export type HomeRoomControls = {
  setTouch: (x: number, z: number) => void;
  interact: () => void;
  destroy: () => void;
};

type Blocker = { x: number; z: number; halfX: number; halfZ: number };

function box(parent: THREE.Group, size: [number, number, number], color: THREE.ColorRepresentation | THREE.MeshStandardMaterial, position: [number, number, number], material?: THREE.MeshStandardMaterial) {
  const surface = color instanceof THREE.MeshStandardMaterial ? color : material ?? new THREE.MeshStandardMaterial({ color, roughness: 0.88 });
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), surface);
  mesh.position.set(...position);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function furnitureLabel(text: string, position: [number, number, number], scene: THREE.Scene) {
  const canvas = document.createElement("canvas");
  canvas.width = 512; canvas.height = 128;
  const context = canvas.getContext("2d");
  if (context) {
    context.fillStyle = "rgba(24,55,42,.86)";
    context.beginPath(); context.roundRect(24, 22, 464, 84, 22); context.fill();
    context.fillStyle = "#fff4db"; context.font = "bold 38px Arial"; context.textAlign = "center"; context.textBaseline = "middle";
    context.fillText(text.slice(0, 24), 256, 64);
  }
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false }));
  sprite.scale.set(3.6, 0.9, 1); sprite.position.set(...position); scene.add(sprite);
  return sprite;
}

function person() {
  const group = new THREE.Group();
  const skin = new THREE.MeshStandardMaterial({ color: 0xd2a17b, roughness: 0.8 });
  const shirt = new THREE.MeshStandardMaterial({ color: 0x327356, roughness: 0.9 });
  const pants = new THREE.MeshStandardMaterial({ color: 0x35483f, roughness: 0.9 });
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.23, 18, 14), skin); head.position.y = 1.52; head.castShadow = true; group.add(head);
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.235, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.48), new THREE.MeshStandardMaterial({ color: 0x302821 })); hair.position.y = 1.62; group.add(hair);
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.52, 4, 10), shirt); torso.position.y = 1.05; torso.castShadow = true; group.add(torso);
  const arms: THREE.Group[] = []; const legs: THREE.Group[] = [];
  for (const side of [-1, 1]) {
    const arm = new THREE.Group(); arm.position.set(side * 0.22, 1.28, 0);
    const armMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.065, 0.38, 3, 8), shirt); armMesh.position.y = -0.23; arm.add(armMesh);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), skin); hand.position.y = -0.46; arm.add(hand); group.add(arm); arms.push(arm);
    const leg = new THREE.Group(); leg.position.set(side * 0.12, 0.72, 0);
    const legMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.36, 3, 8), pants); legMesh.position.y = -0.23; leg.add(legMesh);
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.1, 0.28), new THREE.MeshStandardMaterial({ color: 0x44372e })); shoe.position.set(0, -0.46, 0.06); leg.add(shoe); group.add(leg); legs.push(leg);
  }
  group.userData.parts = { arms, legs };
  return group;
}

export function createHomeInterior3D(container: HTMLElement, onFurniture: (message: string) => void, onExit: () => void, decorations: PlacedHomeDecoration[]): HomeRoomControls {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xe5ddca);
  scene.fog = new THREE.Fog(0xe5ddca, 25, 62);
  const camera = new THREE.PerspectiveCamera(47, 1, 0.1, 100);
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.12;
  renderer.domElement.setAttribute("aria-label", "Interior 3D rumah pribadi");
  container.replaceChildren(renderer.domElement);

  scene.add(new THREE.HemisphereLight(0xfbf3df, 0x776d58, 2));
  const sun = new THREE.DirectionalLight(0xffe2b1, 2.4); sun.position.set(-7, 13, 5); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); scene.add(sun);
  const fill = new THREE.PointLight(0xffe7bc, 26, 28); fill.position.set(0, 5, 0); scene.add(fill);

  const room = new THREE.Group(); scene.add(room);
  const floor = new THREE.Mesh(new THREE.BoxGeometry(18, 0.28, 14), new THREE.MeshStandardMaterial({ color: 0xb99166, roughness: 0.94 }));
  floor.position.y = -0.16; floor.receiveShadow = true; room.add(floor);
  const floorPanel = new THREE.Mesh(new THREE.PlaneGeometry(17.75, 13.75), new THREE.MeshStandardMaterial({ color: 0xd8c5a2, roughness: 0.96 }));
  floorPanel.rotation.x = -Math.PI / 2; floorPanel.position.y = 0.002; floorPanel.receiveShadow = true; room.add(floorPanel);
  const plankMat = new THREE.MeshStandardMaterial({ color: 0xb9a27f, roughness: 1 });
  for (let z = -6.2; z <= 6.2; z += 1.25) {
    const seam = new THREE.Mesh(new THREE.BoxGeometry(17.5, 0.018, 0.025), plankMat); seam.position.set(0, 0.012, z); room.add(seam);
  }

  const wallMat = new THREE.MeshStandardMaterial({ color: 0xe5d7bd, roughness: 0.92 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x8a6c4e, roughness: 0.82 });
  box(room, [18, 3.6, 0.22], wallMat, [0, 1.8, -7]);
  box(room, [0.22, 3.6, 14], wallMat, [-9, 1.8, 0]);
  box(room, [0.22, 3.6, 14], wallMat, [9, 1.8, 0]);
  // Dinding depan terbuka di tengah agar kamera dan karakter tidak terhalang.
  box(room, [6.3, 3.6, 0.22], wallMat, [-5.85, 1.8, 7]);
  box(room, [6.3, 3.6, 0.22], wallMat, [5.85, 1.8, 7]);
  for (const x of [-8.8, 8.8]) box(room, [0.32, 3.8, 14.1], trimMat, [x, 1.86, 0]);
  box(room, [18, 0.22, 0.3], trimMat, [0, 3.52, -7]);
  // Jendela dan kusen pada dinding belakang.
  const glass = new THREE.MeshStandardMaterial({ color: 0x8fc1c1, roughness: 0.28, metalness: 0.08, emissive: 0x355d5a, emissiveIntensity: 0.15 });
  for (const x of [-5.9, 5.9]) {
    box(room, [2.5, 1.2, 0.12], glass, [x, 2.45, -6.82]);
    for (const dx of [-1.3, 1.3]) box(room, [0.12, 1.45, 0.2], trimMat, [x + dx, 2.45, -6.72]);
    box(room, [2.72, 0.12, 0.2], trimMat, [x, 3.18, -6.72]);
    box(room, [2.72, 0.12, 0.2], trimMat, [x, 1.72, -6.72]);
    box(room, [0.08, 1.2, 0.2], trimMat, [x, 2.45, -6.68]);
  }

  const blockers: Blocker[] = [];
  const interactables: { x: number; z: number; name: string; message: string }[] = [];
  const addFurniture = (name: string, x: number, z: number, halfX: number, halfZ: number, message: string) => {
    blockers.push({ x, z, halfX, halfZ }); interactables.push({ x, z, name, message });
  };
  const rug = new THREE.Mesh(new THREE.BoxGeometry(6.5, 0.06, 4.1), new THREE.MeshStandardMaterial({ color: 0xa68b65, roughness: 1 })); rug.position.set(-2.2, 0.04, -1.5); room.add(rug);

  // Sofa ruang keluarga.
  const sofa = new THREE.Group(); sofa.position.set(-5.5, 0, -3.1); room.add(sofa);
  const sofaMat = new THREE.MeshStandardMaterial({ color: 0x577b64, roughness: 0.9 });
  box(sofa, [3.3, 0.55, 1.45], 0x42634f, [0, 0.58, 0], sofaMat);
  box(sofa, [3.1, 0.75, 0.42], 0x64846d, [0, 1.12, -0.52], sofaMat);
  for (const x of [-1.55, 1.55]) { box(sofa, [0.35, 0.75, 1.45], 0x45684f, [x, 0.88, 0], sofaMat); box(sofa, [0.18, 0.34, 0.18], 0x785438, [x * 0.82, 0.24, 0.47]); }
  addFurniture("Sofa", -5.5, -3.1, 1.8, 0.95, "Kamu duduk sebentar di sofa ruang keluarga.");

  // Meja kayu dan pot kecil.
  const table = new THREE.Group(); table.position.set(-1.4, 0, -1.7); room.add(table);
  box(table, [2.15, 0.18, 1.35], 0xb8804d, [0, 0.82, 0]);
  for (const x of [-0.86, 0.86]) for (const z of [-0.48, 0.48]) box(table, [0.13, 0.78, 0.13], 0x765137, [x, 0.39, z]);
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.14, 0.25, 12), new THREE.MeshStandardMaterial({ color: 0xc47b53 })); pot.position.set(0, 1.05, 0); table.add(pot);
  const plant = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 9), new THREE.MeshStandardMaterial({ color: 0x628151 })); plant.scale.set(0.8, 1.4, 0.8); plant.position.set(0, 1.35, 0); table.add(plant);
  addFurniture("Meja keluarga", -1.4, -1.7, 1.25, 0.9, "Meja keluarga siap untuk berkumpul dan berbincang.");

  // Lemari dapur, wastafel, kompor, dan kabinet gantung.
  const kitchen = new THREE.Group(); kitchen.position.set(6.25, 0, -4.55); room.add(kitchen);
  box(kitchen, [4.2, 1.1, 1.25], 0xf0e7d5, [0, 0.7, 0]); box(kitchen, [4.35, 0.18, 1.35], 0x637f68, [0, 1.34, 0]);
  for (const x of [-1.2, 0, 1.2]) box(kitchen, [0.07, 1.02, 1.28], 0xbba98d, [x, 0.72, 0.01]);
  box(kitchen, [1.3, 0.12, 0.8], 0xc6d6d0, [-0.95, 1.46, 0]);
  box(kitchen, [0.8, 0.08, 0.7], 0x4a504b, [1.18, 1.47, 0]);
  for (const x of [0.95, 1.38]) { const burner = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.05, 16), new THREE.MeshStandardMaterial({ color: 0x272b29 })); burner.position.set(x, 1.57, 0); kitchen.add(burner); }
  box(kitchen, [3.8, 0.95, 0.35], 0xe7decb, [0, 2.05, -0.56]);
  box(kitchen, [3.95, 0.12, 0.42], 0x809b7c, [0, 2.58, -0.56]);
  addFurniture("Dapur", 6.25, -4.55, 2.35, 1.05, "Dapur rumahmu tertata rapi dan siap digunakan.");

  // Tempat tidur dan nakas.
  const bed = new THREE.Group(); bed.position.set(5.45, 0, 3.35); room.add(bed);
  box(bed, [3.7, 0.44, 4.2], 0x79583e, [0, 0.32, 0]);
  box(bed, [3.55, 0.38, 3.92], 0xe8dfce, [0, 0.72, 0]);
  box(bed, [3.55, 0.36, 0.72], 0x66836d, [0, 0.94, -1.56]);
  box(bed, [1.22, 0.24, 0.9], 0xf5eddb, [-0.92, 1.04, -1.08]);
  box(bed, [1.22, 0.24, 0.9], 0xf5eddb, [0.92, 1.04, -1.08]);
  box(bed, [0.22, 0.78, 4.25], 0x8d6847, [0, 0.68, -2.12]);
  addFurniture("Tempat tidur", 5.45, 3.35, 2.1, 2.4, "Kamar tidurmu terasa tenang dan nyaman.");

  // Rak buku dan televisi.
  const shelf = new THREE.Group(); shelf.position.set(-6.8, 0, 3.7); room.add(shelf);
  box(shelf, [2.3, 2.7, 0.65], 0x815a3c, [0, 1.35, 0]);
  for (const y of [0.55, 1.25, 1.95, 2.62]) box(shelf, [2.15, 0.09, 0.72], 0xcaa574, [0, y, 0.02]);
  const bookColors = [0x597c60, 0xd59b56, 0x7d6960, 0x8ca3a0, 0xb56f55];
  for (let row = 0; row < 3; row++) for (let column = 0; column < 5; column++) {
    const book = box(shelf, [0.25, 0.42 + ((column + row) % 2) * 0.12, 0.42], bookColors[(column + row) % bookColors.length], [-0.82 + column * 0.4, 0.82 + row * 0.7, 0.04]);
    book.rotation.z = (column % 2 ? 0.06 : -0.04);
  }
  addFurniture("Lemari buku", -6.8, 3.7, 1.4, 0.78, "Beberapa buku tersusun rapi di lemari kecilmu.");

  // Tanaman sudut dan lampu berdiri menambah detail ruang.
  const plantPot = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.28, 0.55, 12), new THREE.MeshStandardMaterial({ color: 0xb57650 })); plantPot.position.set(7.35, 0.3, 1.3); room.add(plantPot);
  const plantLeaves = new THREE.Mesh(new THREE.SphereGeometry(0.72, 12, 10), new THREE.MeshStandardMaterial({ color: 0x587b4f })); plantLeaves.scale.set(0.75, 1.3, 0.75); plantLeaves.position.set(7.35, 1.2, 1.3); room.add(plantLeaves);
  const lamp = new THREE.Group(); lamp.position.set(-7.2, 0, -1.0); room.add(lamp);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.07, 2.2, 10), trimMat); pole.position.y = 1.1; lamp.add(pole);
  const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.58, 0.55, 16), new THREE.MeshStandardMaterial({ color: 0xe7c77d, emissive: 0x7e571c, emissiveIntensity: 0.2 })); shade.position.y = 2.25; lamp.add(shade);
  const lampLight = new THREE.PointLight(0xffd78d, 7, 7); lampLight.position.set(-7.2, 2.2, -1); scene.add(lampLight);

  const decorationPositions: [number,number][] = [[-3.5,-0.25],[-3.4,2.1],[1.1,2.8],[2.0,-1.4],[2.55,0.65],[-1.4,4.8]];
  for (const decoration of decorations) {
    const [x,z]=decorationPositions[decoration.slot-1]??decorationPositions[0];
    const placedLamp=new THREE.Group();placedLamp.position.set(x,0,z);room.add(placedLamp);
    const metal=new THREE.MeshStandardMaterial({color:0x315646,roughness:0.62,metalness:0.18});
    const bronze=new THREE.MeshStandardMaterial({color:0xb28a3d,roughness:0.55,metalness:0.3});
    const shadeMaterial=new THREE.MeshStandardMaterial({color:0xf4d889,emissive:0x9a6b1f,emissiveIntensity:0.48,roughness:0.45});
    const base=new THREE.Mesh(new THREE.CylinderGeometry(0.24,0.31,0.12,16),bronze);base.position.y=0.08;base.castShadow=true;placedLamp.add(base);
    const stem=new THREE.Mesh(new THREE.CylinderGeometry(0.075,0.11,1.62,12),metal);stem.position.y=0.92;stem.castShadow=true;placedLamp.add(stem);
    const collar=new THREE.Mesh(new THREE.CylinderGeometry(0.29,0.22,0.16,16),bronze);collar.position.y=1.78;placedLamp.add(collar);
    const shadeMesh=new THREE.Mesh(new THREE.CylinderGeometry(0.35,0.56,0.48,18),shadeMaterial);shadeMesh.position.y=2.08;shadeMesh.castShadow=true;placedLamp.add(shadeMesh);
    const glow=new THREE.PointLight(0xffd78d,3.2,5.4);glow.position.set(x,2.08,z);scene.add(glow);
    addFurniture(decoration.name,x,z,0.42,0.42,`${decoration.name} menyala hangat di rumahmu.`);
  }

  const avatar = person(); avatar.position.set(0, 0, 4.2); scene.add(avatar);
  furnitureLabel("Ruang keluarga", [-4.5, 3.15, -6.65], scene);
  furnitureLabel("Dapur", [6, 3.15, -6.65], scene);
  furnitureLabel("Kamar tidur", [5.7, 2.45, 6.15], scene);

  const touch = { x: 0, z: 0 };
  const keys = new Set<string>();
  let playerX = 0; let playerZ = 4.2; let walkClock = 0; let frame = 0; let last = performance.now();
  let disposed = false;
  const isBlocked = (x: number, z: number) => blockers.some((item) => Math.abs(x - item.x) < item.halfX + 0.32 && Math.abs(z - item.z) < item.halfZ + 0.32);
  const interact = () => {
    const nearby = interactables.map((item) => ({ item, distance: Math.hypot(item.x - playerX, item.z - playerZ) })).filter((entry) => entry.distance < 2.5).sort((a, b) => a.distance - b.distance)[0];
    onFurniture(nearby ? nearby.item.message : "Dekati sofa, meja, dapur, tempat tidur, atau lemari buku.");
  };
  const keyDown = (event: KeyboardEvent) => {
    const key = event.key.toLowerCase();
    if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(key)) event.preventDefault();
    if (key === "e") { interact(); return; }
    if (key === "escape") { onExit(); return; }
    keys.add(key);
  };
  const keyUp = (event: KeyboardEvent) => keys.delete(event.key.toLowerCase());
  const resize = () => {
    const rect = container.getBoundingClientRect();
    camera.aspect = Math.max(1, rect.width) / Math.max(1, rect.height);
    camera.updateProjectionMatrix(); renderer.setSize(Math.max(1, rect.width), Math.max(1, rect.height), false);
  };
  const observer = new ResizeObserver(resize); observer.observe(container); resize();
  window.addEventListener("keydown", keyDown); window.addEventListener("keyup", keyUp);

  const animate = (now: number) => {
    if (disposed) return;
    frame = requestAnimationFrame(animate);
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    const dx = Number(keys.has("d") || keys.has("arrowright")) - Number(keys.has("a") || keys.has("arrowleft")) + touch.x;
    const dz = Number(keys.has("s") || keys.has("arrowdown")) - Number(keys.has("w") || keys.has("arrowup")) + touch.z;
    const length = Math.hypot(dx, dz);
    if (length > 0.08) {
      const nx = THREE.MathUtils.clamp(playerX + dx / length * 3.6 * dt, -8.1, 8.1);
      const nz = THREE.MathUtils.clamp(playerZ + dz / length * 3.6 * dt, -6.1, 6.3);
      if (!isBlocked(nx, playerZ)) playerX = nx;
      if (!isBlocked(playerX, nz)) playerZ = nz;
      walkClock += dt;
      avatar.rotation.y = Math.atan2(dx, dz);
      const parts = avatar.userData.parts as { arms: THREE.Group[]; legs: THREE.Group[] };
      const swing = Math.sin(walkClock * 10) * 0.48;
      parts.arms[0].rotation.x = swing; parts.arms[1].rotation.x = -swing;
      parts.legs[0].rotation.x = -swing; parts.legs[1].rotation.x = swing;
      avatar.position.y = Math.max(0, Math.sin(walkClock * 20)) * 0.035;
    } else {
      const parts = avatar.userData.parts as { arms: THREE.Group[]; legs: THREE.Group[] };
      parts.arms.forEach((arm) => { arm.rotation.x *= 0.7; }); parts.legs.forEach((leg) => { leg.rotation.x *= 0.7; });
    }
    avatar.position.x = playerX; avatar.position.z = playerZ;
    const target = new THREE.Vector3(playerX, 0.7, playerZ);
    const cameraOffset = camera.aspect < 0.9 ? new THREE.Vector3(0, 16.5, 18) : new THREE.Vector3(0, 12.5, 15);
    camera.position.lerp(target.clone().add(cameraOffset), 1 - Math.exp(-dt * 3.8)); camera.lookAt(target);
    renderer.render(scene, camera);
  };
  frame = requestAnimationFrame(animate);

  return {
    setTouch(x, z) { touch.x = x; touch.z = z; },
    interact,
    destroy() {
      disposed = true; cancelAnimationFrame(frame); observer.disconnect();
      window.removeEventListener("keydown", keyDown); window.removeEventListener("keyup", keyUp);
      scene.traverse((object) => {
        if (!(object instanceof THREE.Mesh) && !(object instanceof THREE.Sprite)) return;
        object.geometry.dispose();
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        for (const material of materials) {
          const texture = (material as THREE.MeshStandardMaterial).map;
          texture?.dispose(); material.dispose();
        }
      });
      renderer.dispose(); renderer.domElement.remove();
    },
  };
}
