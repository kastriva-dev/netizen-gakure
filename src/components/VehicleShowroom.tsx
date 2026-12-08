"use client";

import { useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import type { ShowroomControls, VehicleModel } from "@/game/showroom3d";

export const VEHICLE_MODELS: VehicleModel[] = [
  { id: "kembang-sedan", name: "Kembang Sedan", type: "Mobil", color: 0x315e4a, style: "sedan" },
  { id: "gakure-suv", name: "Gakure SUV", type: "Mobil", color: 0xb47745, style: "suv" },
  { id: "kastriva-electric", name: "Kastriva E", type: "Mobil", color: 0x497b8a, style: "electric" },
  { id: "melati-scooter", name: "Melati Skuter", type: "Motor", color: 0xd6ad45, style: "scooter" },
  { id: "rakyat-classic", name: "Rakyat Klasik", type: "Motor", color: 0x547b54, style: "classic" },
  { id: "gakure-sport", name: "Gakure Sport", type: "Motor", color: 0x9a493b, style: "sport" },
];

const STORAGE_KEY = "netizen-gakure-selected-vehicle";

export function VehicleShowroom({ onExit }: { onExit: () => void }) {
  const canvasRef = useRef<HTMLDivElement>(null);
  const controlsRef = useRef<ShowroomControls | null>(null);
  const [filter, setFilter] = useState<"Semua" | "Mobil" | "Motor">("Semua");
  const [selectedId, setSelectedId] = useState(VEHICLE_MODELS[0].id);
  const selectedRef = useRef(selectedId); selectedRef.current = selectedId;
  const [message, setMessage] = useState("Selamat datang. Pilih model kendaraan untuk melihatnya dari dekat.");

  useEffect(() => {
    try { const saved = localStorage.getItem(STORAGE_KEY); if (saved && VEHICLE_MODELS.some((model) => model.id === saved)) setSelectedId(saved); } catch { /* penyimpanan lokal mungkin tidak tersedia */ }
  }, []);

  useEffect(() => {
    let disposed = false; let controls: ShowroomControls | null = null;
    void import("@/game/showroom3d").then(({ createShowroom3D }) => {
      if (disposed || !canvasRef.current) return;
      controls = createShowroom3D(canvasRef.current, VEHICLE_MODELS, () => undefined);
      controlsRef.current = controls;
      controls.focus(selectedRef.current);
    });
    return () => { disposed = true; controls?.destroy(); controlsRef.current = null; };
  }, []);

  const choose = (model: VehicleModel) => {
    setSelectedId(model.id); controlsRef.current?.focus(model.id);
    try { localStorage.setItem(STORAGE_KEY, model.id); } catch { /* pilihan tetap berlaku selama sesi */ }
    setMessage(`${model.name} disimpan sebagai model kendaraan pilihanmu.`);
  };
  const visibleModels = VEHICLE_MODELS.filter((model) => filter === "Semua" || model.type === filter);
  const selected = VEHICLE_MODELS.find((model) => model.id === selectedId) ?? VEHICLE_MODELS[0];

  return <section className="vehicle-showroom" aria-label="Showroom mobil dan motor">
    <header className="showroom-header">
      <div><small>KOTA KEMBANG · PUSAT OTOMOTIF</small><h2>Showroom Kendaraan</h2><p>Lihat pilihan mobil dan motor, lalu tetapkan model favoritmu.</p></div>
      <button type="button" onClick={onExit}>Kembali ke kota <span>↗</span></button>
    </header>
    <div className="showroom-viewer"><div className="showroom-canvas" ref={canvasRef} aria-label="Pameran 3D kendaraan"/><div className="showroom-caption"><b>{selected.name}</b><span>{selected.type} · Model pilihan</span></div></div>
    <div className="showroom-controls-row"><p role="status">{message}</p><div className="showroom-filters" aria-label="Filter kendaraan">{(["Semua", "Mobil", "Motor"] as const).map((item) => <button type="button" key={item} className={filter === item ? "active" : ""} onClick={() => setFilter(item)}>{item}</button>)}</div></div>
    <div className="showroom-models">{visibleModels.map((model) => <article key={model.id} className={`showroom-model ${selectedId === model.id ? "selected" : ""}`}>
      <span className={`model-swatch ${model.type === "Mobil" ? "car" : "motor"}`} style={{ "--vehicle-color": `#${model.color.toString(16).padStart(6, "0")}` } as CSSProperties}>{model.type === "Mobil" ? "▰" : "◉"}</span>
      <div><small>{model.type.toUpperCase()}</small><b>{model.name}</b><span>{model.style === "suv" ? "Kabin lega untuk perjalanan keluarga" : model.style === "electric" ? "Desain modern bertenaga listrik" : model.style === "scooter" ? "Ringkas dan nyaman untuk kota" : model.style === "sport" ? "Gaya dinamis untuk jalan raya" : model.style === "classic" ? "Tampilan klasik yang tak lekang" : "Nyaman untuk berkendara sehari-hari"}</span></div>
      <button type="button" onClick={() => choose(model)}>{selectedId === model.id ? "Dipilih ✓" : "Pilih model"}</button>
    </article>)}</div>
  </section>;
}
