import * as THREE from "three";
import type { Appearance } from "./appearance";
import { appearanceFromHash, HAIR_COLORS, OUTFIT_COLORS, SHOE_COLORS, SKIN_TONES } from "./appearance";
import type { LocalPosition, Plot, RemotePlayer } from "./types";
import type { WorldControls } from "./scene";

type ThreeWorldOptions = {
  container: HTMLElement;
  plots: Plot[];
  buildings: { plot_id: string; building_type_id: string; owner_id: string }[];
  buildingTypes: { id: string; slug: string; name: string }[];
  districtName: string;
  characterName: string;
  userId: string | null;
  claimedPlotId: string | null;
  enterHome: (plotId: string) => void;
  enterShowroom: () => void;
  gatherMaterial: (material: "kayu-pinus" | "batu-sungai") => void;
  appearance: Appearance;
  publishPosition: (position: LocalPosition) => void;
  publishEmote: (emote: string) => void;
  selectPlot: (plot: Plot) => void;
  missionEvent: (id: string, amount?: number) => void;
  onNavigationChange: (status: string) => void;
  setPlayerPos: (x01: number, y01: number) => void;
  onReady: () => void;
};

const TILE = 28;
const ROAD_STEP = TILE * 4;
const ROAD_WIDTH = 13;
const CITY_HALF = 360;
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

function labelSprite(text: string, color = "#fff7dc") {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 128;
  const context = canvas.getContext("2d");
  if (context) {
    context.font = "bold 38px Arial";
    const width = Math.min(490, context.measureText(text).width + 42);
    context.fillStyle = "rgba(24, 55, 42, .92)";
    context.beginPath();
    context.roundRect((512 - width) / 2, 18, width, 84, 22);
    context.fill();
    context.fillStyle = color;
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText(text.slice(0, 28), 256, 61, 450);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false }));
  sprite.scale.set(6.6, 1.65, 1);
  return sprite;
}

function addBox(parent: THREE.Group, width: number, height: number, depth: number, color: THREE.ColorRepresentation, x: number, y: number, z: number, materialOptions: THREE.MeshStandardMaterialParameters = {}) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), new THREE.MeshStandardMaterial({ color, roughness: 0.88, ...materialOptions }));
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function makeHouse(x: number, z: number, color: number, name?: string) {
  const group = new THREE.Group();
  group.position.set(x, 0, z);
  addBox(group, 8.2, 0.25, 7.4, 0xcfc4a8, 0, 0.12, 0);
  addBox(group, 7.8, 2.8, 7, color, 0, 1.6, 0);
  addBox(group, 1.05, 2.1, 0.16, 0x624b36, 0, 1.05, 3.58);
  addBox(group, 0.08, 0.08, 0.08, 0xd5ad55, 0.34, 1.1, 3.68);
  for (const side of [-1, 1]) {
    addBox(group, 1.15, 0.9, 0.12, 0x8db9b4, side * 2.15, 3.2, 3.58, { metalness: 0.08, roughness: 0.32 });
    addBox(group, 1.35, 0.12, 0.18, 0xf0e5cb, side * 2.15, 3.72, 3.6);
    addBox(group, 0.11, 1.05, 0.14, 0xefe4ca, side * 2.15, 3.2, 3.63);
  }
  addBox(group, 0.15, 0.2, 7.8, 0xeee1c6, -4.02, 4.44, 0);
  addBox(group, 0.15, 0.2, 7.8, 0xeee1c6, 4.02, 4.44, 0);
  const leftRoof = addBox(group, 4.8, 0.32, 8.5, 0x9f5943, -2.05, 4.7, 0);
  leftRoof.rotation.z = 0.48;
  const rightRoof = addBox(group, 4.8, 0.32, 8.5, 0x9f5943, 2.05, 4.7, 0);
  rightRoof.rotation.z = -0.48;
  addBox(group, 0.7, 2.4, 0.8, 0x8a8070, -2.8, 5, -2.25);
  if (name) {
    const plaque = labelSprite(name);
    plaque.position.set(0, 7.3, 0);
    plaque.scale.set(4.5, 1.12, 1);
    group.add(plaque);
  }
  return group;
}

function makePerson(appearance: Appearance, name: string) {
  const group = new THREE.Group();
  const skin = new THREE.MeshStandardMaterial({ color: SKIN_TONES[appearance.skin] ?? SKIN_TONES[1], roughness: 0.78 });
  const hair = new THREE.MeshStandardMaterial({ color: HAIR_COLORS[appearance.hairColor] ?? HAIR_COLORS[0], roughness: 0.9 });
  const outfit = new THREE.MeshStandardMaterial({ color: OUTFIT_COLORS[appearance.outfitColor] ?? OUTFIT_COLORS[0], roughness: 0.9 });
  const shoes = new THREE.MeshStandardMaterial({ color: SHOE_COLORS[appearance.shoes] ?? SHOE_COLORS[0], roughness: 0.92 });
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.19, 14, 12), skin);
  head.position.y = 1.56;
  head.castShadow = true;
  group.add(head);
  const hairMesh = new THREE.Mesh(new THREE.SphereGeometry(0.195, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.48), hair);
  hairMesh.position.y = 1.63;
  group.add(hairMesh);
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.105, 0.48, 3, 8), outfit);
  torso.position.y = 1.08;
  torso.castShadow = true;
  group.add(torso);
  const limbMaterial = new THREE.MeshStandardMaterial({ color: 0x46524a, roughness: 0.88 });
  const arms: THREE.Group[] = [];
  const legs: THREE.Group[] = [];
  for (const side of [-1, 1]) {
    const arm = new THREE.Group();
    arm.position.set(side * 0.17, 1.29, 0);
    const armStick = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.39, 3, 7), outfit);
    armStick.position.y = -0.23;
    armStick.castShadow = true;
    arm.add(armStick);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), skin);
    hand.position.y = -0.48;
    arm.add(hand);
    group.add(arm); arms.push(arm);

    const leg = new THREE.Group();
    leg.position.set(side * 0.09, 0.79, 0);
    const legStick = new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.43, 3, 7), limbMaterial);
    legStick.position.y = -0.27;
    legStick.castShadow = true;
    leg.add(legStick);
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.09, 0.25), shoes);
    shoe.position.set(0, -0.53, 0.045);
    shoe.castShadow = true;
    leg.add(shoe);
    group.add(leg); legs.push(leg);
  }
  const tag = labelSprite(name);
  tag.position.y = 2.35;
  tag.scale.set(4.6, 1.15, 1);
  group.add(tag);
  group.userData.walkParts = { arms, legs };
  return group;
}

