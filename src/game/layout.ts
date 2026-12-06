// Perhitungan layout dunia Lembah Awal — murni tanpa Phaser sehingga bisa
// dipakai shell React (minimap) maupun scene. Semua koordinat tile memakai
// grid dunia (petak database + cincin publik di sekelilingnya).

import { Plot, Building, BuildingType, Poi } from "./types";

export const TILE_W = 92;
export const TILE_H = 46;
export const MAP_EDGE = 4;

export interface Bench { x: number; y: number }
export interface Lamp { x: number; y: number }
export interface FarmTile { x: number; y: number; key: string }
export interface Stall { x: number; y: number; color: number }

export interface WorldLayout {
  columns: number;
  rows: number;
  plotColumns: number;
  plotRows: number;
  offsetX: number;
  offsetY: number;
  worldWidth: number;
  worldHeight: number;
  pointAt: (x: number, y: number) => { x: number; y: number };
  gridAt: (px: number, py: number) => { x: number; y: number };
  plotsByTile: Map<string, Plot>;
  buildingsByTile: Map<string, Building>;
  plotRenderTiles: Map<string, { x: number; y: number }>;
  relocationTargetKeys: Set<string>;
  constructionSet: Set<string>;
  blockedTiles: Set<string>;
  roadTiles: Set<string>;
  roadRoutes: { x: number; y: number }[][];
  distanceToRoad: (x: number, y: number) => number;
  riverCenterX: (gridY: number) => number;
  riverPath: { x: number; y: number }[];
  bridges: { x: number; y: number; angle: number }[];
  waterTiles: Set<string>;
  isWaterBlocked: (gridX: number, gridY: number) => boolean;
  bridgeTile: { x: number; y: number };
  benches: Bench[];
  lamps: Lamp[];
  farmTiles: FarmTile[];
  stalls: Stall[];
  boardTile: { x: number; y: number } | null;
  pois: Poi[];
  spawn: { x: number; y: number };
  trees: [number, number][];
  rocks: [number, number][];
}

interface LayoutInput {
  plots: Plot[];
  buildings: Building[];
  buildingTypes: BuildingType[];
  constructionPlotIds: string[];
  claimedPlotId: string | null;
}

