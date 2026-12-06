"use client";

import { useEffect, useRef, useState } from "react";
import type { HomeRoomControls } from "@/game/homeInterior3d";

export function HomeInterior({ plotCode, characterName, onExit }: { plotCode: string; characterName: string; onExit: () => void }) {
  const canvasRef = useRef<HTMLDivElement>(null);
  const controlsRef = useRef<HomeRoomControls | null>(null);
  const exitRef = useRef(onExit);
  const [message, setMessage] = useState("Jelajahi rumah 3D-mu. Dekati perabotan dan tekan E untuk menggunakannya.");
  exitRef.current = onExit;

  useEffect(() => {
    let disposed = false;
    let controls: HomeRoomControls | null = null;
    const container = canvasRef.current;
    if (!container) return;
    void import("@/game/homeInterior3d").then(({ createHomeInterior3D }) => {
      if (disposed || !canvasRef.current) return;
      controls = createHomeInterior3D(canvasRef.current, setMessage, () => exitRef.current());
      controlsRef.current = controls;
    });
    return () => {
      disposed = true;
      controls?.destroy();
      controlsRef.current = null;
    };
  }, []);

  const hold = (x: number, z: number, active: boolean) => controlsRef.current?.setTouch(active ? x : 0, active ? z : 0);

  return <section className="home-interior" aria-label={`Bagian dalam rumah 3D petak ${plotCode}`}>
    <header className="home-interior-header">
      <div><small>RUMAH PRIBADI · PETAK {plotCode}</small><h2>Rumah {characterName}</h2><p>Rumah pertamamu · ruang keluarga, dapur, dan kamar tidur</p></div>
      <button type="button" onClick={onExit}>Keluar ke kota <span>↗</span></button>
    </header>
    <div className="home-room-wrap">
      <div className="home-room-canvas" ref={canvasRef} aria-label="Ruang 3D dengan sofa, meja keluarga, dapur, tempat tidur, lemari buku, dan karakter yang dapat digerakkan" />
    </div>
    <div className="home-interior-footer"><p role="status">{message}</p><div className="interior-controls" aria-label="Kontrol berjalan di dalam rumah">
      <button type="button" aria-label="Berjalan ke atas" onPointerDown={() => hold(0, -1, true)} onPointerUp={() => hold(0, -1, false)} onPointerLeave={() => hold(0, -1, false)} onPointerCancel={() => hold(0, -1, false)}>↑</button>
      <button type="button" aria-label="Berjalan ke kiri" onPointerDown={() => hold(-1, 0, true)} onPointerUp={() => hold(-1, 0, false)} onPointerLeave={() => hold(-1, 0, false)} onPointerCancel={() => hold(-1, 0, false)}>←</button>
      <button type="button" aria-label="Berjalan ke bawah" onPointerDown={() => hold(0, 1, true)} onPointerUp={() => hold(0, 1, false)} onPointerLeave={() => hold(0, 1, false)} onPointerCancel={() => hold(0, 1, false)}>↓</button>
      <button type="button" aria-label="Berjalan ke kanan" onPointerDown={() => hold(1, 0, true)} onPointerUp={() => hold(1, 0, false)} onPointerLeave={() => hold(1, 0, false)} onPointerCancel={() => hold(1, 0, false)}>→</button>
      <button className="interior-action" type="button" onClick={() => controlsRef.current?.interact()}>E · GUNAKAN</button>
    </div></div>
  </section>;
}
