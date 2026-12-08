import * as THREE from "three";

export type VehicleModel = { id: string; name: string; type: "Mobil" | "Motor"; color: number; style: "sedan" | "suv" | "electric" | "scooter" | "classic" | "sport" };
export type ShowroomControls = { focus: (id: string) => void; destroy: () => void };

const box = (parent: THREE.Group, size: [number, number, number], color: THREE.ColorRepresentation, pos: [number, number, number], material?: THREE.MeshStandardMaterial) => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), material ?? new THREE.MeshStandardMaterial({ color, roughness: 0.62, metalness: 0.12 }));
  mesh.position.set(...pos); mesh.castShadow = true; mesh.receiveShadow = true; parent.add(mesh); return mesh;
};

function makeCar(model: VehicleModel) {
  const car = new THREE.Group();
  const paint = new THREE.MeshStandardMaterial({ color: model.color, roughness: 0.3, metalness: 0.45 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x9ec6c7, roughness: 0.18, metalness: 0.15, transparent: true, opacity: 0.86 });
  const length = model.style === "suv" ? 4.5 : 4.1; const bodyHeight = model.style === "suv" ? 0.8 : 0.58;
  box(car, [2.05, bodyHeight, length], model.color, [0, 0.9, 0], paint);
  const cabinHeight = model.style === "suv" ? 1 : 0.8; const cabinZ = model.style === "sedan" ? -0.15 : -0.22;
  box(car, [1.65, cabinHeight, model.style === "electric" ? 2.15 : 2.25], 0x27413d, [0, 1.55, cabinZ]);
  box(car, [1.48, cabinHeight * 0.84, 2.05], 0x8db8b9, [0, 1.6, cabinZ + 0.02], glass);
  box(car, [1.6, 0.13, 0.12], 0xf5f0df, [0, 1.48, 1.1]);
  for (const z of [-length * 0.32, length * 0.32]) for (const x of [-1.06, 1.06]) {
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.43, 0.43, 0.24, 18), new THREE.MeshStandardMaterial({ color: 0x282c2b, roughness: 0.86 }));
    wheel.rotation.z = Math.PI / 2; wheel.position.set(x, 0.48, z); wheel.castShadow = true; car.add(wheel);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.255, 12), new THREE.MeshStandardMaterial({ color: 0xbab9ad, metalness: 0.72, roughness: 0.3 }));
    hub.rotation.z = Math.PI / 2; hub.position.set(x * 1.01, 0.48, z); car.add(hub);
  }
  const lamp = new THREE.MeshStandardMaterial({ color: 0xffefb6, emissive: 0xffd56d, emissiveIntensity: 0.45 });
  box(car, [0.43, 0.2, 0.08], 0xffe9a8, [-0.62, 0.98, 2.08], lamp); box(car, [0.43, 0.2, 0.08], 0xffe9a8, [0.62, 0.98, 2.08], lamp);
  box(car, [0.38, 0.16, 0.08], 0xa63f32, [-0.66, 0.93, -2.08]); box(car, [0.38, 0.16, 0.08], 0xa63f32, [0.66, 0.93, -2.08]);
  if (model.style === "electric") {
    box(car, [0.06, 0.25, 0.12], 0xe6c65d, [-1.04, 0.88, 0]); box(car, [0.06, 0.25, 0.12], 0xe6c65d, [1.04, 0.88, 0]);
  }
  return car;
}

