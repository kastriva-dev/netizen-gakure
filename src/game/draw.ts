// Menggambar lingkungan Lembah Awal di atas layout yang sudah dihitung:
// tanah, jalan, sungai + jembatan, pegunungan, pohon, bangunan publik
// (balai, klinik, pos, toko, bengkel, pasar), lampu jalan, bangku, kebun,
// dan rumah warga dari data Supabase.

import type * as PhaserNS from "phaser";
import { TILE_H, TILE_W, WorldLayout } from "./layout";
import { BuildingType, Plot } from "./types";

export interface WorldRefs {
  lampGlows: PhaserNS.GameObjects.Image[];
  farmSoil: Map<string, PhaserNS.GameObjects.Graphics>;
}

function isoDiamond(g: PhaserNS.GameObjects.Graphics) {
  g.beginPath();
  g.moveTo(0, -TILE_H / 2);
  g.lineTo(TILE_W / 2, 0);
  g.lineTo(0, TILE_H / 2);
  g.lineTo(-TILE_W / 2, 0);
  g.closePath();
}

function drawBuildingBody(g: PhaserNS.GameObjects.Graphics, opts: {
  wall: number; roof: number; width?: number; height?: number; door?: number; glow?: boolean;
}) {
  const w = opts.width ?? 40;
  const h = opts.height ?? 27;
  g.fillStyle(0x26332e, 0.18);
  g.fillEllipse(0, h + 3, w + 16, 14);
  // Atap isometrik.
  g.fillStyle(opts.roof, 1);
  g.fillPoints([{ x: 0, y: -h - 6 }, { x: w / 2 + 8, y: -8 }, { x: 0, y: 6 - h * 0.25 }, { x: -w / 2 - 8, y: -8 }], true);
  // Dinding depan.
  g.fillStyle(opts.wall, 1);
  g.fillRect(-w / 2, -8, w, h);
  // Sisi kanan (bayangan).
  g.fillStyle(shadeColor(opts.wall, 0.82), 1);
  g.fillPoints([{ x: w / 2, y: -8 }, { x: w / 2 + 8, y: -13 }, { x: w / 2 + 8, y: -13 + h }, { x: w / 2, y: -8 + h }], true);
  // Pintu & jendela.
  g.fillStyle(opts.door ?? 0x785b3f, 1);
  g.fillRect(-5, h - 24, 10, 16);
  g.fillStyle(0x739697, 1);
  g.fillRect(-w / 2 + 5, 0, 7, 7);
  g.fillRect(w / 2 - 12, 0, 7, 7);
}

function shadeColor(color: number, factor: number): number {
  const r = Math.min(255, Math.max(0, Math.round(((color >> 16) & 255) * factor)));
  const g = Math.min(255, Math.max(0, Math.round(((color >> 8) & 255) * factor)));
  const b = Math.min(255, Math.max(0, Math.round((color & 255) * factor)));
  return (r << 16) | (g << 8) | b;
}

function label(scene: PhaserNS.Scene, x: number, y: number, depth: number, text: string) {
  return scene.add.text(x, y, text, {
    fontFamily: "Arial", fontSize: "8px", color: "#fff9e9",
    backgroundColor: "#174c36", padding: { x: 4, y: 2 },
  }).setOrigin(0.5, 1).setDepth(depth);
}

