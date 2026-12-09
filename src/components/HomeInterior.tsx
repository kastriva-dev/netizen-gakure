"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ActionForm } from "@/components/ActionForm";
import { placeHomeDecoration, storeHomeDecoration } from "@/app/actions";
import type { HomeDecorItem, PlacedHomeDecoration } from "@/game/types";
import type { HomeRoomControls } from "@/game/homeInterior3d";

export function HomeInterior({ plotId, plotCode, characterName, inventoryDecor, decorations, onExit }: {
  plotId: string;
  plotCode: string;
  characterName: string;
  inventoryDecor: HomeDecorItem[];
  decorations: PlacedHomeDecoration[];
  onExit: () => void;
}) {
  const canvasRef = useRef<HTMLDivElement>(null);
  const controlsRef = useRef<HomeRoomControls | null>(null);
  const exitRef = useRef(onExit);
  const [message, setMessage] = useState("Jelajahi rumah 3D-mu. Dekati perabotan dan tekan E untuk menggunakannya.");
  exitRef.current = onExit;
  const occupiedSlots = new Set(decorations.map((item) => item.slot));
  const freeSlots = Array.from({length:6},(_,index)=>index+1).filter((slot)=>!occupiedSlots.has(slot));

  useEffect(() => {
    let disposed = false;
    let controls: HomeRoomControls | null = null;
    const container = canvasRef.current;
    if (!container) return;
    void import("@/game/homeInterior3d").then(({ createHomeInterior3D }) => {
      if (disposed || !canvasRef.current) return;
      controls = createHomeInterior3D(canvasRef.current, setMessage, () => exitRef.current(), decorations);
      controlsRef.current = controls;
    });
    return () => {
      disposed = true;
      controls?.destroy();
      controlsRef.current = null;
    };
  }, [plotId, decorations]);

  const hold = (x: number, z: number, active: boolean) => controlsRef.current?.setTouch(active ? x : 0, active ? z : 0);

  return <section className="home-interior" aria-label={`Bagian dalam rumah 3D petak ${plotCode}`}>
    <header className="home-interior-header">
      <div><small>RUMAH PRIBADI · PETAK {plotCode}</small><h2>Rumah {characterName}</h2><p>Rumah pertamamu · ruang keluarga, dapur, dan kamar tidur</p></div>
      <button type="button" onClick={onExit}>Keluar ke kota <span>↗</span></button>
    </header>
    <div className="home-room-wrap">
      <div className="home-room-canvas" ref={canvasRef} aria-label="Ruang 3D rumah dengan perabot dan dekorasi milik warga" />
    </div>
    <details className="home-decor-panel">
      <summary>🪴 Atur dekorasi rumah <span>{decorations.length}/6 terpasang</span></summary>
      <div className="home-decor-content">
        {inventoryDecor.length>0&&freeSlots.length>0?<ActionForm action={placeHomeDecoration} button="Pasang dekorasi">
          <input type="hidden" name="plot" value={plotId}/>
          <select name="item" defaultValue={inventoryDecor[0].id} aria-label="Pilih dekorasi dari tas">{inventoryDecor.map((item)=><option key={item.id} value={item.id}>{item.icon} {item.name} · {item.quantity} di tas</option>)}</select>
          <select name="slot" defaultValue={freeSlots[0]} aria-label="Pilih slot rumah">{freeSlots.map((slot)=><option key={slot} value={slot}>Titik {slot}</option>)}</select>
        </ActionForm>:<p className="home-decor-empty">{freeSlots.length===0?"Semua titik dekorasi sudah terisi.":"Belum ada dekorasi di tas. Rakit Lampu Taman dari 3 kayu dan 2 batu."} <Link href="/market">Buka bengkel ↗</Link></p>}
        {decorations.length>0&&<div className="home-decor-list">{decorations.map((item)=><div key={item.id}><span>{item.icon} {item.name} · Titik {item.slot}</span><ActionForm action={storeHomeDecoration} button="Simpan ke tas"><input type="hidden" name="decoration" value={item.id}/></ActionForm></div>)}</div>}
      </div>
    </details>
    <div className="home-interior-footer"><p role="status">{message}</p><div className="interior-controls" aria-label="Kontrol berjalan di dalam rumah">
      <button type="button" aria-label="Berjalan ke atas" onPointerDown={() => hold(0, -1, true)} onPointerUp={() => hold(0, -1, false)} onPointerLeave={() => hold(0, -1, false)} onPointerCancel={() => hold(0, -1, false)}>↑</button>
      <button type="button" aria-label="Berjalan ke kiri" onPointerDown={() => hold(-1, 0, true)} onPointerUp={() => hold(-1, 0, false)} onPointerLeave={() => hold(-1, 0, false)} onPointerCancel={() => hold(-1, 0, false)}>←</button>
      <button type="button" aria-label="Berjalan ke bawah" onPointerDown={() => hold(0, 1, true)} onPointerUp={() => hold(0, 1, false)} onPointerLeave={() => hold(0, 1, false)} onPointerCancel={() => hold(0, 1, false)}>↓</button>
      <button type="button" aria-label="Berjalan ke kanan" onPointerDown={() => hold(1, 0, true)} onPointerUp={() => hold(1, 0, false)} onPointerLeave={() => hold(1, 0, false)} onPointerCancel={() => hold(1, 0, false)}>→</button>
      <button className="interior-action" type="button" onClick={() => controlsRef.current?.interact()}>E · GUNAKAN</button>
    </div></div>
  </section>;
}