function makeMotorcycle(model: VehicleModel) {
  const bike = new THREE.Group();
  const paint = new THREE.MeshStandardMaterial({ color: model.color, roughness: 0.35, metalness: 0.35 });
  const tire = new THREE.MeshStandardMaterial({ color: 0x272a28, roughness: 0.9 });
  for (const z of [-1.12, 1.12]) {
    const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.13, 10, 20), tire); wheel.rotation.y = Math.PI / 2; wheel.position.set(0, 0.55, z); wheel.castShadow = true; bike.add(wheel);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.28, 12), new THREE.MeshStandardMaterial({ color: 0xb7b5a9, metalness: 0.7 })); hub.rotation.z = Math.PI / 2; hub.position.set(0, 0.55, z); bike.add(hub);
  }
  const frame = box(bike, [0.18, 0.18, 1.6], 0x515c54, [0, 0.9, 0]); frame.rotation.x = 0.1;
  if (model.style === "scooter") {
    box(bike, [0.65, 0.92, 0.85], model.color, [0, 1.16, 0.35], paint);
    box(bike, [0.56, 0.52, 0.45], 0x303a35, [0, 1.72, 0.43]);
    box(bike, [0.55, 0.2, 0.9], 0x282c29, [0, 1.35, -0.48]);
  } else {
    box(bike, [0.68, 0.58, 0.88], model.color, [0, 1.25, 0.02], paint);
    box(bike, [0.62, 0.28, 0.88], 0x252b29, [0, 1.62, -0.7]);
    box(bike, [0.66, 0.46, 0.72], model.color, [0, 1.42, 0.46], paint);
    if (model.style === "sport") {
      const fairing = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.1, 5), paint); fairing.rotation.x = Math.PI / 2; fairing.position.set(0, 1.36, 1); bike.add(fairing);
    }
  }
  const fork = box(bike, [0.1, 0.95, 0.12], 0xadaeaa, [0, 1.02, 0.88]); fork.rotation.x = -0.2;
  box(bike, [1.25, 0.1, 0.12], 0x333835, [0, 1.8, 0.78]);
  const headlamp = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 9), new THREE.MeshStandardMaterial({ color: 0xffedb0, emissive: 0xffd56d, emissiveIntensity: 0.6 })); headlamp.position.set(0, 1.54, 1.02); bike.add(headlamp);
  return bike;
}

