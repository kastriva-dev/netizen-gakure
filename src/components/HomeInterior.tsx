"use client";

import { useEffect, useRef, useState } from "react";

type Point = { x: number; y: number };
type Furniture = { id: string; name: string; action: string; x: number; y: number; icon: string };

const FURNITURE: Furniture[] = [
  { id: "sofa", name: "Sofa ruang tamu", action: "Kamu duduk sebentar di sofa yang nyaman.", x: 225, y: 190, icon: "▰" },
  { id: "table", name: "Meja keluarga", action: "Meja keluarga siap untuk berkumpul dan berbincang.", x: 375, y: 220, icon: "▰" },
  { id: "kitchen", name: "Dapur", action: "Dapur rumahmu tertata rapi dan siap digunakan.", x: 615, y: 155, icon: "▤" },
  { id: "bed", name: "Tempat tidur", action: "Kamar tidurmu terasa tenang dan nyaman.", x: 640, y: 365, icon: "▱" },
  { id: "shelf", name: "Lemari buku", action: "Beberapa buku tersusun di lemari kecilmu.", x: 235, y: 390, icon: "▥" },
];

export function HomeInterior({ plotCode, characterName, onExit }: { plotCode: string; characterName: string; onExit: () => void }) {
  const [position, setPosition] = useState<Point>({ x: 490, y: 320 });
  const [message, setMessage] = useState("Rumahmu sudah siap. Jelajahi dan dekati perabotan, lalu tekan E untuk berinteraksi.");
  const keys = useRef(new Set<string>());
  const point = useRef<Point>({ x: 490, y: 320 });

  useEffect(() => {
    let frame = 0;
    let previous = performance.now();
    const down = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();
      if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(key)) event.preventDefault();
      if (key === "e") {
        const nearby = FURNITURE.find((item) => Math.hypot(item.x - point.current.x, item.y - point.current.y) < 86);
        setMessage(nearby ? nearby.action : "Dekati sofa, meja, dapur, tempat tidur, atau lemari buku.");
      } else if (key === "escape") onExit();
      else keys.current.add(key);
    };
    const up = (event: KeyboardEvent) => keys.current.delete(event.key.toLowerCase());
    const animate = (now: number) => {
      const dt = Math.min((now - previous) / 1000, 0.05);
      previous = now;
      const held = keys.current;
      const dx = Number(held.has("d") || held.has("arrowright")) - Number(held.has("a") || held.has("arrowleft"));
      const dy = Number(held.has("s") || held.has("arrowdown")) - Number(held.has("w") || held.has("arrowup"));
      if (dx || dy) {
        const length = Math.hypot(dx, dy) || 1;
        const next = { x: Math.max(96, Math.min(864, point.current.x + (dx / length) * 185 * dt)), y: Math.max(105, Math.min(500, point.current.y + (dy / length) * 185 * dt)) };
        const blocked = FURNITURE.some((item) => Math.abs(next.x - item.x) < (item.id === "table" ? 68 : 52) && Math.abs(next.y - item.y) < (item.id === "table" ? 48 : 40));
        if (!blocked) { point.current = next; setPosition(next); }
      }
      frame = requestAnimationFrame(animate);
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    frame = requestAnimationFrame(animate);
    return () => { cancelAnimationFrame(frame); window.removeEventListener("keydown", down); window.removeEventListener("keyup", up); keys.current.clear(); };
  }, [onExit]);

  const hold = (key: string, active: boolean) => {
    if (active) keys.current.add(key);
    else keys.current.delete(key);
  };

  return <section className="home-interior" aria-label={`Bagian dalam rumah petak ${plotCode}`}>
    <header className="home-interior-header">
      <div><small>RUMAH PRIBADI · PETAK {plotCode}</small><h2>Rumah {characterName}</h2><p>Rumah pertamamu · ruang keluarga, dapur, dan kamar tidur</p></div>
      <button type="button" onClick={onExit}>Keluar ke kota <span>↗</span></button>
    </header>
    <div className="home-room-wrap">
      <svg className="home-room" viewBox="0 0 960 600" role="img" aria-label="Interior rumah dengan sofa, meja, dapur, tempat tidur, dan lemari buku">
        <defs>
          <linearGradient id="homeFloor" x2="0" y2="1"><stop stopColor="#eadfca"/><stop offset="1" stopColor="#d8c8a8"/></linearGradient>
          <linearGradient id="wood" x2="0" y2="1"><stop stopColor="#b7804d"/><stop offset="1" stopColor="#805333"/></linearGradient>
          <filter id="furnitureShadow" x="-30%" y="-30%" width="160%" height="170%"><feDropShadow dx="0" dy="8" stdDeviation="6" floodColor="#514432" floodOpacity=".2"/></filter>
        </defs>
        <rect x="25" y="24" width="910" height="548" rx="34" fill="#cabd9f"/>
        <path d="M55 55h850v475H55z" fill="url(#homeFloor)" stroke="#8d775c" strokeWidth="12"/>
        <path d="M55 55h850v85H55z" fill="#e8ddc9"/>
        <path d="M60 140h840" stroke="#b8a78a" strokeWidth="5"/>
        <rect x="96" y="68" width="142" height="58" rx="10" fill="#9ec4c2" stroke="#fff5dd" strokeWidth="10"/>
        <path d="M167 70v54M101 96h132" stroke="#fff4df" strokeWidth="7"/>
        <rect x="722" y="68" width="142" height="58" rx="10" fill="#9ec4c2" stroke="#fff5dd" strokeWidth="10"/>
        <path d="M793 70v54M727 96h132" stroke="#fff4df" strokeWidth="7"/>
        <rect x="300" y="158" width="345" height="305" rx="15" fill="#d6c1a0" opacity=".55"/>
        <path d="M300 310h345M470 158v305" stroke="#f8efdd" strokeWidth="7"/>
        <text x="120" y="165" className="room-label">RUANG KELUARGA</text>
        <text x="680" y="165" className="room-label">DAPUR</text>
        <text x="680" y="475" className="room-label">KAMAR TIDUR</text>
        <g filter="url(#furnitureShadow)">
          <g transform="translate(155 204)"><rect x="0" y="10" width="150" height="88" rx="25" fill="#51745b"/><rect x="10" y="0" width="130" height="64" rx="22" fill="#719176"/><rect x="13" y="73" width="16" height="34" rx="5" fill="#745337"/><rect x="121" y="73" width="16" height="34" rx="5" fill="#745337"/><path d="M18 56h114" stroke="#9fb39a" strokeWidth="5"/></g>
          <g transform="translate(335 240)"><rect x="0" y="10" width="102" height="62" rx="18" fill="#b7804d"/><rect x="8" y="0" width="86" height="27" rx="12" fill="#d4a66d"/><path d="M12 63v22m78-22v22" stroke="#725038" strokeWidth="9" strokeLinecap="round"/><rect x="34" y="-8" width="34" height="11" rx="5" fill="#f2dfb4"/></g>
          <g transform="translate(690 190)"><rect width="154" height="115" rx="12" fill="#f5eee0" stroke="#b7a587" strokeWidth="8"/><rect x="8" y="8" width="138" height="24" rx="6" fill="#91aa8c"/><rect x="12" y="45" width="54" height="55" rx="6" fill="#c7d4bf"/><rect x="76" y="45" width="65" height="55" rx="6" fill="#e7d2ad"/><circle cx="43" cy="73" r="6" fill="#8e7050"/><circle cx="108" cy="73" r="6" fill="#8e7050"/><path d="M10 116v12m132-12v12" stroke="#725038" strokeWidth="8"/></g>
          <g transform="translate(674 355)"><rect x="0" y="0" width="190" height="112" rx="17" fill="#805f47"/><rect x="9" y="10" width="172" height="89" rx="12" fill="#f3ead7"/><rect x="18" y="17" width="65" height="76" rx="10" fill="#9cb3a0"/><rect x="89" y="17" width="82" height="76" rx="10" fill="#e5d7bd"/><rect x="0" y="-10" width="190" height="26" rx="10" fill="#74533a"/><path d="M24 112v18m142-18v18" stroke="#684a32" strokeWidth="9"/></g>
          <g transform="translate(136 365)"><rect width="108" height="104" rx="9" fill="#805b3d"/><rect x="10" y="11" width="88" height="83" fill="#d1ae7c"/><path d="M8 37h92M8 64h92" stroke="#8a6140" strokeWidth="7"/><path d="M19 19v16m22-16v16m22-16v16m22-16v16M20 45v15m28-15v15m30-15v15m15-15v15M20 72v17m28-17v17m30-17v17m15-17v17" stroke="#4b6f57" strokeWidth="7" strokeLinecap="round"/></g>
        </g>
        <g transform={`translate(${position.x} ${position.y})`} className="interior-player">
          <ellipse cy="30" rx="20" ry="7" fill="#5b513f" opacity=".22"/>
          <path d="M-7 13l-10 18m24-18 10 18" stroke="#344a3e" strokeWidth="8" strokeLinecap="round"/>
          <rect x="-13" y="-17" width="26" height="34" rx="9" fill="#39705a"/>
          <path d="M-12-7l-13 15m37-15L25 8" stroke="#d1a17a" strokeWidth="6" strokeLinecap="round"/>
          <circle cy="-28" r="13" fill="#d6a77f"/><path d="M-13-31q13-20 26 0" fill="#332b26"/>
          <rect x="-29" y="-61" width="58" height="20" rx="8" fill="#164b36"/><text y="-47" textAnchor="middle" className="interior-name">{characterName.slice(0, 12)}</text>
        </g>
      </svg>
    </div>
    <div className="home-interior-footer"><p role="status">{message}</p><div className="interior-controls" aria-label="Kontrol berjalan di dalam rumah">
      <button type="button" aria-label="Berjalan ke atas" onPointerDown={() => hold("arrowup", true)} onPointerUp={() => hold("arrowup", false)} onPointerLeave={() => hold("arrowup", false)}>↑</button>
      <button type="button" aria-label="Berjalan ke kiri" onPointerDown={() => hold("arrowleft", true)} onPointerUp={() => hold("arrowleft", false)} onPointerLeave={() => hold("arrowleft", false)}>←</button>
      <button type="button" aria-label="Berjalan ke bawah" onPointerDown={() => hold("arrowdown", true)} onPointerUp={() => hold("arrowdown", false)} onPointerLeave={() => hold("arrowdown", false)}>↓</button>
      <button type="button" aria-label="Berjalan ke kanan" onPointerDown={() => hold("arrowright", true)} onPointerUp={() => hold("arrowright", false)} onPointerLeave={() => hold("arrowright", false)}>→</button>
      <button className="interior-action" type="button" onClick={() => { const nearby = FURNITURE.find((item) => Math.hypot(item.x - point.current.x, item.y - point.current.y) < 86); setMessage(nearby ? nearby.action : "Dekati perabotan untuk berinteraksi."); }}>E · GUNAKAN</button>
    </div></div>
  </section>;
}
