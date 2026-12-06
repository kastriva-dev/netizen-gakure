"use client";

import { useMemo } from "react";

type CityPlot = { id: string; grid_x: number; grid_y: number; owner_id: string | null };
type CityBuilding = { plot_id: string };

type Props = {
  plots: CityPlot[];
  buildings: CityBuilding[];
  playerPos: { x: number; y: number };
};

const CITY_SIZE = 720;
const CITY_HALF = CITY_SIZE / 2;
const TILE = 28;
const ROAD_STEP = TILE * 4;
const VIEW = 240;
const project = (x: number, z: number) => ({ x: ((x + CITY_HALF) / CITY_SIZE) * VIEW, y: ((z + CITY_HALF) / CITY_SIZE) * VIEW });

export function CityMinimap({ plots, buildings, playerPos }: Props) {
  const origin = useMemo(() => ({
    minX: Math.min(...plots.map((plot) => plot.grid_x)),
    minY: Math.min(...plots.map((plot) => plot.grid_y)),
    columns: Math.max(...plots.map((plot) => plot.grid_x)) - Math.min(...plots.map((plot) => plot.grid_x)) + 1,
    rows: Math.max(...plots.map((plot) => plot.grid_y)) - Math.min(...plots.map((plot) => plot.grid_y)) + 1,
  }), [plots]);
  const buildingPlots = useMemo(() => new Set(buildings.map((building) => building.plot_id)), [buildings]);
  const cityRoads = Array.from({ length: 7 }, (_, index) => -CITY_HALF + ROAD_STEP * index);
  const shop = project(-CITY_HALF + 50, ROAD_STEP / 2 + 18);
  const player = project(playerPos.x * CITY_SIZE - CITY_HALF, playerPos.y * CITY_SIZE - CITY_HALF);

  return <div className="city-minimap" aria-label="Minimap kota">
    <div className="city-minimap-heading"><b>POSISI KOTA</b><span>● Kamu</span></div>
    <svg viewBox={`0 0 ${VIEW} ${VIEW}`} role="img" aria-label="Peta mini kota dengan jalan, rumah, dan posisi pemain">
      <rect width={VIEW} height={VIEW} rx="12" className="city-map-ground" />
      {cityRoads.map((road) => {
        const p = project(road, road);
        return <g key={road}>
          <line x1={p.x} y1="0" x2={p.x} y2={VIEW} className="city-map-road-edge" />
          <line x1="0" y1={p.y} x2={VIEW} y2={p.y} className="city-map-road-edge" />
          <line x1={p.x} y1="0" x2={p.x} y2={VIEW} className="city-map-road" />
          <line x1="0" y1={p.y} x2={VIEW} y2={p.y} className="city-map-road" />
          <line x1={p.x} y1="0" x2={p.x} y2={VIEW} className="city-map-road-center" />
          <line x1="0" y1={p.y} x2={VIEW} y2={p.y} className="city-map-road-center" />
        </g>;
      })}
      {plots.map((plot) => {
        const x = (plot.grid_x - origin.minX - (origin.columns - 1) / 2) * TILE;
        const z = (plot.grid_y - origin.minY - (origin.rows - 1) / 2) * TILE;
        const point = project(x, z);
        return <g key={plot.id}>
          <rect x={point.x - 2.5} y={point.y - 2.5} width="5" height="5" rx="1" className={plot.owner_id ? "city-map-plot owned" : "city-map-plot"} />
          {buildingPlots.has(plot.id) && <rect x={point.x - 2.2} y={point.y - 2.2} width="4.4" height="4.4" rx="1" className="city-map-house" />}
        </g>;
      })}
      <g transform={`translate(${shop.x} ${shop.y})`}>
        <path d="M-5 1 0-4 5 1v5h-10z" className="city-map-shop" />
        <text y="12" textAnchor="middle" className="city-map-shop-label">TOKO</text>
      </g>
      <circle cx={player.x} cy={player.y} r="8" className="city-map-player-halo" />
      <circle cx={player.x} cy={player.y} r="4.2" className="city-map-player" />
      <rect x="1" y="1" width={VIEW - 2} height={VIEW - 2} rx="12" className="city-map-frame" />
    </svg>
  </div>;
}
