"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { ActionForm } from "@/components/ActionForm";
import { claimStarterPlot, finishConstruction, helpConstruction, startConstruction } from "@/app/actions";

type District = { id: string; name: string; description: string };
type Plot = { id: string; plot_code: string; grid_x: number; grid_y: number; owner_id: string | null; district_id: string };
type Building = { id: string; plot_id: string; building_type_id: string; owner_id: string };
type Construction = { id: string; plot_id: string; building_type_id: string; owner_id: string; status: string; started_at: string; completes_at: string };
type BuildingType = { id: string; slug: string; name: string; cost_wgc: number; cost_gem: number };
type Props = {
  districts: District[];
  plots: Plot[];
  buildings: Building[];
  constructions: Construction[];
  buildingTypes: BuildingType[];
  population: number | null;
  profile: { id: string; character_name: string; level: number; profession_id: string | null } | null;
  professionName: string | null;
  wallets: { currency: string; balance: number }[];
  claimedPlotId: string | null;
  announcement: { title: string; body: string } | null;
};

const COMPACT_MAP_QUERY = "(max-width: 760px)";

function subscribeToCompactMap(onChange: () => void) {
  const media = window.matchMedia(COMPACT_MAP_QUERY);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

function getCompactMapSnapshot() {
  return window.matchMedia(COMPACT_MAP_QUERY).matches;
}

function formatNumber(value: number) {
  return new Intl.NumberFormat("id-ID").format(value);
}

function position(plot: Plot, compact: boolean, minGridX: number, minGridY: number) {
  if (compact) {
    return { x: 50 + (plot.grid_y - minGridY) * 44, y: 100 + (plot.grid_x - minGridX) * 28 };
  }
  return { x: 640 + (plot.grid_x - plot.grid_y) * 34, y: 84 + (plot.grid_x + plot.grid_y) * 19 };
}

function House({ tone }: { tone: "own" | "neighbor" }) {
  return (
    <g className={"world-house house-" + tone} aria-hidden="true">
      <path d="M-22 4 0-12 22 4 18 8 0-5-18 8Z" className="house-roof" />
      <path d="M-16 7 0-3 16 7 16 22-16 22Z" className="house-wall" />
      <path d="M-4 11h8v11h-8z" className="house-door" />
      <path d="M-12 9h5v5h-5zm19 0h5v5H7z" className="house-window" />
    </g>
  );
}

export function WorldMap({
  districts,
  plots,
  buildings,
  constructions,
  buildingTypes,
  population,
  profile,
  professionName,
  wallets,
  claimedPlotId,
  announcement,
}: Props) {
  const [districtId, setDistrictId] = useState(districts[0]?.id ?? "");
  const [selectedPlot, setSelectedPlot] = useState<Plot | null>(null);
  const [zoom, setZoom] = useState(1);
  const compactMap = useSyncExternalStore(subscribeToCompactMap, getCompactMapSnapshot, () => false);
  const district = districts.find((item) => item.id === districtId) ?? districts[0];
  const districtPlots = useMemo(() => plots.filter((plot) => plot.district_id === district?.id), [plots, district?.id]);
  const minGridX = districtPlots.length ? Math.min(...districtPlots.map((plot) => plot.grid_x)) : 1;
  const minGridY = districtPlots.length ? Math.min(...districtPlots.map((plot) => plot.grid_y)) : 1;
  const maxGridX = districtPlots.length ? Math.max(...districtPlots.map((plot) => plot.grid_x)) : 12;
  const maxGridY = districtPlots.length ? Math.max(...districtPlots.map((plot) => plot.grid_y)) : 8;
  const mapWidth = compactMap ? Math.max(460, 112 + (maxGridY - minGridY) * 44) : 1280;
  const mapHeight = compactMap ? Math.max(520, 150 + (maxGridX - minGridX) * 28) : 700;
  const available = districtPlots.filter((plot) => !plot.owner_id).length;
  const plotBuilding = selectedPlot && buildings.find((item) => item.plot_id === selectedPlot.id);
  const plotConstruction = selectedPlot && constructions.find((item) => item.plot_id === selectedPlot.id && item.status === "building");
  const wgc = wallets.find((item) => item.currency === "WGC")?.balance;
  const gem = wallets.find((item) => item.currency === "GEM")?.balance;
  const viewWidth = mapWidth / zoom;
  const viewHeight = mapHeight / zoom;
  const viewBox = ((mapWidth - viewWidth) / 2) + " " + ((mapHeight - viewHeight) / 2) + " " + viewWidth + " " + viewHeight;

  return (
    <main className="world-app">
      <header className="world-header">
        <Link className="world-brand" href="/"><span className="brand-mark">✦</span><span>NETIZEN <b>GAKURE</b><small>DUNIA MILIK WARGA</small></span></Link>
        <div className="world-player">
          <span className="player-avatar">{profile?.character_name?.slice(0, 1).toUpperCase() ?? "✦"}</span>
          <span><b>{profile?.character_name ?? "Penjelajah"}</b><small>{profile ? (professionName ?? "Warga") + " · Lv. " + profile.level : "Lihat republik"}</small></span>
        </div>
        <div className="world-currency">
          {profile ? <><span>🟡 <b>{wgc === undefined ? "—" : formatNumber(wgc)}</b> WGC</span><span>💎 <b>{gem === undefined ? "—" : formatNumber(gem)}</b> GEM</span></> : <Link href="/login">Masuk untuk jadi warga ↗</Link>}
        </div>
      </header>

      <section className="world-summary" aria-label="Ringkasan republik">
        <div className="world-stat"><span className="stat-icon">♟</span><span><small>PENDUDUK</small><b>{population === null ? "—" : formatNumber(population)}</b></span></div>
        <div className="world-stat"><span className="stat-icon gold">⌂</span><span><small>RUMAH TERBANGUN</small><b>{formatNumber(buildings.length)}</b></span></div>
        <div className="world-stat"><span className="stat-icon green">◈</span><span><small>PETAK TERSEDIA</small><b>{formatNumber(available)}</b></span></div>
        {district && <label className="district-picker"><small>DISTRIK</small><select aria-label="Pilih distrik" value={district.id} onChange={(event) => { setDistrictId(event.target.value); setSelectedPlot(null); }}>{districts.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>}
      </section>

      {announcement && <div className="world-announcement"><span>✦ PENGUMUMAN NEGARA</span><b>{announcement.title}</b><p>{announcement.body}</p></div>}

      <section className="world-stage">
        <div className="world-location"><small>REPUBLIK VIRTUAL · DUNIA TERUS BERTUMBUH</small><h1>{district?.name ?? "Dunia Netizen Gakure"}</h1><p>{district?.description ?? "Peta dunia akan segera dibuka."}</p></div>
        <div className="world-viewport">
          {districtPlots.length ? <svg className={"world-svg" + (compactMap ? " compact-map" : "")} viewBox={viewBox} role="group" aria-label={"Peta isometrik " + (district?.name ?? "Netizen Gakure")}>
            <defs>
              <linearGradient id="land" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#dce4c9" /><stop offset="100%" stopColor="#b9c69f" /></linearGradient>
              <pattern id="grass" width="44" height="36" patternUnits="userSpaceOnUse"><path d="M5 25q3-8 6 0m17-12q2-6 4 0" fill="none" stroke="#8b9e70" strokeWidth="1" opacity=".32" /></pattern>
              <filter id="shadow" x="-50%" y="-50%" width="200%" height="200%"><feDropShadow dx="0" dy="5" stdDeviation="3" floodColor="#27352a" floodOpacity=".23" /></filter>
            </defs>
            <rect width="1280" height="700" fill="url(#land)" />
            <rect width="1280" height="700" fill="url(#grass)" />
            {compactMap ? <g className="mobile-scenery" aria-hidden="true">
              <path className="scenery-mountain-back" d="M0 35 24 4 45 28 73 0 106 36Z" />
              <path className="scenery-mountain-front" d="m15 35 30-28 24 28Z" />
              <path className="scenery-snow" d="m24 4 9 12 7-6 8 11 9 6-15-3-7 7-6-9-8 4-9 9Z" />
              <path className="mobile-river-bank" d="M0 480q110-19 220 0t260 0v34H0Z" />
              <path className="mobile-river" d="M0 480q110-19 220 0t260 0" />
              <text x="230" y="25" className="scenery-label">PEGUNUNGAN</text>
            </g> : <g className="world-scenery" aria-hidden="true">
              <path className="scenery-mountain-back" d="M-40 265 112 91l96 111 111-137 162 200v74H-40Z" />
              <path className="scenery-mountain-front" d="m38 284 132-146 82 99 66-72 127 154v38H38Z" />
              <path className="scenery-snow" d="m112 91 40 47 28-31 28 39 17 13-46-10-27 17-23-22-31 20-26 17Z" />
              <path className="scenery-mountain-back" d="m1040 224 125-163 158 188v66h-283Z" />
              <path className="scenery-mountain-front" d="m1080 261 91-116 96 117v43h-187Z" />
              <path className="scenery-snow" d="m1165 61 40 47 25-22 32 40 27 29-52-17-27 23-24-29-35 12-35 26Z" />
              <path className="scenery-river-bank" d="M-30 587c115-37 179 12 270 9s125-38 213-25 136 66 236 46 144-49 231-36 157 57 253 27 163-40 245-18v126H-30Z" />
              <path className="scenery-river" d="M-30 598c115-37 179 12 270 9s125-38 213-25 136 66 236 46 144-49 231-36 157 57 253 27 163-40 245-18" />
              <path className="scenery-river-glint" d="M18 601c89-23 143 15 219 14m432 20c91-26 137-44 211-30m254 3c52-18 91-24 139-17" />
              <g className="scenery-tree" transform="translate(74 397)"><path d="M0 0 21-36 42 0H31l18 27H-7L11 0Z"/><path d="M17 27h8v18h-8z"/></g>
              <g className="scenery-tree light" transform="translate(157 482) scale(.8)"><path d="M0 0 21-36 42 0H31l18 27H-7L11 0Z"/><path d="M17 27h8v18h-8z"/></g>
              <g className="scenery-tree" transform="translate(1120 402)"><path d="M0 0 21-36 42 0H31l18 27H-7L11 0Z"/><path d="M17 27h8v18h-8z"/></g>
              <g className="scenery-tree light" transform="translate(1191 469) scale(.82)"><path d="M0 0 21-36 42 0H31l18 27H-7L11 0Z"/><path d="M17 27h8v18h-8z"/></g>
              <text x="82" y="326" className="scenery-label">PEGUNUNGAN GAKURE</text>
              <text x="1050" y="341" className="scenery-label">PEGUNUNGAN GAKURE</text>
            </g>}
            {!compactMap && <>
            <path d="M80 570 730 0M400 700 1120 60" className="world-road-edge" />
            <path d="M80 570 730 0M400 700 1120 60" className="world-road" />
            <path d="M80 570 730 0M400 700 1120 60" className="world-road-line" />
            <path d="M120 180 870 700M470 0 1180 500" className="world-lane" />
            </>}
            {districtPlots.map((plot) => {
              const point = position(plot, compactMap, minGridX, minGridY);
              const building = buildings.find((item) => item.plot_id === plot.id);
              const construction = constructions.find((item) => item.plot_id === plot.id && item.status === "building");
              const own = Boolean(profile && plot.owner_id === profile.id);
              const active = selectedPlot?.id === plot.id;
              const halfWidth = compactMap ? 22 : 33;
              const halfHeight = compactMap ? 14 : 18;
              const points = point.x + "," + (point.y - halfHeight) + " " + (point.x + halfWidth) + "," + point.y + " " + point.x + "," + (point.y + halfHeight) + " " + (point.x - halfWidth) + "," + point.y;
              return <g key={plot.id} className="world-lot" role="button" tabIndex={0} aria-label={"Petak " + plot.plot_code + (own ? ", milikmu" : plot.owner_id ? ", milik warga" : ", tersedia")} onClick={() => setSelectedPlot(plot)} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); setSelectedPlot(plot); } }}>
                <title>{plot.plot_code}{own ? " · Milikmu" : plot.owner_id ? " · Milik warga" : " · Tersedia"}</title>
                <polygon points={points} className={"world-lot-ground" + (plot.owner_id ? " is-owned" : "") + (own ? " is-own" : "") + (active ? " is-selected" : "")} />
                {building && <g transform={"translate(" + point.x + " " + (point.y - (compactMap ? 14 : 19)) + ") scale(" + (compactMap ? 0.72 : 1) + ")"} filter="url(#shadow)"><House tone={own ? "own" : "neighbor"} /></g>}
                {construction && <g transform={"translate(" + point.x + " " + (point.y - (compactMap ? 14 : 20)) + ") scale(" + (compactMap ? 0.72 : 1) + ")"} className="world-construction-mark"><path d="M0 15V-17m-8 4h31m-5 0-8 10m-18-10 9 0v23H-9z" /><circle cx="0" cy="-17" r="3" /></g>}
                {!building && !construction && plot.owner_id && <circle cx={point.x} cy={point.y} r={compactMap ? 3.5 : 5} className="lot-owner-dot" />}
                <text x={point.x} y={point.y + 3} className="world-lot-code">{plot.plot_code.replace(/^[^-]+-/, "")}</text>
              </g>;
            })}
          </svg> : <div className="world-empty"><span>⌂</span><b>Belum ada petak di distrik ini</b><small>Jalankan seed data untuk menyiapkan peta awal.</small></div>}
          <div className="map-tools" aria-label="Kontrol peta">
            <button type="button" aria-label="Perbesar peta" onClick={() => setZoom((value) => Math.min(value + 0.15, 1.75))}>＋</button>
            <button type="button" aria-label="Perkecil peta" onClick={() => setZoom((value) => Math.max(value - 0.15, 0.85))}>−</button>
            <button type="button" aria-label="Atur ulang peta" onClick={() => { setZoom(1); setSelectedPlot(null); }}>⌖</button>
          </div>
          <div className="map-legend"><span><i className="legend-free" /> Tersedia</span><span><i className="legend-owned" /> Milik warga</span><span><i className="legend-house">⌂</i> Bangunan</span></div>
        </div>

        {selectedPlot && <aside className="plot-sheet" id="plot-panel">
          <button className="sheet-close" type="button" aria-label="Tutup detail petak" onClick={() => setSelectedPlot(null)}>×</button>
          <div className="sheet-heading"><span className="sheet-icon">{plotBuilding ? "⌂" : plotConstruction ? "⚒" : "◈"}</span><span><small>{district?.name}</small><h2>Petak {selectedPlot.plot_code}</h2></span></div>
          {selectedPlot.owner_id ? <>
            <div className="plot-facts"><span>Pemilik</span><b>{profile && selectedPlot.owner_id === profile.id ? "Milikmu" : "Warga Netizen Gakure"}</b><span>Status lahan</span><b>{plotBuilding ? "Bangunan berdiri" : plotConstruction ? "Sedang dibangun" : "Lahan warga"}</b></div>
            {plotBuilding && <p className="sheet-note">Bangunan ini menjadi bagian dari kehidupan distrik.</p>}
            {plotConstruction && <ConstructionProgress construction={plotConstruction} own={selectedPlot.owner_id === profile?.id} />}
            {plotConstruction && selectedPlot.owner_id !== profile?.id && profile && <ActionForm action={helpConstruction} button="Bantu pembangunan · percepat 5 menit"><input type="hidden" name="construction" value={plotConstruction.id} /></ActionForm>}
          </> : <>
            <div className="plot-facts"><span>Pemilik</span><b>Belum diklaim</b><span>Zona</span><b>Permukiman warga</b><span>Petak</span><b>{selectedPlot.plot_code}</b></div>
            {!profile && <p className="sheet-note">Masuk atau daftar untuk memulai kehidupan di petak ini.</p>}
            {profile && claimedPlotId && <p className="sheet-note">Jatah lahan awal akunmu sudah digunakan.</p>}
            {profile && !claimedPlotId && <ActionForm action={claimStarterPlot} button="Klaim lahan awal"><input type="hidden" name="plot" value={selectedPlot.id} /></ActionForm>}
          </>}
          {profile && selectedPlot.owner_id === profile.id && !plotBuilding && !plotConstruction && <div className="plot-build" id="build"><h3>Bangun di petakmu</h3><p>Pilih bangunan. Biaya dipotong aman dari dompet WGC.</p><ActionForm action={startConstruction} button="Mulai membangun"><input type="hidden" name="plot" value={selectedPlot.id} /><select name="building" defaultValue="" required aria-label="Jenis bangunan"><option value="" disabled>Pilih bangunan</option>{buildingTypes.filter((item) => item.cost_gem === 0).map((item) => <option key={item.id} value={item.id}>{item.name} · {item.cost_wgc === 0 ? "Gratis" : formatNumber(item.cost_wgc) + " WGC"}</option>)}</select></ActionForm></div>}
        </aside>}
      </section>

      <nav className="world-dock" aria-label="Navigasi dunia">
        <Link className="dock-active" href="/map"><span>⌂</span><small>Dunia</small></Link>
        <a href={selectedPlot ? "#build" : "#plot-panel"} onClick={() => { if (!selectedPlot) setSelectedPlot(districtPlots.find((plot) => plot.owner_id === profile?.id) ?? districtPlots.find((plot) => !plot.owner_id) ?? null); }}><span>▧</span><small>Bangun</small></a>
        <Link href={profile ? "/dashboard#jobs" : "/login"}><span>⚒</span><small>Kerja</small></Link>
        <Link href={profile ? "/dashboard#news" : "/register"}><span>⚑</span><small>Negara</small></Link>
        <Link href={profile ? "/dashboard" : "/login"}><span>♙</span><small>Warga</small></Link>
      </nav>
    </main>
  );
}

function ConstructionProgress({ construction, own }: { construction: Construction; own: boolean }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const started = new Date(construction.started_at).getTime();
  const due = new Date(construction.completes_at).getTime();
  const percent = now === null ? 0 : Math.max(0, Math.min(100, Math.round(((now - started) / Math.max(due - started, 1)) * 100)));
  const remaining = now === null ? due - started : Math.max(0, due - now);
  const minutes = Math.ceil(remaining / 60000);
  return <div className="construction-progress">
    <div><b>{own ? "Sedang dibangun" : "Pembangunan warga"}</b><b>{percent}%</b></div>
    <div className="progress-track"><span style={{ width: percent + "%" }} /></div>
    <small>{now === null ? "Memuat progres pembangunan…" : remaining === 0 ? "Siap diselesaikan." : "Perkiraan selesai " + (minutes >= 60 ? Math.floor(minutes / 60) + " jam " + (minutes % 60) + " menit lagi." : minutes + " menit lagi.")}</small>
    {own && now !== null && remaining === 0 && <ActionForm action={finishConstruction} button="Selesaikan pembangunan"><input type="hidden" name="construction" value={construction.id} /></ActionForm>}
  </div>;
}