export function createShowroom3D(container: HTMLElement, models: VehicleModel[], onChoose: (id: string) => void): ShowroomControls {
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0xe1e7dc); scene.fog = new THREE.Fog(0xe1e7dc, 32, 90);
  const camera = new THREE.PerspectiveCamera(43, 1, 0.1, 140);
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6)); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.13;
  renderer.domElement.setAttribute("aria-label", "Showroom 3D mobil dan motor"); container.replaceChildren(renderer.domElement);
  scene.add(new THREE.HemisphereLight(0xf5f4e9, 0x5b665e, 2.2));
  const sun = new THREE.DirectionalLight(0xfff2d6, 3.1); sun.position.set(-8, 16, 10); sun.castShadow = true; sun.shadow.mapSize.set(1536, 1536); scene.add(sun);
  for (const x of [-7, 0, 7]) { const light = new THREE.PointLight(0xffe6b3, 28, 16); light.position.set(x, 5, -1); scene.add(light); }

  const floor = new THREE.Mesh(new THREE.BoxGeometry(25, 0.35, 19), new THREE.MeshStandardMaterial({ color: 0xd6d9ce, roughness: 0.64 })); floor.position.y = -0.2; floor.receiveShadow = true; scene.add(floor);
  const back = new THREE.Mesh(new THREE.BoxGeometry(25, 6.5, 0.35), new THREE.MeshStandardMaterial({ color: 0xf4f0e6, roughness: 0.88 })); back.position.set(0, 3.05, -9.3); back.receiveShadow = true; scene.add(back);
  for (const x of [-12.3, 12.3]) { const wall = new THREE.Mesh(new THREE.BoxGeometry(0.35, 6.5, 19), new THREE.MeshStandardMaterial({ color: 0xece8dc, roughness: 0.9 })); wall.position.set(x, 3.05, 0); scene.add(wall); }
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x92b9b9, transparent: true, opacity: 0.28, roughness: 0.16, metalness: 0.12 });
  const frontGlass = new THREE.Mesh(new THREE.BoxGeometry(24, 3.9, 0.12), glassMat); frontGlass.position.set(0, 2.05, 9.1); scene.add(frontGlass);
  for (const x of [-12, -8, -4, 0, 4, 8, 12]) { const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.12, 4.1, 0.22), new THREE.MeshStandardMaterial({ color: 0xf1eee3, metalness: 0.25 })); mullion.position.set(x, 2.05, 9.05); scene.add(mullion); }
  const logoPanel = new THREE.Mesh(new THREE.BoxGeometry(9, 1.25, 0.3), new THREE.MeshStandardMaterial({ color: 0x164c37, roughness: 0.72 })); logoPanel.position.set(0, 5.1, -9.03); scene.add(logoPanel);

  const stands = new Map<string, THREE.Mesh>(); const displays = new Map<string, THREE.Group>();
  const ordered = [...models].sort((a, b) => (a.type === b.type ? 0 : a.type === "Mobil" ? -1 : 1));
  ordered.forEach((model, index) => {
    const col = index % 3; const row = Math.floor(index / 3); const x = (col - 1) * 8; const z = row === 0 ? -3.4 : 4.1;
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(3.15, 3.35, 0.26, 40), new THREE.MeshStandardMaterial({ color: 0xf8f4e9, roughness: 0.58, metalness: 0.08 })); plinth.position.set(x, 0.02, z); plinth.receiveShadow = true; scene.add(plinth); stands.set(model.id, plinth);
    const accent = new THREE.Mesh(new THREE.TorusGeometry(3.12, 0.045, 6, 48), new THREE.MeshStandardMaterial({ color: 0xcba748, metalness: 0.55, roughness: 0.32 })); accent.rotation.x = Math.PI / 2; accent.position.set(x, 0.18, z); scene.add(accent);
    const vehicle = model.type === "Mobil" ? makeCar(model) : makeMotorcycle(model); vehicle.position.set(x, 0.1, z); scene.add(vehicle); displays.set(model.id, vehicle);
  });
  const activeRing = new THREE.Mesh(new THREE.TorusGeometry(3.35, 0.08, 8, 56), new THREE.MeshStandardMaterial({ color: 0xd6ad45, emissive: 0x624313, emissiveIntensity: 0.24 }));
  activeRing.rotation.x = Math.PI / 2; activeRing.position.y = 0.22; scene.add(activeRing);
  const setFocus = (id: string) => {
    const model = models.find((item) => item.id === id) ?? models[0]; if (!model) return;
    const index = ordered.findIndex((item) => item.id === model.id); const col = index % 3; const row = Math.floor(index / 3); const x = (col - 1) * 8; const z = row === 0 ? -3.4 : 4.1;
    activeRing.position.x = x; activeRing.position.z = z;
    const target = new THREE.Vector3(x, 0.9, z); camera.position.lerp(new THREE.Vector3(x + 7.6, 7.4, z + 11.5), 0.62); camera.lookAt(target); onChoose(model.id);
  };
  let frame = 0; let disposed = false;
  const resize = () => { const rect = container.getBoundingClientRect(); camera.aspect = Math.max(1, rect.width) / Math.max(1, rect.height); camera.updateProjectionMatrix(); renderer.setSize(Math.max(1, rect.width), Math.max(1, rect.height), false); };
  const observer = new ResizeObserver(resize); observer.observe(container); resize();
  camera.position.set(0, 13.5, 24); camera.lookAt(0, 0.8, 0);
  let last = performance.now();
  const animate = (now: number) => { if (disposed) return; frame = requestAnimationFrame(animate); const dt = Math.min(0.05, (now - last) / 1000); last = now; for (const vehicle of displays.values()) vehicle.rotation.y += dt * 0.09; renderer.render(scene, camera); };
  frame = requestAnimationFrame(animate);
  return { focus: setFocus, destroy() { disposed = true; cancelAnimationFrame(frame); observer.disconnect(); scene.traverse((object) => { if (!(object instanceof THREE.Mesh) && !(object instanceof THREE.Sprite)) return; object.geometry.dispose(); for (const material of (Array.isArray(object.material) ? object.material : [object.material])) { (material as THREE.MeshStandardMaterial).map?.dispose(); material.dispose(); } }); renderer.dispose(); renderer.domElement.remove(); } };
}
