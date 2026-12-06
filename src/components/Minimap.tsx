"use client";

// Minimap dunia: petak, jalan, sungai, tempat penting, dan posisi pemain.
type Point = { x: number; y: number };

type MinimapProps = {
  columns: number;
  rows: number;
  plots: { grid_x: number; grid_y: number; owner_id: string | null }[];
  plotOrigin: { minX: number; minY: number };
  edge: number;
  playerPos: Point; // dinormalisasi 0..1
  roadRoutes: Point[][]; // koordinat grid
  riverPath: Point[]; // koordinat grid
  bridges: { x: number; y: number; angle: number }[]; // koordinat grid
  pois: Point[];
};

const SCALE = 3.2;

export function Minimap({
  columns, rows, plots, plotOrigin, edge, playerPos, roadRoutes, riverPath, bridges, pois,
}: MinimapProps) {
  const project = (x: number, y: number) => ({
    x: (x - y) * SCALE + rows * SCALE + 4,
    y: ((x + y) * SCALE) / 2 + 4,
  });
  const width = (columns + rows) * SCALE + 8;
  const height = ((columns + rows) * SCALE) / 2 + 8;
  const boundary = [
    project(-0.5, -0.5), project(columns - 0.5, -0.5),
    project(columns - 0.5, rows - 0.5), project(-0.5, rows - 0.5),
  ];
  const boundaryPoints = boundary.map((point) => `${point.x},${point.y}`).join(" ");
  const player = project(playerPos.x * (columns - 1), playerPos.y * (rows - 1));

  return (
    <svg className="minimap" width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Peta mini distrik dengan jalan dan posisi pemain">
      <defs>
        <clipPath id="minimap-world-boundary"><polygon points={boundaryPoints} /></clipPath>
      </defs>
      <polygon className="minimap-ground" points={boundaryPoints} />
      <g clipPath="url(#minimap-world-boundary)">
        {plots.map((plot) => {
          const x = plot.grid_x - plotOrigin.minX + edge;
          const y = plot.grid_y - plotOrigin.minY + edge;
          const p = project(x, y);
          const points = `${p.x},${p.y - 1.45} ${p.x + 2.7},${p.y} ${p.x},${p.y + 1.45} ${p.x - 2.7},${p.y}`;
          return <polygon key={`${plot.grid_x}-${plot.grid_y}`} points={points} className={plot.owner_id ? "minimap-lot owned" : "minimap-lot"} />;
        })}
        {riverPath.length > 1 && <>
          <polyline points={riverPath.map((point) => { const p = project(point.x, point.y); return `${p.x},${p.y}`; }).join(" ")} className="minimap-river-bank" />
          <polyline points={riverPath.map((point) => { const p = project(point.x, point.y); return `${p.x},${p.y}`; }).join(" ")} className="minimap-river" />
        </>}
        {roadRoutes.map((route, index) => {
          const points = route.map((point) => { const p = project(point.x, point.y); return `${p.x},${p.y}`; }).join(" ");
          return <g key={index}>
            <polyline points={points} className="minimap-road-edge" />
            <polyline points={points} className="minimap-road" />
            <polyline points={points} className="minimap-road-center" />
          </g>;
        })}
        {bridges.map((bridge, index) => {
          const p = project(bridge.x, bridge.y);
          const dx = Math.cos(bridge.angle) * 4;
          const dy = Math.sin(bridge.angle) * 4;
          return <line key={index} x1={p.x - dx} y1={p.y - dy} x2={p.x + dx} y2={p.y + dy} className="minimap-bridge" />;
        })}
        {pois.map((poi, index) => {
          const p = project(poi.x, poi.y);
          return <circle key={index} cx={p.x} cy={p.y} r={1.35} className="minimap-poi" />;
        })}
        <circle cx={player.x} cy={player.y} r={2.6} className="minimap-player" />
      </g>
    </svg>
  );
}