export function drawWorld(
  Phaser: typeof PhaserNS,
  scene: PhaserNS.Scene,
  layout: WorldLayout,
  plots: Plot[],
  buildingTypes: BuildingType[],
): WorldRefs {
  const { pointAt } = layout;
  const key = (x: number, y: number) => `${x}:${y}`;
  // Semua permukaan datar tetap di bawah aktor. Urutan berbasis y hanya dipakai
  // antar-tile; tanah di baris depan tidak boleh menutupi mobil atau pemain.
  const groundDepth = (y: number, layer = 0) => -1000 + y * 0.001 + layer * 0.01;

  // Latar langit-datar.
  const background = scene.add.graphics().setDepth(-2000);
  background.fillGradientStyle(0x9fbd94, 0x9fbd94, 0xe2dfbe, 0xe2dfbe, 1);
  background.fillRect(0, 0, layout.worldWidth, layout.worldHeight);

  // Pegunungan di utara.
  const mountain = scene.add.graphics().setDepth(-1500);
  mountain.fillStyle(0x71876d, 0.9);
  mountain.fillTriangle(0, 178, layout.worldWidth * 0.15, 42, layout.worldWidth * 0.31, 178);
  mountain.fillTriangle(layout.worldWidth * 0.18, 178, layout.worldWidth * 0.39, 18, layout.worldWidth * 0.61, 178);
  mountain.fillStyle(0x85977a, 0.92);
  mountain.fillTriangle(layout.worldWidth * 0.49, 178, layout.worldWidth * 0.72, 48, layout.worldWidth * 0.91, 178);
  mountain.fillTriangle(layout.worldWidth * 0.78, 178, layout.worldWidth * 0.92, 74, layout.worldWidth, 178);
  mountain.fillStyle(0xe2e2d0, 0.82);
  mountain.fillTriangle(layout.worldWidth * 0.39, 18, layout.worldWidth * 0.44, 61, layout.worldWidth * 0.49, 48);
  mountain.fillTriangle(layout.worldWidth * 0.15, 42, layout.worldWidth * 0.2, 78, layout.worldWidth * 0.25, 68);

  // Tanah publik (cincin non-petak).
  for (let y = 0; y < layout.rows; y++) for (let x = 0; x < layout.columns; x++) {
    if (layout.plotsByTile.has(key(x, y))) continue;
    const point = pointAt(x, y);
    const tile = scene.add.graphics({ x: point.x, y: point.y });
    const greens = [0xb8c9a2, 0xb3c49c, 0xbacba5, 0xb0c199];
    tile.fillStyle(greens[(x * 17 + y * 29) % 4], layout.roadTiles.has(key(x, y)) ? 0.46 : 1);
    tile.lineStyle(1, 0x91a381, 0.52);
    isoDiamond(tile);
    tile.fillPath(); tile.strokePath();
    if ((x * 7 + y * 11) % 5 === 0) {
      tile.lineStyle(1, 0x788e69, 0.28);
      tile.lineBetween(-5, 1, -3, -3);
      tile.lineBetween(1, 2, 3, -2);
    }
    tile.setDepth(groundDepth(point.y));
  }

  // Sungai sebagai tile air isometrik dengan tepian pasir di sisi daratan.
  const WATER_EDGES = [
    { dx: 1, dy: 0, a: { x: TILE_W / 2, y: 0 }, b: { x: 0, y: TILE_H / 2 } },
    { dx: 0, dy: 1, a: { x: 0, y: TILE_H / 2 }, b: { x: -TILE_W / 2, y: 0 } },
    { dx: -1, dy: 0, a: { x: -TILE_W / 2, y: 0 }, b: { x: 0, y: -TILE_H / 2 } },
    { dx: 0, dy: -1, a: { x: 0, y: -TILE_H / 2 }, b: { x: TILE_W / 2, y: 0 } },
  ];
  for (let y = 0; y < layout.rows; y++) for (let x = 0; x < layout.columns; x++) {
    if (!layout.waterTiles.has(key(x, y))) continue;
    const point = pointAt(x, y);
    const g = scene.add.graphics({ x: point.x, y: point.y });
    const variant = (x * 11 + y * 5) % 3;
    g.fillStyle([0x6f9f97, 0x6b9a92, 0x74a49b][variant], 1);
    isoDiamond(g);
    g.fillPath();
    // Kilau air.
    g.lineStyle(1.4, 0xd0e1cc, 0.4);
    g.lineBetween(-14, 2, 6, 2);
    g.lineBetween(-6, 8, 16, 8);
    for (const edge of WATER_EDGES) {
      if (layout.waterTiles.has(key(x + edge.dx, y + edge.dy))) continue;
      g.lineStyle(5, 0xc7b991, 1);
      g.lineBetween(edge.a.x, edge.a.y, edge.b.x, edge.b.y);
    }
    g.setDepth(groundDepth(point.y, 1));
  }

  // Jalan berbasis tile isometrik: aspal rapi mengikuti grid, trotoar hanya
  // pada tepi yang berbatasan dengan non-jalan, garis tengah selaras arah jalan.
  const ROAD_EDGES = [
    { dx: 1, dy: 0, a: { x: TILE_W / 2, y: 0 }, b: { x: 0, y: TILE_H / 2 } },
    { dx: 0, dy: 1, a: { x: 0, y: TILE_H / 2 }, b: { x: -TILE_W / 2, y: 0 } },
    { dx: -1, dy: 0, a: { x: -TILE_W / 2, y: 0 }, b: { x: 0, y: -TILE_H / 2 } },
    { dx: 0, dy: -1, a: { x: 0, y: -TILE_H / 2 }, b: { x: TILE_W / 2, y: 0 } },
  ];
  const nearestRoadSegment = (x: number, y: number) => {
    const point = pointAt(x, y);
    let bestDistance = Number.POSITIVE_INFINITY;
    let bestAngle = 0;
    for (const route of layout.roadRoutes) {
      for (let i = 0; i < route.length - 1; i++) {
        const from = route[i]; const to = route[i + 1];
        const dx = to.x - from.x; const dy = to.y - from.y;
        const ratio = Math.min(1, Math.max(0, ((point.x - from.x) * dx + (point.y - from.y) * dy) / (dx * dx + dy * dy)));
        const distance = Math.hypot(point.x - (from.x + dx * ratio), point.y - (from.y + dy * ratio));
        if (distance < bestDistance) { bestDistance = distance; bestAngle = Math.atan2(dy, dx); }
      }
    }
    return { distance: bestDistance, angle: bestAngle };
  };
  for (let y = 0; y < layout.rows; y++) for (let x = 0; x < layout.columns; x++) {
    if (!layout.roadTiles.has(key(x, y))) continue;
    const point = pointAt(x, y);
    // Aspal berhenti di badan sungai dan dilanjutkan oleh dek jembatan.
    if (layout.waterTiles.has(key(x, y)) && layout.bridges.some((b) => Math.hypot(b.x - point.x, b.y - point.y) < 62)) continue;
    const g = scene.add.graphics({ x: point.x, y: point.y });
    const variant = (x * 13 + y * 7) % 4;
    g.fillStyle([0x494e47, 0x4b504a, 0x474c45, 0x4a4f48][variant], 1);
    isoDiamond(g);
    g.fillPath();
    for (const edge of ROAD_EDGES) {
      if (layout.roadTiles.has(key(x + edge.dx, y + edge.dy))) continue;
      // Trotoar + garis tepi.
      g.lineStyle(6, 0xb9ab8a, 1);
      g.lineBetween(edge.a.x, edge.a.y, edge.b.x, edge.b.y);
      g.lineStyle(1.6, 0xe8e6d8, 0.85);
      g.lineBetween(edge.a.x, edge.a.y, edge.b.x, edge.b.y);
    }
    // Garis putus-putus di sumbu jalan.
    const center = nearestRoadSegment(x, y);
    if (center.distance < 7 && (x + y) % 2 === 0) {
      const dashDX = Math.cos(center.angle) * 8;
      const dashDY = Math.sin(center.angle) * 8;
      g.lineStyle(2, 0xf2cd68, 0.85);
      g.lineBetween(-dashDX, -dashDY, dashDX, dashDY);
    }
    g.setDepth(groundDepth(point.y, 2));
  }

  // Zebra cross di persimpangan arteri dan jalan lingkungan.
  for (const crossIndex of [1, 2]) {
    const main = layout.roadRoutes[0]; const cross = layout.roadRoutes[crossIndex];
    for (let i = 0; i < main.length - 1; i++) {
      for (let j = 0; j < cross.length - 1; j++) {
        const a = main[i]; const b = main[i + 1]; const c = cross[j]; const d = cross[j + 1];
        const rx = b.x - a.x; const ry = b.y - a.y;
        const sx = d.x - c.x; const sy = d.y - c.y;
        const denominator = rx * sy - ry * sx;
        if (Math.abs(denominator) < 0.001) continue;
        const t = ((c.x - a.x) * sy - (c.y - a.y) * sx) / denominator;
        const u = ((c.x - a.x) * ry - (c.y - a.y) * rx) / denominator;
        if (t < 0 || t > 1 || u < 0 || u > 1) continue;
        const px = a.x + t * rx; const py = a.y + t * ry;
        const tangentLength = Math.hypot(sx, sy);
        const tx = sx / tangentLength; const ty = sy / tangentLength;
        const nx = -ty; const ny = tx;
        const stripes = scene.add.graphics().setDepth(groundDepth(py, 3));
        stripes.lineStyle(3, 0xf0ecdc, 0.88);
        for (let offset = -18; offset <= 18; offset += 9) {
          stripes.lineBetween(px + tx * offset - nx * 20, py + ty * offset - ny * 20, px + tx * offset + nx * 20, py + ty * offset + ny * 20);
        }
      }
    }
  }

  // Jembatan kayu memanjang searah jalan, dengan pijakan batu, papan,
  // balok sisi, dan sandaran agar terbaca sebagai struktur penyeberangan.
  for (const bridgePoint of layout.bridges) {
    const bridge = scene.add.graphics({ x: bridgePoint.x, y: bridgePoint.y })
      .setRotation(bridgePoint.angle).setDepth(groundDepth(bridgePoint.y, 4));
    bridge.fillStyle(0x26332e, 0.24);
    bridge.fillRoundedRect(-70, -18, 140, 48, 6);
    // Abutmen batu di kedua ujung.
    bridge.fillStyle(0x77766a, 1);
    bridge.fillRoundedRect(-72, -25, 14, 50, 3);
    bridge.fillRoundedRect(58, -25, 14, 50, 3);
    bridge.lineStyle(1, 0xa9a793, 0.75);
    bridge.lineBetween(-68, -20, -68, 20);
    bridge.lineBetween(68, -20, 68, 20);
    // Rangka dan dek kayu.
    bridge.fillStyle(0x5c4635, 1);
    bridge.fillRoundedRect(-66, -22, 132, 46, 4);
    bridge.fillStyle(0x8a6748, 1);
    bridge.fillRect(-64, -20, 128, 40);
    for (let px = -60, index = 0; px <= 60; px += 10, index++) {
      bridge.fillStyle(index % 2 === 0 ? 0x9c7650 : 0x92704d, 1);
      bridge.fillRect(px - 4, -19, 8, 38);
      bridge.lineStyle(1, 0x624a37, 0.8);
      bridge.lineBetween(px + 5, -19, px + 5, 19);
      bridge.fillStyle(0x4c4236, 0.75);
      bridge.fillCircle(px, -15, 0.9);
      bridge.fillCircle(px, 15, 0.9);
    }
    // Balok dan sandaran di sisi panjang.
    bridge.lineStyle(4, 0x574334, 1);
    bridge.lineBetween(-66, -23, 66, -23);
    bridge.lineBetween(-66, 23, 66, 23);
    bridge.lineStyle(2, 0xc3a36f, 1);
    bridge.lineBetween(-62, -25, 62, -25);
    bridge.lineBetween(-62, 25, 62, 25);
    for (const px of [-60, -30, 0, 30, 60]) {
      bridge.fillStyle(0x654c37, 1);
      bridge.fillRoundedRect(px - 2, -30, 4, 10, 1);
      bridge.fillRoundedRect(px - 2, 20, 4, 10, 1);
      bridge.fillStyle(0xd0b47c, 1);
      bridge.fillCircle(px, -29, 1.6);
      bridge.fillCircle(px, 29, 1.6);
    }
  }

  // Petak warga.
  const typesById = new Map(buildingTypes.map((t) => [t.id, t]));
  for (const plot of [...plots].sort((a, b) => (a.grid_x + a.grid_y) - (b.grid_x + b.grid_y))) {
    const originalTX = plot.grid_x - Math.min(...plots.map((p) => p.grid_x)) + (layout.columns - layout.plotColumns) / 2;
    const originalTY = plot.grid_y - Math.min(...plots.map((p) => p.grid_y)) + (layout.rows - layout.plotRows) / 2;
    const originalKey = key(originalTX, originalTY);
    // Target relokasi hanya digambar oleh plot rumah yang dipindahkan.
    if (layout.relocationTargetKeys.has(originalKey)) continue;
    const renderTile = layout.plotRenderTiles.get(plot.id);
    // Petak kosong di badan sungai tetap digambar sebagai air.
    if (layout.waterTiles.has(originalKey) && !renderTile) continue;
    const tx = renderTile?.x ?? originalTX;
    const ty = renderTile?.y ?? originalTY;
    const point = pointAt(tx, ty);
    const tile = scene.add.graphics({ x: point.x, y: point.y });
    const owned = Boolean(plot.owner_id);
    const streetSurface = layout.roadTiles.has(key(tx, ty));
    tile.fillStyle(owned ? 0xb9cc9f : ((tx + ty) % 2 === 0 ? 0xc8d6ae : 0xc1d0a5), streetSurface ? 0.46 : 1);
    tile.lineStyle(1, 0x849875, streetSurface ? 0.36 : 0.7);
    isoDiamond(tile);
    tile.fillPath(); tile.strokePath();
    if (owned) { tile.fillStyle(0x397855, 1); tile.fillCircle(0, 0, 3); }
    tile.setDepth(groundDepth(point.y, 1));
    scene.add.text(point.x, point.y + 6, plot.plot_code.split("-").slice(-2).join("-"), {
      fontFamily: "Arial", fontSize: "8px", color: "#637557",
    }).setOrigin(0.5).setAlpha(0.85).setDepth(groundDepth(point.y, 2));

    // Bangunan warga / konstruksi.
    const building = layout.buildingsByTile.get(key(tx, ty));
    const underConstruction = layout.constructionSet.has(plot.id);
    if (building) {
      const house = scene.add.graphics({ x: point.x, y: point.y - 17 });
      const type = typesById.get(building.building_type_id);
      if (type?.slug === "taman-lentera") {
        house.fillStyle(0x624b37, 0.2); house.fillEllipse(0, 29, 54, 18);
        house.fillStyle(0x6f8b60, 1); house.fillEllipse(0, 15, 48, 24);
        house.fillStyle(0x9b8866, 1); house.fillRect(-22, 10, 44, 5);
        house.fillStyle(0x624b37, 1); house.fillRect(-3, -19, 6, 29);
        house.fillStyle(0xd6ad55, 1); house.fillRoundedRect(-8, -31, 16, 13, 4);
        house.fillStyle(0xffe8a3, 1); house.fillCircle(0, -25, 3);
        house.fillStyle(0xe68b70, 1); house.fillCircle(-15, 8, 3); house.fillCircle(15, 8, 3);
        house.fillStyle(0xf4e4a3, 1); house.fillCircle(-10, 19, 3); house.fillCircle(11, 19, 3);
      } else {
        drawBuildingBody(house, {
          wall: 0xf2e6c7,
          roof: building.owner_id === plot.owner_id ? 0xd6ad55 : 0xa95e45,
        });
      }
      house.setDepth(point.y + 8);
    }
    if (underConstruction) {
      const scaffold = scene.add.graphics({ x: point.x + 22, y: point.y - 36 });
      scaffold.lineStyle(3, 0xb78332, 1);
      scaffold.strokeRect(-8, -10, 20, 36);
      scaffold.lineBetween(-11, -12, 16, -12);
      scaffold.setDepth(point.y + 18);
    }
  }

  // Bangunan publik.
  const drawPoi = (x: number, y: number, draw: (g: PhaserNS.GameObjects.Graphics) => void, name: string, labelLift = 58) => {
    const point = pointAt(x, y);
    const g = scene.add.graphics({ x: point.x, y: point.y - 14 });
    draw(g);
    g.setDepth(point.y + 10);
    label(scene, point.x, point.y - labelLift, point.y + 12, name);
  };
  const poiAt = (kind: string) => layout.pois.find((p) => p.kind === kind);

  const balai = poiAt("balai");
  if (balai) drawPoi(balai.x, balai.y, (g) => {
    drawBuildingBody(g, { wall: 0xf4f0e5, roof: 0x174c36, width: 56, height: 34, door: 0x174c36 });
    g.fillStyle(0xd6ad55, 1);
    g.fillRect(-28, -12, 56, 4);
    g.fillStyle(0x174c36, 1);
    g.fillRect(-3, -46, 6, 14);
    g.fillStyle(0xd6ad55, 1);
    g.fillTriangle(3, -46, 17, -42, 3, -38);
  }, "BALAI NEGARA", 66);

  const klinik = poiAt("klinik");
  if (klinik) drawPoi(klinik.x, klinik.y, (g) => {
    drawBuildingBody(g, { wall: 0xf4f0e5, roof: 0x48707a, width: 44, height: 28 });
    g.fillStyle(0xe4f0ea, 1); g.fillRoundedRect(-9, -26, 18, 12, 2);
    g.fillStyle(0xa94a3a, 1); g.fillRect(-2, -25, 4, 10); g.fillRect(-6, -22, 12, 4);
  }, "KLINIK");

  const posPoi = poiAt("pos");
  if (posPoi) drawPoi(posPoi.x, posPoi.y, (g) => {
    drawBuildingBody(g, { wall: 0xe9dfc4, roof: 0x26332e, width: 34, height: 24 });
    g.fillStyle(0xd6ad55, 1); g.fillCircle(0, -18, 4);
  }, "POS KEAMANAN", 52);

  const toko = poiAt("toko");
  if (toko) drawPoi(toko.x, toko.y, (g) => {
    drawBuildingBody(g, { wall: 0xf2e0b8, roof: 0x8c4a3a, width: 40, height: 26 });
    g.fillStyle(0x174c36, 1); g.fillRoundedRect(-16, -4, 32, 8, 2);
    g.fillStyle(0xf4f0e5, 1);
    for (let i = -14; i <= 12; i += 7) g.fillRect(i, -3, 4, 6);
  }, "TOKO");

  const workshop = poiAt("workshop");
  if (workshop) drawPoi(workshop.x, workshop.y, (g) => {
    drawBuildingBody(g, { wall: 0xd8c9a4, roof: 0x6d5439, width: 42, height: 24 });
    g.fillStyle(0xb78332, 1);
    g.fillRect(12, -20, 6, 20);
    g.fillRect(8, -22, 14, 5);
  }, "BENGKEL");

  // Kios pasar.
  for (const stall of layout.stalls) {
    const point = pointAt(stall.x, stall.y);
    const g = scene.add.graphics({ x: point.x, y: point.y - 10 });
    g.fillStyle(0x26332e, 0.16); g.fillEllipse(0, 24, 52, 14);
    g.fillStyle(0x9b7a4f, 1); g.fillRect(-20, 2, 40, 16);
    g.fillStyle(stall.color, 1);
    g.fillPoints([{ x: -24, y: 2 }, { x: 24, y: 2 }, { x: 18, y: -12 }, { x: -18, y: -12 }], true);
    g.fillStyle(0xf4f0e5, 0.9);
    for (let i = -20; i <= 16; i += 9) g.fillTriangle(i, 2, i + 4.5, 2, i + 2.2, -6);
    g.fillStyle(0xe0b64e, 1); g.fillCircle(-10, 10, 3); g.fillStyle(0xc45b45, 1); g.fillCircle(0, 10, 3); g.fillStyle(0x5f8a4c, 1); g.fillCircle(10, 10, 3);
    g.setDepth(point.y + 8);
  }
  const pasar = poiAt("market");
  if (pasar) {
    const point = pointAt(pasar.x, pasar.y);
    label(scene, point.x, point.y - 40, point.y + 12, "PASAR WARGA");
  }
  const lapangan = poiAt("lapangan");
  if (lapangan) {
    const point = pointAt(lapangan.x, lapangan.y);
    const g = scene.add.graphics({ x: point.x, y: point.y });
    g.fillStyle(0xd8d0ae, 0.9);
    g.beginPath(); g.moveTo(0, -34); g.lineTo(68, 0); g.lineTo(0, 34); g.lineTo(-68, 0); g.closePath(); g.fillPath();
    g.lineStyle(2, 0xf4f0e5, 0.8);
    g.beginPath(); g.moveTo(0, -22); g.lineTo(44, 0); g.lineTo(0, 22); g.lineTo(-44, 0); g.closePath(); g.strokePath();
    g.setDepth(groundDepth(point.y, 1));
    label(scene, point.x, point.y - 30, point.y + 6, "LAPANGAN DESA");
  }
  const taman = poiAt("taman");
  if (taman) {
    const point = pointAt(taman.x, taman.y);
    const g = scene.add.graphics({ x: point.x, y: point.y });
    g.fillStyle(0x9fbd84, 0.95);
    g.beginPath(); g.moveTo(0, -40); g.lineTo(80, 0); g.lineTo(0, 40); g.lineTo(-80, 0); g.closePath(); g.fillPath();
    g.lineStyle(2, 0x7d9878, 1);
    g.beginPath(); g.moveTo(0, -40); g.lineTo(80, 0); g.lineTo(0, 40); g.lineTo(-80, 0); g.closePath(); g.strokePath();
    for (const [fx, fy, fc] of [[-26, -8, 0xe68b70], [18, 6, 0xf4e4a3], [-6, 16, 0xe0b64e], [30, -14, 0xe68b70]] as [number, number, number][]) {
      g.fillStyle(fc, 1); g.fillCircle(fx, fy, 3); g.fillCircle(fx + 5, fy + 3, 2.4);
    }
    g.setDepth(groundDepth(point.y, 1));
    label(scene, point.x, point.y - 36, point.y + 6, "TAMAN LEMBAH");
  }

  // Kebun rakyat: tanah gembur per petak (referensi untuk scene farming).
  const farmSoil = new Map<string, PhaserNS.GameObjects.Graphics>();
  for (const tile of layout.farmTiles) {
    const point = pointAt(tile.x, tile.y);
    const soil = scene.add.graphics({ x: point.x, y: point.y });
    soil.fillStyle(0x7a5c3d, 1);
    soil.beginPath(); soil.moveTo(0, -TILE_H / 2 + 6); soil.lineTo(TILE_W / 2 - 10, 0); soil.lineTo(0, TILE_H / 2 - 6); soil.lineTo(-TILE_W / 2 + 10, 0); soil.closePath(); soil.fillPath();
    soil.lineStyle(1.4, 0x5c4227, 0.8);
    soil.lineBetween(-24, -6, 24, -6);
    soil.lineBetween(-30, 2, 30, 2);
    soil.lineBetween(-24, 10, 24, 10);
    soil.setDepth(groundDepth(point.y, 1));
    farmSoil.set(tile.key, soil);
  }
  const farm = poiAt("farm");
  if (farm) {
    const point = pointAt(farm.x, farm.y);
    label(scene, point.x, point.y - 30, point.y + 14, "KEBUN RAKYAT");
  }

  // Bangku taman.
  for (const bench of layout.benches) {
    const point = pointAt(bench.x, bench.y);
    const g = scene.add.graphics({ x: point.x, y: point.y - 4 });
    g.fillStyle(0x26332e, 0.16); g.fillEllipse(0, 12, 40, 10);
    g.fillStyle(0x9b7a4f, 1);
    g.fillRoundedRect(-16, -2, 32, 6, 2);
    g.fillRoundedRect(-16, -12, 32, 5, 2);
    g.fillStyle(0x6d5439, 1);
    g.fillRect(-13, 4, 4, 8); g.fillRect(9, 4, 4, 8);
    g.fillRect(-13, -12, 3, 10); g.fillRect(10, -12, 3, 10);
    g.setDepth(point.y + 4);
  }

  // Lampu jalan + glow radial lembut (bukan lingkaran padat).
  const glowCanvas = document.createElement("canvas");
  glowCanvas.width = 96; glowCanvas.height = 96;
  const glowCtx = glowCanvas.getContext("2d");
  if (glowCtx) {
    const gradient = glowCtx.createRadialGradient(48, 48, 3, 48, 48, 46);
    gradient.addColorStop(0, "rgba(255,236,170,0.85)");
    gradient.addColorStop(0.35, "rgba(255,232,163,0.32)");
    gradient.addColorStop(1, "rgba(255,232,163,0)");
    glowCtx.fillStyle = gradient;
    glowCtx.fillRect(0, 0, 96, 96);
    scene.textures.addCanvas("lamp-glow", glowCanvas);
  }
  const lampGlows: PhaserNS.GameObjects.Image[] = [];
  for (const lamp of layout.lamps) {
    const point = pointAt(lamp.x, lamp.y);
    const g = scene.add.graphics({ x: point.x, y: point.y - 4 });
    g.fillStyle(0x26332e, 0.2); g.fillEllipse(0, 6, 18, 7);
    g.fillStyle(0x3a423c, 1); g.fillRect(-2, -30, 4, 36);
    g.fillStyle(0xd6ad55, 1); g.fillRoundedRect(-6, -38, 12, 9, 3);
    g.fillStyle(0xffedb0, 1); g.fillCircle(0, -33.5, 3);
    g.setDepth(point.y + 6);
    const glow = scene.add.image(point.x, point.y - 34, "lamp-glow")
      // Cahaya ditempatkan setelah tint malam/kabut agar tetap tampak menerangi jalan.
      .setDepth(layout.worldHeight + 107).setAlpha(0).setScale(1.5).setBlendMode(Phaser.BlendModes.ADD);
    lampGlows.push(glow);
  }

  // Pohon dan batu.
  for (const [x, y] of layout.trees) {
    const point = pointAt(x, y);
    const tree = scene.add.graphics({ x: point.x, y: point.y - 7 });
    tree.fillStyle(0x72543b, 1); tree.fillRect(-3, 2, 6, 18);
    tree.fillStyle(0x386b50, 1); tree.fillTriangle(0, -34, -17, 1, 17, 1);
    tree.fillStyle(0x4f805b, 1); tree.fillTriangle(0, -25, -14, 8, 14, 8);
    tree.setDepth(point.y + 14);
    scene.add.ellipse(point.x, point.y + 12, 30, 12, 0x364932, 0.18).setDepth(groundDepth(point.y, 1));
  }
  for (const [x, y] of layout.rocks) {
    const point = pointAt(x, y);
    scene.add.ellipse(point.x, point.y, 25, 16, 0x8b8a76, 0.95).setStrokeStyle(2, 0x6f705f, 1).setDepth(point.y + 4);
  }

  // Papan pengumuman.
  if (layout.boardTile) {
    const point = pointAt(layout.boardTile.x, layout.boardTile.y);
    const board = scene.add.graphics({ x: point.x + 24, y: point.y - 20 });
    board.fillStyle(0x624b37, 1); board.fillRect(-3, 0, 6, 26);
    board.fillStyle(0x174c36, 1); board.fillRoundedRect(-27, -25, 54, 31, 4);
    board.lineStyle(2, 0xd6ad55, 1); board.strokeRoundedRect(-27, -25, 54, 31, 4);
    board.fillStyle(0xf4f0e5, 1); board.fillRect(-18, -17, 36, 2); board.fillRect(-14, -10, 28, 2);
    board.setDepth(point.y + 22);
    label(scene, point.x + 24, point.y - 54, point.y + 23, "PAPAN NEGARA");
  }

  return { lampGlows, farmSoil };
}