export function computeWorldLayout(input: LayoutInput): WorldLayout | null {
  if (input.plots.length === 0) return null;
  const minX = Math.min(...input.plots.map((p) => p.grid_x));
  const minY = Math.min(...input.plots.map((p) => p.grid_y));
  const maxX = Math.max(...input.plots.map((p) => p.grid_x));
  const maxY = Math.max(...input.plots.map((p) => p.grid_y));
  const plotColumns = maxX - minX + 1;
  const plotRows = maxY - minY + 1;
  const columns = plotColumns + MAP_EDGE * 2;
  const rows = plotRows + MAP_EDGE * 2;
  const offsetX = (rows * TILE_W) / 2 + 76;
  const offsetY = 116;
  const worldWidth = ((columns + rows) * TILE_W) / 2 + 152;
  const worldHeight = ((columns + rows) * TILE_H) / 2 + 210;

  const pointAt = (x: number, y: number) => ({
    x: offsetX + ((x - y) * TILE_W) / 2,
    y: offsetY + ((x + y) * TILE_H) / 2,
  });
  const gridAt = (px: number, py: number) => {
    const xIso = (px - offsetX) / (TILE_W / 2);
    const yIso = (py - offsetY) / (TILE_H / 2);
    return { x: (xIso + yIso) / 2, y: (yIso - xIso) / 2 };
  };
  const plotTile = (plot: Plot) => ({ x: plot.grid_x - minX + MAP_EDGE, y: plot.grid_y - minY + MAP_EDGE });
  const key = (x: number, y: number) => `${x}:${y}`;

  const plotsByTile = new Map(input.plots.map((p) => { const t = plotTile(p); return [key(t.x, t.y), p]; }));
  const plotsById = new Map(input.plots.map((p) => [p.id, p]));
  const buildingsByTile = new Map<string, Building>();
  for (const b of input.buildings) {
    const plot = plotsById.get(b.plot_id);
    if (plot) { const t = plotTile(plot); buildingsByTile.set(key(t.x, t.y), b); }
  }
  const constructionSet = new Set(input.constructionPlotIds);

  // Jalan: arteri vertikal tengah + dua jalan lingkungan horizontal.
  const centerX = MAP_EDGE + plotColumns / 2;
  // Jalur utama berada di pusat tile terdekat, termasuk saat lebar peta ganjil.
  const roadCenterX = Math.round(centerX);
  // Jalan lingkungan mengikuti garis pusat petak (x + y bilangan bulat),
  // sehingga satu baris tile membentuk permukaan jalan yang menyambung.
  const snapStreetRow = (gridY: number) => Math.round(roadCenterX + gridY) - roadCenterX;
  const northY = snapStreetRow(MAP_EDGE + plotRows * 0.22);
  const southY = snapStreetRow(MAP_EDGE + plotRows * 0.72);
  // Dua jalan penyeberang dibuat lurus horizontal pada layar agar dek
  // jembatan tidak miring. Arteri utama tetap mengikuti sumbu isometrik.
  const horizontalRoad = (gridY: number) => {
    const center = pointAt(roadCenterX, gridY);
    return [{ x: -40, y: center.y }, { x: worldWidth + 40, y: center.y }];
  };
  const roadRoutes = [
    [[roadCenterX, -0.2], [roadCenterX, rows + 0.2]].map(([x, y]) => pointAt(x, y)),
    horizontalRoad(northY),
    horizontalRoad(southY),
  ];

  const distanceToRoad = (gridX: number, gridY: number) => {
    const point = pointAt(gridX, gridY);
    let nearest = Number.POSITIVE_INFINITY;
    for (const route of roadRoutes) {
      for (let i = 0; i < route.length - 1; i++) {
        const from = route[i]; const to = route[i + 1];
        const dx = to.x - from.x; const dy = to.y - from.y;
        const ratio = Math.min(1, Math.max(0, ((point.x - from.x) * dx + (point.y - from.y) * dy) / (dx * dx + dy * dy)));
        nearest = Math.min(nearest, Math.hypot(point.x - (from.x + dx * ratio), point.y - (from.y + dy * ratio)));
      }
    }
    return nearest;
  };

  // Jarak 14 px hanya memilih pusat tile yang berada tepat pada garis jalan.
  // Ini membentuk jalan selebar satu tile, tanpa mengaspal petak di sekitarnya.
  const roadTiles = new Set<string>();
  for (let y = 0; y < rows; y++) for (let x = 0; x < columns; x++) {
    if (distanceToRoad(x, y) <= 14) roadTiles.add(key(x, y));
  }

  // Sungai berada di sisi timur dan tidak memotong pasar di selatan.
  const riverGridPath = [
    [columns * 0.86, -0.3],
    [columns * 0.8, rows * 0.2],
    [columns * 0.68, rows * 0.5],
    [columns * 0.78, rows * 0.75],
    [columns * 0.78, rows + 0.3],
  ];
  const riverCenterX = (gridY: number) => {
    for (let i = 0; i < riverGridPath.length - 1; i++) {
      const [fromX, fromY] = riverGridPath[i]; const [toX, toY] = riverGridPath[i + 1];
      if (gridY >= fromY && gridY <= toY) {
        const ratio = (gridY - fromY) / (toY - fromY);
        return fromX + (toX - fromX) * ratio;
      }
    }
    return gridY < riverGridPath[0][1] ? riverGridPath[0][0] : riverGridPath[riverGridPath.length - 1][0];
  };
  const bridgeTile = { x: Math.round(riverCenterX(southY)), y: Math.round(southY) };

  // Satu sumber lintasan dipakai untuk air, jembatan, collision, dan audio.
  const riverPath = riverGridPath.map(([x, y]) => pointAt(x, y));

  // Jembatan tepat di titik perpotongan jalan dengan sungai.
  const bridges: { x: number; y: number; angle: number }[] = [];
  const segmentIntersection = (
    a: { x: number; y: number }, b: { x: number; y: number },
    c: { x: number; y: number }, d: { x: number; y: number },
  ) => {
    const rx = b.x - a.x; const ry = b.y - a.y;
    const sx = d.x - c.x; const sy = d.y - c.y;
    const denominator = rx * sy - ry * sx;
    if (Math.abs(denominator) < 0.001) return null;
    const t = ((c.x - a.x) * sy - (c.y - a.y) * sx) / denominator;
    const u = ((c.x - a.x) * ry - (c.y - a.y) * rx) / denominator;
    if (t < 0 || t > 1 || u < 0 || u > 1) return null;
    return { x: a.x + t * rx, y: a.y + t * ry };
  };
  for (const route of roadRoutes) {
    for (let i = 0; i < route.length - 1; i++) {
      for (let j = 0; j < riverPath.length - 1; j++) {
        const hit = segmentIntersection(route[i], route[i + 1], riverPath[j], riverPath[j + 1]);
        if (hit && !bridges.some((b) => Math.hypot(b.x - hit.x, b.y - hit.y) < 60)) {
          bridges.push({ ...hit, angle: Math.atan2(route[i + 1].y - route[i].y, route[i + 1].x - route[i].x) });
        }
      }
    }
  }

  // Air sungai sebagai tile isometrik agar selaras grid dan berlapis benar.
  const waterTiles = new Set<string>();
  const distanceToRiver = (gridX: number, gridY: number) => {
    const point = pointAt(gridX, gridY);
    let nearest = Number.POSITIVE_INFINITY;
    for (let i = 0; i < riverPath.length - 1; i++) {
      const from = riverPath[i]; const to = riverPath[i + 1];
      const dx = to.x - from.x; const dy = to.y - from.y;
      const ratio = Math.min(1, Math.max(0, ((point.x - from.x) * dx + (point.y - from.y) * dy) / (dx * dx + dy * dy)));
      nearest = Math.min(nearest, Math.hypot(point.x - (from.x + dx * ratio), point.y - (from.y + dy * ratio)));
    }
    return nearest;
  };
  // Satu tile dapat berisi titik sungai sejauh ±51,2 px dari pusatnya.
  // Ambang 52 menjaga aliran tetap kontinu, bukan potongan air yang terpisah.
  for (let y = 0; y < rows; y++) for (let x = 0; x < columns; x++) {
    if (distanceToRiver(x, y) <= 52) waterTiles.add(key(x, y));
  }
  const isBridgeAt = (gridX: number, gridY: number) => {
    const point = pointAt(gridX, gridY);
    return bridges.some((b) => {
      const dx = point.x - b.x; const dy = point.y - b.y;
      const along = dx * Math.cos(b.angle) + dy * Math.sin(b.angle);
      const across = -dx * Math.sin(b.angle) + dy * Math.cos(b.angle);
      return Math.abs(along) <= 66 && Math.abs(across) <= 21;
    });
  };
  // Pemeriksaan posisi kontinu mencegah pemain lolos melalui sela-sela tile.
  const isWaterBlocked = (gridX: number, gridY: number) =>
    waterTiles.has(key(Math.round(gridX), Math.round(gridY))) && !isBridgeAt(gridX, gridY);

  // Rumah lama yang petak aslinya terkena sungai dipindahkan secara visual ke
  // petak kering terdekat. ID plot, kepemilikan, dan database tidak berubah.
  const plotRenderTiles = new Map<string, { x: number; y: number }>();
  const relocationTargetKeys = new Set<string>();
  const occupiedBuildingTiles = new Set(buildingsByTile.keys());
  for (const [originalKey, building] of [...buildingsByTile.entries()]) {
    if (!waterTiles.has(originalKey)) continue;
    const originalPlot = plotsById.get(building.plot_id);
    if (!originalPlot) continue;
    const from = plotTile(originalPlot);
    const candidates = input.plots
      .map((plot) => ({ plot, tile: plotTile(plot) }))
      .filter(({ tile }) => {
        const candidateKey = key(tile.x, tile.y);
        return !waterTiles.has(candidateKey) && !roadTiles.has(candidateKey) && !occupiedBuildingTiles.has(candidateKey);
      })
      .sort((a, b) => {
        const ownerA = a.plot.owner_id === originalPlot.owner_id ? -2 : 0;
        const ownerB = b.plot.owner_id === originalPlot.owner_id ? -2 : 0;
        return ownerA + Math.hypot(a.tile.x - from.x, a.tile.y - from.y)
          - ownerB - Math.hypot(b.tile.x - from.x, b.tile.y - from.y);
      });
    const target = candidates[0]?.tile;
    if (!target) continue;
    const targetKey = key(target.x, target.y);
    plotRenderTiles.set(originalPlot.id, target);
    relocationTargetKeys.add(targetKey);
    occupiedBuildingTiles.add(targetKey);
    buildingsByTile.delete(originalKey);
    buildingsByTile.set(targetKey, building);
  }

  const blockedTiles = new Set(buildingsByTile.keys());

  // Spawn: petak milik warga, atau tengah map.
  let spawnPlot = input.claimedPlotId ? input.plots.find((p) => p.id === input.claimedPlotId) : undefined;
  if (input.claimedPlotId && spawnPlot) {
    const t = plotTile(spawnPlot);
    if (buildingsByTile.has(key(t.x, t.y))) spawnPlot = input.plots.find((p) => {
      const pt = plotTile(p); return !buildingsByTile.has(key(pt.x, pt.y));
    });
  }
  const spawn = spawnPlot
    ? plotTile(spawnPlot)
    : { x: MAP_EDGE + (plotColumns - 1) / 2, y: MAP_EDGE + (plotRows - 1) / 2 };

  const isFree = (x: number, y: number) =>
    x >= 0 && y >= 0 && x < columns && y < rows &&
    !plotsByTile.has(key(x, y)) && !buildingsByTile.has(key(x, y)) &&
    !roadTiles.has(key(x, y)) && !waterTiles.has(key(x, y)) &&
    !(Math.round(spawn.x) === x && Math.round(spawn.y) === y);
  const reserve = (x: number, y: number) => { blockedTiles.add(key(x, y)); };

  // Cincin publik: utara (balai, klinik, pos), selatan (pasar, lapangan), timur (kebun), barat (taman).
  const northRow = 1.6;
  const southRow = rows - 2.4;
  const westCol = 1.6;
  const eastCol = columns - 2.6;

  const balai = { x: Math.round(centerX - 3), y: Math.round(northRow) };
  const klinik = { x: Math.round(centerX + 3), y: Math.round(northRow) };
  const pos = { x: Math.round(MAP_EDGE + plotColumns * 0.82), y: Math.round(northRow) };
  const toko = { x: Math.round(MAP_EDGE + plotColumns * 0.18), y: Math.round(northRow) };
  const workshop = { x: Math.round(MAP_EDGE + plotColumns * 0.07), y: Math.round(southRow) };
  const lapangan = { x: Math.round(centerX - 2), y: Math.round(southRow) };
  const pasar = { x: Math.round(centerX + 3), y: Math.round(southRow) };
  const taman = { x: Math.round(westCol), y: Math.round(MAP_EDGE + plotRows * 0.45) };
  const kebun = { x: Math.round(eastCol), y: Math.round(MAP_EDGE + plotRows * 0.6) };

  const structures = [balai, klinik, pos, toko, workshop, pasar];
  for (const s of structures) if (isFree(s.x, s.y) || plotsByTile.has(key(s.x, s.y)) === false) reserve(s.x, s.y);

  // Kios pasar: dua kios di samping titik pasar.
  const stalls: Stall[] = [
    { x: pasar.x - 1, y: pasar.y, color: 0xa9573f },
    { x: pasar.x + 1, y: pasar.y, color: 0x3f6a52 },
  ].filter((s) => !plotsByTile.has(key(s.x, s.y)) && !roadTiles.has(key(s.x, s.y)) && !waterTiles.has(key(s.x, s.y)));
  for (const s of stalls) reserve(s.x, s.y);

  // Petak kebun rakyat 3×2 di dekat sungai.
  const farmTiles: FarmTile[] = [];
  for (let fy = 0; fy < 2; fy++) for (let fx = 0; fx < 3; fx++) {
    const x = kebun.x + fx - 1; const y = kebun.y + fy;
    if (!plotsByTile.has(key(x, y)) && !roadTiles.has(key(x, y)) && !blockedTiles.has(key(x, y)) && !waterTiles.has(key(x, y))) {
      farmTiles.push({ x, y, key: key(x, y) });
    }
  }

  // Bangku taman & lapangan.
  const benches: Bench[] = [
    { x: taman.x, y: taman.y + 1 },
    { x: taman.x, y: taman.y - 1 },
    { x: lapangan.x + 2, y: lapangan.y },
    { x: lapangan.x - 2, y: lapangan.y + 1 },
  ].filter((b) => isFree(b.x, b.y) || (!plotsByTile.has(key(b.x, b.y)) && !roadTiles.has(key(b.x, b.y))));
  for (const b of benches) reserve(b.x, b.y);

  // Lampu jalan di sepanjang arteri dan jalan lingkungan.
  const lamps: Lamp[] = [];
  for (let i = 1; i <= 4; i++) {
    const y = Math.round((rows * i) / 5);
    for (const side of [-1.6, 1.6]) {
      const x = Math.round(centerX + side);
      if (isFree(x, y)) { lamps.push({ x, y }); reserve(x, y); break; }
    }
  }
  for (const [lx, ly] of [[Math.round(MAP_EDGE + 1.5), Math.round(northY + 1.6)], [columns - Math.round(MAP_EDGE + 2), Math.round(southY + 1.6)]] as [number, number][]) {
    if (isFree(lx, ly)) { lamps.push({ x: lx, y: ly }); reserve(lx, ly); }
  }

  // Pepohonan & batu di cincin publik.
  const trees: [number, number][] = [];
  const treeCandidates: [number, number][] = [
    [1, 1], [columns - 2, 1], [1, rows - 2], [columns - 2, rows - 2],
    [taman.x, taman.y - 2], [taman.x, taman.y + 2], [taman.x - 1, taman.y],
    [Math.round(columns * 0.72), 1], [Math.round(columns * 0.3), rows - 2],
    [kebun.x + 2, kebun.y - 2], [kebun.x - 2, kebun.y + 2],
    [Math.round(westCol), Math.round(northY + 2)], [Math.round(eastCol), Math.round(northY - 1)],
  ];
  for (const [x, y] of treeCandidates) {
    if (x >= 0 && y >= 0 && x < columns && y < rows && !blockedTiles.has(key(x, y)) && isFree(x, y)) {
      trees.push([x, y]); reserve(x, y);
    }
  }
  const rocks: [number, number][] = [];
  for (const [x, y] of [[3, 2], [columns - 3, rows - 3], [Math.round(columns / 2), rows - 2], [2, Math.round(rows / 2)]] as [number, number][]) {
    if (x >= 0 && y >= 0 && x < columns && y < rows && !blockedTiles.has(key(x, y)) && isFree(x, y)) {
      rocks.push([x, y]); reserve(x, y);
    }
  }

  // Papan pengumuman di dekat balai.
  let boardTile: { x: number; y: number } | null = null;
  for (const candidate of [{ x: balai.x + 2, y: balai.y + 1 }, { x: balai.x - 2, y: balai.y + 1 }, { x: Math.round(centerX), y: Math.round(northRow + 1) }]) {
    if (!blockedTiles.has(key(candidate.x, candidate.y)) && !plotsByTile.has(key(candidate.x, candidate.y)) && !roadTiles.has(key(candidate.x, candidate.y))) {
      boardTile = candidate; reserve(candidate.x, candidate.y); break;
    }
  }
  if (!boardTile) {
    boardTile = Array.from(plotsByTile.keys(), (k) => {
      const [x, y] = k.split(":").map(Number); return { x, y };
    })
      .filter(({ x, y }) => !blockedTiles.has(key(x, y)) && !roadTiles.has(key(x, y)))
      .sort((a, b) => Math.hypot(a.x - columns / 2, a.y - rows / 2) - Math.hypot(b.x - columns / 2, b.y - rows / 2))[0] ?? null;
    if (boardTile) reserve(boardTile.x, boardTile.y);
  }

  // Air menahan langkah kecuali di atas jembatan.
  for (const waterKey of waterTiles) {
    const [wx, wy] = waterKey.split(":").map(Number);
    if (!isBridgeAt(wx, wy)) blockedTiles.add(waterKey);
  }

  const pois: Poi[] = [
    { kind: "balai", x: balai.x, y: balai.y, name: "Balai Pemerintahan", radius: 1.6 },
    { kind: "klinik", x: klinik.x, y: klinik.y, name: "Klinik Sehat", radius: 1.6 },
    { kind: "pos", x: pos.x, y: pos.y, name: "Pos Keamanan", radius: 1.5 },
    { kind: "toko", x: toko.x, y: toko.y, name: "Toko Kelontong", radius: 1.5 },
    { kind: "workshop", x: workshop.x, y: workshop.y, name: "Bengkel Pembangun", radius: 1.6 },
    { kind: "lapangan", x: lapangan.x, y: lapangan.y, name: "Lapangan Desa", radius: 2.2 },
    { kind: "market", x: pasar.x, y: pasar.y, name: "Pasar Warga", radius: 2.2 },
    { kind: "taman", x: taman.x, y: taman.y, name: "Taman Lembah", radius: 2.4 },
    { kind: "farm", x: kebun.x, y: kebun.y, name: "Kebun Rakyat", radius: 2.4 },
    { kind: "river", x: bridgeTile.x, y: bridgeTile.y, name: "Jembatan Sungai", radius: 2 },
    { kind: "forest", x: Math.round(westCol), y: Math.round(northY + 2), name: "Rumpun Pohon", radius: 2 },
  ];
  if (boardTile) pois.push({ kind: "board", x: boardTile.x, y: boardTile.y, name: "Papan Pengumuman", radius: 1.6 });

  return {
    columns, rows, plotColumns, plotRows, offsetX, offsetY, worldWidth, worldHeight,
    pointAt, gridAt, plotsByTile, buildingsByTile, plotRenderTiles, relocationTargetKeys, constructionSet, blockedTiles, roadTiles,
    roadRoutes, distanceToRoad, riverCenterX, riverPath, bridges, waterTiles, isWaterBlocked, bridgeTile, benches, lamps, farmTiles, stalls,
    boardTile, pois, spawn, trees, rocks,
  };
}