function animatePerson(person: THREE.Group, walking: boolean, clock: number) {
  const parts = person.userData.walkParts as { arms: THREE.Group[]; legs: THREE.Group[] } | undefined;
  if (!parts) return;
  const swing = walking ? Math.sin(clock * 10) * 0.62 : 0;
  parts.arms[0].rotation.x = swing;
  parts.arms[1].rotation.x = -swing;
  parts.legs[0].rotation.x = -swing * 0.9;
  parts.legs[1].rotation.x = swing * 0.9;
  person.position.y = walking ? Math.max(0, Math.sin(clock * 20)) * 0.035 : 0;
}

export function createThreeWorld(options: ThreeWorldOptions): WorldControls & { destroy: () => void } {
  const { container } = options;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xc5d4c2);
  scene.fog = new THREE.Fog(0xc5d4c2, 220, 680);
  const camera = new THREE.PerspectiveCamera(46, 1, 0.1, 1100);
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.7));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.domElement.setAttribute("aria-label", `Dunia kota 3D ${options.districtName}`);
  container.replaceChildren(renderer.domElement);

  scene.add(new THREE.HemisphereLight(0xeaf2df, 0x6a745d, 2.1));
  const sun = new THREE.DirectionalLight(0xffefce, 3.2);
  sun.position.set(-90, 155, 70);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1536, 1536);
  sun.shadow.camera.left = -180; sun.shadow.camera.right = 180;
  sun.shadow.camera.top = 180; sun.shadow.camera.bottom = -180;
  sun.shadow.bias = -0.0003;
  scene.add(sun);

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(CITY_HALF * 2, CITY_HALF * 2), new THREE.MeshStandardMaterial({ color: 0x91a982, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.12;
  ground.receiveShadow = true;
  scene.add(ground);
  const roadMaterial = new THREE.MeshStandardMaterial({ color: 0x454945, roughness: 0.94 });
  const curbMaterial = new THREE.MeshStandardMaterial({ color: 0xb9b29b, roughness: 0.96 });
  const paintMaterial = new THREE.MeshStandardMaterial({ color: 0xe9ddb8, roughness: 0.74 });
  const roadGroup = new THREE.Group();
  scene.add(roadGroup);
  const verticalDashes: THREE.Vector3[] = [];
  const horizontalDashes: THREE.Vector3[] = [];
  for (let streetIndex = -Math.floor(CITY_HALF / ROAD_STEP); streetIndex <= Math.floor(CITY_HALF / ROAD_STEP); streetIndex++) {
    const center = streetIndex * ROAD_STEP;
    const span = CITY_HALF * 2;
    const verticalCurb = new THREE.Mesh(new THREE.BoxGeometry(ROAD_WIDTH + 3, 0.18, span), curbMaterial);
    verticalCurb.position.set(center, 0.01, 0); roadGroup.add(verticalCurb);
    const verticalRoad = new THREE.Mesh(new THREE.BoxGeometry(ROAD_WIDTH, 0.2, span), roadMaterial);
    verticalRoad.position.set(center, 0.12, 0); verticalRoad.receiveShadow = true; roadGroup.add(verticalRoad);
    const horizontalCurb = new THREE.Mesh(new THREE.BoxGeometry(span, 0.18, ROAD_WIDTH + 3), curbMaterial);
    horizontalCurb.position.set(0, 0.01, center); roadGroup.add(horizontalCurb);
    const horizontalRoad = new THREE.Mesh(new THREE.BoxGeometry(span, 0.2, ROAD_WIDTH), roadMaterial);
    horizontalRoad.position.set(0, 0.12, center); horizontalRoad.receiveShadow = true; roadGroup.add(horizontalRoad);
    for (let dash = -CITY_HALF + 7; dash <= CITY_HALF; dash += 16) {
      verticalDashes.push(new THREE.Vector3(center, 0.235, dash));
      horizontalDashes.push(new THREE.Vector3(dash, 0.235, center));
    }
  }
  const addLaneDashes = (points: THREE.Vector3[], geometry: THREE.BoxGeometry) => {
    const dashes = new THREE.InstancedMesh(geometry, paintMaterial, points.length);
    const transform = new THREE.Object3D();
    points.forEach((point, index) => { transform.position.copy(point); transform.updateMatrix(); dashes.setMatrixAt(index, transform.matrix); });
    dashes.instanceMatrix.needsUpdate = true;
    roadGroup.add(dashes);
  };
  addLaneDashes(verticalDashes, new THREE.BoxGeometry(0.16, 0.025, 6));
  addLaneDashes(horizontalDashes, new THREE.BoxGeometry(6, 0.025, 0.16));
  const distanceToStreet = (value: number) => Math.abs(value - Math.round(value / ROAD_STEP) * ROAD_STEP);
  for (let x = -CITY_HALF + 36; x < CITY_HALF; x += 72) {
    for (let z = -CITY_HALF + 36; z < CITY_HALF; z += 72) {
      // Pohon hanya di ruang hijau; singkirkan dari badan jalan dan bahu jalan.
      if (distanceToStreet(x) < ROAD_WIDTH / 2 + 7 || distanceToStreet(z) < ROAD_WIDTH / 2 + 7) continue;
      const treeGroup = new THREE.Group();
      treeGroup.position.set(x, 0, z);
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.42, 2.4, 6), new THREE.MeshStandardMaterial({ color: 0x73573b, roughness: 1 }));
      trunk.position.y = 1.2; trunk.castShadow = true; treeGroup.add(trunk);
      const crown = new THREE.Mesh(new THREE.ConeGeometry(2.7, 5.2, 7), new THREE.MeshStandardMaterial({ color: 0x416c4e, roughness: 1 }));
      crown.position.y = 4.2; crown.castShadow = true; treeGroup.add(crown);
      scene.add(treeGroup);
    }
  }

  const resourceNodes: { kind: "kayu-pinus" | "batu-sungai"; x: number; z: number; group: THREE.Group }[] = [];
  const addResourceNode = (kind: "kayu-pinus" | "batu-sungai", x: number, z: number) => {
    const group = new THREE.Group(); group.position.set(x, 0, z); scene.add(group);
    if (kind === "kayu-pinus") {
      for (let index = 0; index < 3; index++) {
        const log = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 2.5, 9), new THREE.MeshStandardMaterial({ color: index === 1 ? 0x9a7048 : 0x7f5d3d, roughness: 0.95 }));
        log.rotation.z = Math.PI / 2; log.rotation.y = index * 0.16; log.position.set((index - 1) * 0.3, 0.38 + index * 0.12, index * 0.45); log.castShadow = true; group.add(log);
      }
    } else {
      for (let index = 0; index < 4; index++) {
        const stone = new THREE.Mesh(new THREE.DodecahedronGeometry(0.55 + (index % 2) * 0.16, 0), new THREE.MeshStandardMaterial({ color: index % 2 ? 0x898b7d : 0xa4a38d, roughness: 1 }));
        stone.position.set((index % 2 ? 0.55 : -0.45), 0.38, index < 2 ? -0.35 : 0.42); stone.castShadow = true; group.add(stone);
      }
    }
    const marker = labelSprite(kind === "kayu-pinus" ? "KAYU · E KUMPULKAN" : "BATU · E KUMPULKAN");
    marker.position.set(0, 2.8, 0); marker.scale.set(6.7, 1.25, 1); group.add(marker);
    resourceNodes.push({ kind, x, z, group });
  };
  // Titik bahan berada di tepi ruang hijau, jauh dari badan jalan dan jalur utama.
  addResourceNode("kayu-pinus", 180, 36);
  addResourceNode("kayu-pinus", -180, -36);
  addResourceNode("kayu-pinus", 252, -36);
  addResourceNode("batu-sungai", 180, -36);
  addResourceNode("batu-sungai", -180, 36);
  addResourceNode("batu-sungai", -252, -36);

  const minX = Math.min(...options.plots.map((plot) => plot.grid_x));
  const minZ = Math.min(...options.plots.map((plot) => plot.grid_y));
  const maxX = Math.max(...options.plots.map((plot) => plot.grid_x));
  const maxZ = Math.max(...options.plots.map((plot) => plot.grid_y));
  const plotCols = maxX - minX + 1;
  const plotRows = maxZ - minZ + 1;
  const plotPoints = new Map<string, { plot: Plot; x: number; z: number; marker: THREE.Mesh }>();
  const buildingPlotIds = new Set(options.buildings.map((building) => building.plot_id));
  const plotMatFree = new THREE.MeshStandardMaterial({ color: 0xc8d2b2, transparent: true, opacity: 0.7, roughness: 1, side: THREE.DoubleSide });
  const plotMatOwned = new THREE.MeshStandardMaterial({ color: 0x8caa7d, transparent: true, opacity: 0.58, roughness: 1, side: THREE.DoubleSide });
  const plotMatSelected = new THREE.MeshStandardMaterial({ color: 0xe3bd57, transparent: true, opacity: 0.78, roughness: 1, side: THREE.DoubleSide });
  const lotGeometry = new THREE.PlaneGeometry(TILE - 1, TILE - 1);
  const buildingColors = [0xe5d5ae, 0xe2d9c9, 0xd9c8aa, 0xcbd5bc, 0xe2c8b4];
  const houseObstacles: { x: number; z: number; halfX: number; halfZ: number }[] = [];
  const houseGroup = new THREE.Group(); scene.add(houseGroup);
  for (const plot of options.plots) {
    const col = plot.grid_x - minX;
    const row = plot.grid_y - minZ;
    const x = (col - (plotCols - 1) / 2) * TILE;
    const z = (row - (plotRows - 1) / 2) * TILE;
    const marker = new THREE.Mesh(lotGeometry, plot.owner_id ? plotMatOwned : plotMatFree);
    marker.rotation.x = -Math.PI / 2;
    marker.position.set(x, 0.035, z);
    marker.userData.plotId = plot.id;
    scene.add(marker);
    plotPoints.set(plot.id, { plot, x, z, marker });
    if (buildingPlotIds.has(plot.id)) {
      const typeId = options.buildings.find((item) => item.plot_id === plot.id)?.building_type_id;
      const type = options.buildingTypes.find((item) => item.id === typeId);
      const house = makeHouse(x, z, buildingColors[(col + row) % buildingColors.length], type?.name);
      const scale = type?.slug === "balai" || type?.slug === "pasar" ? 1.65 : 1;
      house.scale.setScalar(scale);
      houseObstacles.push({ x, z, halfX: 4.35 * scale, halfZ: 4 * scale });
      houseGroup.add(house);
    }
  }

  // Perumahan latar memberi skala kota, sementara rumah terdaftar tetap mengikuti data petak warga.
  const backgroundHouses = new THREE.Group(); scene.add(backgroundHouses);
  const showroomX = -170;
  const showroomZ = 155;
  for (let x = -CITY_HALF + 45; x <= CITY_HALF - 45; x += 72) {
    for (let z = -CITY_HALF + 45; z <= CITY_HALF - 45; z += 72) {
      if (Math.abs(x - showroomX) < 34 && Math.abs(z - showroomZ) < 28) continue;
      if (distanceToStreet(x) < ROAD_WIDTH / 2 + 8 || distanceToStreet(z) < ROAD_WIDTH / 2 + 8) continue;
      if (Math.abs(x) < plotCols * TILE * 0.65 && Math.abs(z) < plotRows * TILE * 0.65) continue;
      const house = makeHouse(x, z, buildingColors[Math.abs(Math.floor(x + z)) % buildingColors.length]);
      const scale = 0.82 + (Math.abs(Math.floor(x * 3 + z)) % 4) * 0.08;
      house.scale.setScalar(scale);
      houseObstacles.push({ x, z, halfX: 4.35 * scale, halfZ: 4 * scale });
      backgroundHouses.add(house);
    }
  }

  const shopX = -CITY_HALF + 50;
  const shopZ = ROAD_STEP / 2 + 18;
  const toolShop = makeHouse(shopX, shopZ, 0xd6bd83, "TOKO PERKAKAS");
  toolShop.scale.set(1.2, 1.15, 1.2);
  scene.add(toolShop);
  houseObstacles.push({ x: shopX, z: shopZ, halfX: 5.4, halfZ: 5 });

  // Showroom mobil dan motor dengan fasad kaca yang terlihat dari jalan.
  const showroom = new THREE.Group(); showroom.position.set(showroomX, 0, showroomZ); scene.add(showroom);
  const showroomWall = new THREE.MeshStandardMaterial({ color: 0xe9e5d9, roughness: 0.8 });
  const showroomGlass = new THREE.MeshStandardMaterial({ color: 0x8eb3b5, roughness: 0.2, metalness: 0.12, transparent: true, opacity: 0.55 });
  const showroomGreen = new THREE.MeshStandardMaterial({ color: 0x174c36, roughness: 0.75 });
  const showroomFloor = new THREE.Mesh(new THREE.BoxGeometry(27, 0.45, 21), new THREE.MeshStandardMaterial({ color: 0xc6bba0, roughness: 0.8 }));
  showroomFloor.position.y = 0.2; showroomFloor.castShadow = true; showroomFloor.receiveShadow = true; showroom.add(showroomFloor);
  const showroomBack = new THREE.Mesh(new THREE.BoxGeometry(27, 6.2, 0.5), showroomWall); showroomBack.position.set(0, 3.4, -10.25); showroom.add(showroomBack);
  for (const side of [-1, 1]) { const wall = new THREE.Mesh(new THREE.BoxGeometry(0.5, 6.2, 20.5), showroomWall); wall.position.set(side * 13.25, 3.4, 0); showroom.add(wall); }
  const frontGlass = new THREE.Mesh(new THREE.BoxGeometry(26, 4.3, 0.22), showroomGlass); frontGlass.position.set(0, 2.7, 10.25); showroom.add(frontGlass);
  for (const x of [-13, -8.7, -4.35, 0, 4.35, 8.7, 13]) { const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.24, 5.6, 0.35), showroomWall); pillar.position.set(x, 2.8, 10.1); showroom.add(pillar); }
  const showroomRoof = new THREE.Mesh(new THREE.BoxGeometry(27.8, 0.65, 21.8), showroomGreen); showroomRoof.position.set(0, 6.7, 0); showroomRoof.castShadow = true; showroom.add(showroomRoof);
  const showroomSign = labelSprite("SHOWROOM MOBIL · MOTOR", "#fff4d8"); showroomSign.position.set(0, 7.8, 10.4); showroomSign.scale.set(12, 2.2, 1); showroom.add(showroomSign);
  for (const x of [-8, 0, 8]) { const light = new THREE.PointLight(0xffe4aa, 15, 22); light.position.set(x, 5.7, 0); showroom.add(light); }
  houseObstacles.push({ x: showroomX, z: showroomZ, halfX: 14.2, halfZ: 11.2 });

  const poleMaterial = new THREE.MeshStandardMaterial({ color: 0x71634b, roughness: 0.96 });
  const wireMaterial = new THREE.MeshStandardMaterial({ color: 0x343a36, roughness: 0.9, metalness: 0.22 });
  const insulatorMaterial = new THREE.MeshStandardMaterial({ color: 0xd6d1c1, roughness: 0.56 });
  const utilityGroup = new THREE.Group(); scene.add(utilityGroup);
  const addPole = (x: number, z: number, rotate: number, lampDirection: number) => {
    if (houseObstacles.some((obstacle) => Math.abs(x - obstacle.x) < obstacle.halfX + 0.4 && Math.abs(z - obstacle.z) < obstacle.halfZ + 0.4)) return;
    const pole = new THREE.Group();
    pole.position.set(x, 0, z);
    pole.rotation.y = rotate;
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 7.2, 8), poleMaterial);
    shaft.position.y = 3.6; shaft.castShadow = true; pole.add(shaft);
    const crossarm = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.18, 0.24), poleMaterial);
    crossarm.position.y = 6.45; crossarm.castShadow = true; pole.add(crossarm);
    for (const side of [-1, 1]) {
      const insulator = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.34, 8), insulatorMaterial);
      insulator.position.set(side * 0.76, 6.69, 0); pole.add(insulator);
    }
    const lampArm = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.12, 0.13), poleMaterial);
    lampArm.position.set(lampDirection * 1.05, 5.75, 0); pole.add(lampArm);
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.2, 0.42), new THREE.MeshStandardMaterial({ color: 0xf0d88c, emissive: 0xc49a37, emissiveIntensity: 0.45, roughness: 0.45 }));
    lamp.position.set(lampDirection * 1.76, 5.64, 0); pole.add(lamp);
    utilityGroup.add(pole);
  };
  const addCable = (fixed: number, horizontal: boolean, side: number) => {
    const points: THREE.Vector3[] = [];
    const start = -CITY_HALF;
    const end = CITY_HALF;
    const segments = 72;
    for (let i = 0; i <= segments; i++) {
      const ratio = i / segments;
      const along = start + (end - start) * ratio;
      const sag = Math.sin(ratio * Math.PI * 10) * -0.48;
      points.push(horizontal
        ? new THREE.Vector3(along, 6.7 + sag, fixed + side * 0.5)
        : new THREE.Vector3(fixed + side * 0.5, 6.7 + sag, along));
    }
    const curve = new THREE.CatmullRomCurve3(points);
    const cable = new THREE.Mesh(new THREE.TubeGeometry(curve, segments, 0.025, 4, false), wireMaterial);
    cable.castShadow = false;
    utilityGroup.add(cable);
  };
  for (let streetIndex = -Math.floor(CITY_HALF / ROAD_STEP); streetIndex <= Math.floor(CITY_HALF / ROAD_STEP); streetIndex++) {
    const center = streetIndex * ROAD_STEP;
    for (const side of [-1, 1]) {
      const shoulder = ROAD_WIDTH / 2 + 2;
      const verticalX = center + side * shoulder;
      const horizontalZ = center + side * shoulder;
      for (let along = -CITY_HALF + 66; along <= CITY_HALF - 66; along += ROAD_STEP) {
        if (distanceToStreet(along) < 23) continue;
        addPole(verticalX, along, 0, -side);
        addPole(along, horizontalZ, Math.PI / 2, side);
      }
      addCable(verticalX, false, -side);
      addCable(horizontalZ, true, -side);
    }
  }

  const trafficSignals: { axis: "vertical" | "horizontal"; red: THREE.MeshStandardMaterial; amber: THREE.MeshStandardMaterial; green: THREE.MeshStandardMaterial }[] = [];
  const signalPositions = [
    [-ROAD_WIDTH / 2 - 1.3, 0, 0], [ROAD_WIDTH / 2 + 1.3, 0, Math.PI],
    [0, -ROAD_WIDTH / 2 - 1.3, Math.PI / 2], [0, ROAD_WIDTH / 2 + 1.3, -Math.PI / 2],
  ] as const;
  for (const [index, [x, z, rotation]] of signalPositions.entries()) {
    const signal = new THREE.Group();
    signal.position.set(x, 0, z); signal.rotation.y = rotation;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, 4.4, 8), poleMaterial);
    post.position.y = 2.2; post.castShadow = true; signal.add(post);
    const housing = new THREE.Mesh(new THREE.BoxGeometry(0.58, 1.62, 0.48), new THREE.MeshStandardMaterial({ color: 0x303934, roughness: 0.7 }));
    housing.position.set(0, 4.55, 0.16); signal.add(housing);
    const lens = (color: number) => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.08, roughness: 0.3 });
    const red = lens(0xef5448); const amber = lens(0xf3c44e); const green = lens(0x50b879);
    [red, amber, green].forEach((material, index) => {
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 8), material);
      bulb.position.set(0, 5.05 - index * 0.5, 0.43); signal.add(bulb);
    });
    utilityGroup.add(signal);
    trafficSignals.push({ axis: index < 2 ? "vertical" : "horizontal", red, amber, green });
  }

  const traffic: { group: THREE.Group; offset: number; speed: number }[] = [];
  for (let index = 0; index < 8; index++) {
    const car = new THREE.Group();
    const colors = [0xc18b45, 0x597c79, 0xa85c48, 0xd5d0bd];
    addBox(car, 4.1, 1.05, 1.8, colors[index % colors.length], 0, 0.86, 0, { metalness: 0.12, roughness: 0.48 });
    addBox(car, 2.1, 0.72, 1.42, 0x9bc0bd, -0.2, 1.58, 0, { roughness: 0.28, metalness: 0.16 });
    for (const wheelX of [-1.25, 1.25]) for (const wheelZ of [-0.91, 0.91]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.22, 10), new THREE.MeshStandardMaterial({ color: 0x292d2b, roughness: 1 }));
      wheel.rotation.x = Math.PI / 2;
      wheel.position.set(wheelX, 0.42, wheelZ);
      wheel.castShadow = true;
      car.add(wheel);
    }
    const offset = -CITY_HALF + (index / 8) * CITY_HALF * 2;
    const lane = index % 2 === 0 ? -3 : 3;
    car.position.set(offset, 0.24, lane);
    car.rotation.y = index % 2 === 0 ? 0 : Math.PI;
    scene.add(car);
    traffic.push({ group: car, offset, speed: index % 2 === 0 ? 5.2 : -4.7 });
  }

  const player = makePerson(options.appearance, options.characterName);
  scene.add(player);
  const spawnPoint = plotPoints.get(options.plots.find((plot) => plot.owner_id)?.id ?? "") ?? [...plotPoints.values()][Math.floor(plotPoints.size / 2)];
  let playerX = spawnPoint?.x ?? 0;
  let playerZ = spawnPoint?.z ?? 0;
  playerX = clamp(playerX + 7, -CITY_HALF + 8, CITY_HALF - 8);
  playerZ = clamp(playerZ + 7, -CITY_HALF + 8, CITY_HALF - 8);
  player.position.set(playerX, 0, playerZ);
  options.setPlayerPos((playerX + CITY_HALF) / (CITY_HALF * 2), (playerZ + CITY_HALF) / (CITY_HALF * 2));
  const remoteGroup = new THREE.Group(); scene.add(remoteGroup);
  const remoteActors = new Map<string, { group: THREE.Group; targetX: number; targetZ: number; moving: boolean; clock: number }>();
  const addBubble = (target: THREE.Group, text: string) => {
    const bubble = labelSprite(text, "#ffffff");
    bubble.scale.set(5, 1.2, 1); bubble.position.set(0, 3, 0); target.add(bubble);
    window.setTimeout(() => {
      target.remove(bubble);
      bubble.material.map?.dispose();
      bubble.material.dispose();
    }, 2400);
  };
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let selectedPlotId: string | null = null;
  let touchX = 0; let touchY = 0; let running = false; let cameraDistance = 34;
  let frame = 0; let publishClock = 0; let lastPosition = ""; let lastTime = performance.now();
  let movement = { x: 0, z: 0 };
  let suspended = false;
  let walkClock = 0;
  const keys = new Set<string>();
  const collidesWithHouse = (x: number, z: number) => houseObstacles.some((obstacle) =>
    Math.abs(x - obstacle.x) < obstacle.halfX + 0.48 && Math.abs(z - obstacle.z) < obstacle.halfZ + 0.48,
  );
  const navGridStep = 5;
  const navGridSize = Math.floor((CITY_HALF * 2) / navGridStep) + 1;
  let route: THREE.Vector3[] = [];
  let routeIndex = 0;
  let routeLine: THREE.Line | null = null;
  let destinationId = "";
  let destinationLabel = "";
  const routeMaterial = new THREE.LineDashedMaterial({ color: 0xf0c65e, dashSize: 2.2, gapSize: 1.1, linewidth: 2 });
  const cancelRoute = (status = "Navigasi dibatalkan") => {
    route = []; routeIndex = 0; destinationId = ""; destinationLabel = "";
    if (routeLine) { scene.remove(routeLine); routeLine.geometry.dispose(); routeLine = null; }
    options.onNavigationChange(status);
  };
  const interact = () => {
    const nearbyResource = resourceNodes.map((node) => ({ node, distance: Math.hypot(node.x - playerX, node.z - playerZ) }))
      .filter((entry) => entry.distance < 8).sort((a, b) => a.distance - b.distance)[0];
    if (nearbyResource) {
      options.gatherMaterial(nearbyResource.node.kind);
      return;
    }
    if (Math.hypot(showroomX - playerX, showroomZ + 13 - playerZ) < 8 || Math.hypot(showroomX - playerX, showroomZ - playerZ) < 16) {
      options.enterShowroom();
      return;
    }
    const homes = [...plotPoints.values()].filter((point) => point.plot.owner_id === options.userId && options.userId && options.buildings.some((building) => building.plot_id === point.plot.id && building.owner_id === options.userId));
    const nearestHome = homes.map((point) => ({ point, distance: Math.hypot(point.x - playerX, point.z - playerZ) }))
      .filter((entry) => entry.distance < 16).sort((a, b) => a.distance - b.distance)[0];
    if (nearestHome) {
      options.enterHome(nearestHome.point.plot.id);
      return;
    }
    let nearest: { plot: Plot; distance: number } | null = null;
    for (const point of plotPoints.values()) {
      const distance = Math.hypot(point.x - playerX, point.z - playerZ);
      if (distance < 15 && (!nearest || distance < nearest.distance)) nearest = { plot: point.plot, distance };
    }
    if (nearest) select(nearest.plot);
    else options.missionEvent("explore");
  };
  const findRoute = (targetX: number, targetZ: number) => {
    const nodeAt = (x: number, z: number) => {
      const col = clamp(Math.round((x + CITY_HALF) / navGridStep), 0, navGridSize - 1);
      const row = clamp(Math.round((z + CITY_HALF) / navGridStep), 0, navGridSize - 1);
      return { col, row, index: row * navGridSize + col };
    };
    const start = nodeAt(playerX, playerZ);
    const goal = nodeAt(targetX, targetZ);
    const count = navGridSize * navGridSize;
    const previous = new Int32Array(count); previous.fill(-2);
    const queue = new Int32Array(count); let head = 0; let tail = 0;
    queue[tail++] = start.index; previous[start.index] = -1;
    const directions = [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]] as const;
    while (head < tail && previous[goal.index] === -2) {
      const current = queue[head++];
      const col = current % navGridSize; const row = Math.floor(current / navGridSize);
      for (const [dx, dz] of directions) {
        const nextCol = col + dx; const nextRow = row + dz;
        if (nextCol < 0 || nextRow < 0 || nextCol >= navGridSize || nextRow >= navGridSize) continue;
        const nextIndex = nextRow * navGridSize + nextCol;
        if (previous[nextIndex] !== -2) continue;
        const x = nextCol * navGridStep - CITY_HALF; const z = nextRow * navGridStep - CITY_HALF;
        if (collidesWithHouse(x, z)) continue;
        if (dx && dz && (collidesWithHouse(x - dx * navGridStep, z) || collidesWithHouse(x, z - dz * navGridStep))) continue;
        previous[nextIndex] = current; queue[tail++] = nextIndex;
      }
    }
    if (previous[goal.index] === -2) return null;
    const points: THREE.Vector3[] = [];
    let cursor = goal.index;
    while (cursor !== -1) {
      const col = cursor % navGridSize; const row = Math.floor(cursor / navGridSize);
      points.push(new THREE.Vector3(col * navGridStep - CITY_HALF, 0.34, row * navGridStep - CITY_HALF));
      cursor = previous[cursor];
    }
    points.reverse();
    return points;
  };
  const beginNavigation = (destination: { id: string; label: string }) => {
    let targetX = shopX; let targetZ = shopZ + 7;
    if (destination.id === "showroom") {
      targetX = showroomX; targetZ = showroomZ + 13;
    } else if (destination.id.startsWith("home:")) {
      const target = plotPoints.get(destination.id.slice(5));
      if (!target) { options.onNavigationChange("Rumah tidak ditemukan"); return; }
      targetX = target.x; targetZ = target.z + 6;
    }
    const nextRoute = findRoute(targetX, targetZ);
    if (!nextRoute?.length) { options.onNavigationChange("Rute belum tersedia"); return; }
    if (routeLine) { scene.remove(routeLine); routeLine.geometry.dispose(); }
    route = nextRoute; routeIndex = route.length > 1 ? 1 : 0; destinationId = destination.id; destinationLabel = destination.label;
    const geometry = new THREE.BufferGeometry().setFromPoints(route);
    routeLine = new THREE.Line(geometry, routeMaterial);
    routeLine.computeLineDistances();
    routeLine.renderOrder = 5;
    scene.add(routeLine);
    options.onNavigationChange(`Menuju ${destination.label}`);
  };
  const resize = () => {
    const rect = container.getBoundingClientRect();
    const width = Math.max(1, rect.width); const height = Math.max(1, rect.height);
    camera.aspect = width / height; camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
  };
  const keyDown = (event: KeyboardEvent) => {
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", " "].includes(event.key)) event.preventDefault();
    keys.add(event.key.toLowerCase());
    if (event.key.toLowerCase() === "e" && !suspended) interact();
  };
  const keyUp = (event: KeyboardEvent) => keys.delete(event.key.toLowerCase());
  const pointerDown = (event: PointerEvent) => {
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const hit = raycaster.intersectObjects([...plotPoints.values()].map((point) => point.marker), false)[0];
    const point = hit && plotPoints.get(String(hit.object.userData.plotId));
    if (point) select(point.plot);
  };
  const select = (plot: Plot) => {
    const target = plotPoints.get(plot.id);
    if (!target) return;
    if (selectedPlotId) {
      const previous = plotPoints.get(selectedPlotId);
      if (previous) previous.marker.material = previous.plot.owner_id ? plotMatOwned : plotMatFree;
    }
    selectedPlotId = plot.id;
    target.marker.material = plotMatSelected;
    options.selectPlot(plot);
  };
  const publish = (direction: LocalPosition["direction"], moving: boolean) => {
    const x01 = clamp((playerX + CITY_HALF) / (CITY_HALF * 2), 0, 1);
    const y01 = clamp((playerZ + CITY_HALF) / (CITY_HALF * 2), 0, 1);
    options.setPlayerPos(x01, y01);
    options.publishPosition({ x: x01, y: y01, direction, moving });
  };
  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(container);
  window.addEventListener("keydown", keyDown);
  window.addEventListener("keyup", keyUp);
  renderer.domElement.addEventListener("pointerdown", pointerDown);
  resize();

  const animate = (now: number) => {
    frame = requestAnimationFrame(animate);
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    if (suspended) {
      keys.clear(); touchX = 0; touchY = 0;
      renderer.render(scene, camera);
      return;
    }
    const xInput = Number(keys.has("d") || keys.has("arrowright")) - Number(keys.has("a") || keys.has("arrowleft")) + touchX;
    const zInput = Number(keys.has("s") || keys.has("arrowdown")) - Number(keys.has("w") || keys.has("arrowup")) + touchY;
    const magnitude = Math.hypot(xInput, zInput);
    const manualMovement = magnitude > 0.08;
    if (manualMovement && route.length) cancelRoute("Navigasi dihentikan · kontrol manual");
    if (!manualMovement && route.length) {
      const waypoint = route[routeIndex];
      if (!waypoint || Math.hypot(waypoint.x - playerX, waypoint.z - playerZ) < 2.2) {
        routeIndex++;
        if (routeIndex >= route.length) cancelRoute(`Tiba di ${destinationLabel || "tujuan"}`);
      }
      const next = route[routeIndex];
      if (next) {
        const dx = next.x - playerX; const dz = next.z - playerZ; const length = Math.hypot(dx, dz) || 1;
        movement = { x: dx / length, z: dz / length };
      } else movement = { x: 0, z: 0 };
    } else movement = manualMovement ? { x: xInput / magnitude, z: zInput / magnitude } : { x: 0, z: 0 };
    const isMoving = Math.hypot(movement.x, movement.z) > 0.01;
    const speed = running || keys.has("shift") ? 8.2 : 4.8;
    if (isMoving) {
      const nextX = clamp(playerX + movement.x * speed * dt, -CITY_HALF + 8, CITY_HALF - 8);
      const nextZ = clamp(playerZ + movement.z * speed * dt, -CITY_HALF + 8, CITY_HALF - 8);
      // Gerak per sumbu membuat pemain tetap bisa meluncur di sepanjang dinding rumah.
      if (!collidesWithHouse(nextX, playerZ)) playerX = nextX;
      if (!collidesWithHouse(playerX, nextZ)) playerZ = nextZ;
      walkClock += dt;
      player.rotation.y = Math.atan2(movement.x, movement.z);
      player.position.set(playerX, 0, playerZ);
      animatePerson(player, true, walkClock);
      publishClock += dt;
      if (publishClock > 0.12) {
        publishClock = 0;
        const direction: LocalPosition["direction"] = Math.abs(movement.x) > Math.abs(movement.z)
          ? (movement.x > 0 ? "right" : "left") : (movement.z > 0 ? "down" : "up");
        const signature = `${playerX.toFixed(1)}|${playerZ.toFixed(1)}|${direction}`;
        if (signature !== lastPosition) { lastPosition = signature; publish(direction, true); }
      }
    } else {
      animatePerson(player, false, walkClock);
      if (lastPosition) { publish("down", false); lastPosition = ""; }
    }
    const behind = new THREE.Vector3(-movement.x * 3, 0, 1 + movement.z * 0.2).normalize();
    const cameraTarget = new THREE.Vector3(playerX + behind.x * cameraDistance * 0.68, cameraDistance * 0.72, playerZ + behind.z * cameraDistance);
    camera.position.lerp(cameraTarget, 1 - Math.exp(-dt * 3.5));
    camera.lookAt(playerX, 0.85, playerZ);
    for (const actor of remoteActors.values()) {
      actor.group.position.lerp(new THREE.Vector3(actor.targetX, 0, actor.targetZ), 0.1);
      actor.clock += dt;
      animatePerson(actor.group, actor.moving, actor.clock);
    }
    for (const car of traffic) {
      car.offset += car.speed * dt;
      if (car.offset > CITY_HALF) car.offset = -CITY_HALF;
      if (car.offset < -CITY_HALF) car.offset = CITY_HALF;
      car.group.position.x = car.offset;
    }
    const phase = (now / 1000) % 24;
    for (const signal of trafficSignals) {
      const green = signal.axis === "vertical" ? phase < 10 : phase >= 12 && phase < 22;
      const amber = signal.axis === "vertical" ? phase >= 10 && phase < 12 : phase >= 22;
      signal.red.emissiveIntensity = green || amber ? 0.06 : 1.4;
      signal.amber.emissiveIntensity = amber ? 1.25 : 0.06;
      signal.green.emissiveIntensity = green ? 1.3 : 0.06;
    }
    renderer.render(scene, camera);
  };
  frame = requestAnimationFrame(animate);
  options.onReady();

  return {
    zoom(amount) { cameraDistance = clamp(cameraDistance * (1 - amount), 18, 90); },
    navigateTo: beginNavigation,
    interact,
    setSuspended(value) { suspended = value; },
    setTouch(x, y) { touchX = x; touchY = y; },
    setTouchRun(active) { running = active; },
    setRemotePlayers(players: RemotePlayer[]) {
      const live = new Set(players.map((remote) => remote.key));
      for (const [key, actor] of remoteActors) {
        if (!live.has(key)) { remoteGroup.remove(actor.group); remoteActors.delete(key); }
      }
      for (const remote of players) {
        let actor = remoteActors.get(remote.key);
        if (!actor) {
          const group = makePerson(appearanceFromHash(remote.appearance), remote.name);
          remoteGroup.add(group);
          actor = { group, targetX: 0, targetZ: 0, moving: false, clock: 0 };
          remoteActors.set(remote.key, actor);
        }
        actor.targetX = clamp(remote.x, 0, 1) * CITY_HALF * 2 - CITY_HALF;
        actor.targetZ = clamp(remote.y, 0, 1) * CITY_HALF * 2 - CITY_HALF;
        actor.moving = remote.moving;
        const dx = remote.direction.includes("right") ? 1 : remote.direction.includes("left") ? -1 : 0;
        const dz = remote.direction.includes("down") ? 1 : remote.direction.includes("up") ? -1 : 0;
        if (dx || dz) actor.group.rotation.y = Math.atan2(dx, dz);
      }
    },
    applyRemoteEmote(key, emote) { const actor = remoteActors.get(key); if (actor) addBubble(actor.group, emote); },
    applyRemoteChat(key, text) { const actor = remoteActors.get(key); if (actor) addBubble(actor.group, text.slice(0, 60)); },
    refreshAppearance(_hash, next) {
      scene.remove(player);
      player.clear();
      player.add(...makePerson(next, options.characterName).children);
      player.position.set(playerX, 0, playerZ);
      scene.add(player);
    },
    showChatBubble(text) {
      addBubble(player, text);
    },
    destroy() {
      cancelAnimationFrame(frame);
      resizeObserver.disconnect();
      window.removeEventListener("keydown", keyDown);
      window.removeEventListener("keyup", keyUp);
      renderer.domElement.removeEventListener("pointerdown", pointerDown);
      scene.traverse((object) => {
        if (object instanceof THREE.Mesh) { object.geometry.dispose(); const mats = Array.isArray(object.material) ? object.material : [object.material]; mats.forEach((mat) => { mat.map?.dispose(); mat.dispose(); }); }
        if (object instanceof THREE.Sprite) { object.material.map?.dispose(); object.material.dispose(); }
      });
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
