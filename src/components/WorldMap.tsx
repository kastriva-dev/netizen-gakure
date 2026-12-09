"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ActionForm } from "@/components/ActionForm";
import { IsometricGame } from "@/components/IsometricGame";
import type { HomeDecorItem, PlacedHomeDecoration } from "@/game/types";
import { claimStarterHome, finishConstruction, helpConstruction, startConstruction } from "@/app/actions";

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
  professionSlug: string | null;
  jobs: { id: string; name: string; reward_wgc: number; cooldown_seconds: number }[];
  wallets: { currency: string; balance: number }[];
  claimedPlotId: string | null;
  announcement: { title: string; body: string } | null;
  decorInventory: HomeDecorItem[];
  placedDecorations: PlacedHomeDecoration[];
};

function formatNumber(value: number) {
  return new Intl.NumberFormat("id-ID").format(value);
}

function districtLabel(name: string) {
  return name === "Lembah Awal" ? "Kota Kembang" : name;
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
  professionSlug,
  jobs,
  wallets,
  claimedPlotId,
  announcement,
  decorInventory,
  placedDecorations,
}: Props) {
  const [districtId, setDistrictId] = useState(districts[0]?.id ?? "");
  const [selectedPlot, setSelectedPlot] = useState<Plot | null>(null);
  const [activeHomePlotId, setActiveHomePlotId] = useState<string | null>(null);
  const [gameStarted, setGameStarted] = useState(false);
  const [gameReady, setGameReady] = useState(false);
  const leaveHome = useCallback(() => setActiveHomePlotId(null), []);
  const district = districts.find((item) => item.id === districtId) ?? districts[0];
  const displayedDistrictName = districtLabel(district?.name ?? "Dunia Netizen Gakure");
  const displayedAnnouncement = announcement ? {
    title: announcement.title.replace(/Lembah Awal/g, "Kota Kembang"),
    body: announcement.body.replace(/Lembah Awal/g, "Kota Kembang"),
  } : null;
  const districtPlots = useMemo(() => plots.filter((plot) => plot.district_id === district?.id), [plots, district?.id]);
  const activeHomeDecorations = useMemo(() => placedDecorations.filter((item) => item.plot_id === activeHomePlotId), [placedDecorations, activeHomePlotId]);
  const activeConstructionPlotIds = useMemo(() => constructions.filter((item) => item.status === "building").map((item) => item.plot_id), [constructions]);
  const available = districtPlots.filter((plot) => !plot.owner_id).length;
  const plotBuilding = selectedPlot && buildings.find((item) => item.plot_id === selectedPlot.id);
  const plotConstruction = selectedPlot && constructions.find((item) => item.plot_id === selectedPlot.id && item.status === "building");
  const selectedBuildingTypeId = plotBuilding?.building_type_id ?? plotConstruction?.building_type_id;
  const selectedBuildingType = buildingTypes.find((item) => item.id === selectedBuildingTypeId);
  const ownsAnyBuilding = Boolean(profile && buildings.some((item) => item.owner_id === profile.id));
  const hasStarterHome = Boolean(profile && claimedPlotId && buildings.some((item) => item.plot_id === claimedPlotId && item.owner_id === profile.id));
  const wgc = wallets.find((item) => item.currency === "WGC")?.balance;
  const gem = wallets.find((item) => item.currency === "GEM")?.balance;

  return (
    <main className="world-app">
      <header className="world-header">
        <Link className="world-brand" href="/"><span className="brand-mark" aria-hidden="true"/><span>NETIZEN <b>GAKURE</b><small>DUNIA MILIK WARGA</small></span></Link>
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
        {district && <label className="district-picker"><small>DISTRIK</small><select aria-label="Pilih distrik" value={district.id} onChange={(event) => { setDistrictId(event.target.value); setSelectedPlot(null); }}>{districts.map((item) => <option key={item.id} value={item.id}>{districtLabel(item.name)}</option>)}</select></label>}
      </section>

      {displayedAnnouncement && <div className="world-announcement"><span>✦ PENGUMUMAN NEGARA</span><b>{displayedAnnouncement.title}</b><p>{displayedAnnouncement.body}</p></div>}

      <section className="world-stage">
        <div className="world-viewport">
          {districtPlots.length ? <IsometricGame
            key={district?.id ?? "dunia"}
            districtId={district?.id ?? ""}
            userId={profile?.id ?? null}
            districtName={displayedDistrictName}
            description={district?.description ?? "Jelajahi dunia Netizen Gakure."}
            plots={districtPlots}
            buildings={buildings}
            buildingTypes={buildingTypes}
            constructionPlotIds={activeConstructionPlotIds}
            claimedPlotId={claimedPlotId}
            characterName={profile?.character_name ?? "Penjelajah"}
            professionName={professionName}
            professionSlug={professionSlug}
            jobs={jobs}
            level={profile?.level ?? 1}
            wgc={wgc}
            gem={gem}
            announcement={displayedAnnouncement}
            onSelectPlot={setSelectedPlot}
            homeInteriorPlot={districtPlots.find((plot) => plot.id === activeHomePlotId) ?? null}
            homeDecorInventory={decorInventory}
            homeDecorations={activeHomeDecorations}
            onEnterHome={setActiveHomePlotId}
            onLeaveHome={leaveHome}
            gameStarted={gameStarted}
            onGameReady={() => setGameReady(true)}
          /> : <div className="world-empty"><span>⌂</span><b>Belum ada petak di distrik ini</b><small>Jalankan seed data untuk menyiapkan peta awal.</small></div>}
          <div className="map-legend"><span><i className="legend-free" /> Tersedia</span><span><i className="legend-owned" /> Milik warga</span><span><i className="legend-house">⌂</i> Bangunan</span></div>
        </div>
        {selectedPlot && <aside className="plot-sheet" id="plot-panel">
          <button className="sheet-close" type="button" aria-label="Tutup detail petak" onClick={() => setSelectedPlot(null)}>×</button>
          <div className="sheet-heading"><span className="sheet-icon">{plotBuilding ? "⌂" : plotConstruction ? "⚒" : "◈"}</span><span><small>{selectedBuildingType?.name ?? displayedDistrictName}</small><h2>Petak {selectedPlot.plot_code}</h2></span></div>
          {selectedPlot.owner_id ? <>
            <div className="plot-facts"><span>Pemilik</span><b>{profile && selectedPlot.owner_id === profile.id ? "Milikmu" : "Warga Netizen Gakure"}</b><span>Status lahan</span><b>{plotBuilding ? "Bangunan berdiri" : plotConstruction ? "Sedang dibangun" : "Lahan warga"}</b></div>
            {plotBuilding && <p className="sheet-note"><b>{selectedBuildingType?.name ?? "Bangunan warga"}</b> telah berdiri di petak ini dan menjadi bagian dari kehidupan distrik.</p>}
            {profile && plotBuilding && plotBuilding.owner_id === profile.id && <button className="home-enter-button" type="button" onClick={() => setActiveHomePlotId(selectedPlot.id)}>Masuk ke rumahku <span>⌂</span></button>}
            {plotConstruction && <ConstructionProgress construction={plotConstruction} own={selectedPlot.owner_id === profile?.id} />}
            {plotConstruction && selectedPlot.owner_id !== profile?.id && profile && <ActionForm action={helpConstruction} button="Bantu pembangunan · percepat 5 menit"><input type="hidden" name="construction" value={plotConstruction.id} /></ActionForm>}
          </> : <>
            <div className="plot-facts"><span>Pemilik</span><b>Belum diklaim</b><span>Zona</span><b>Permukiman warga</b><span>Petak</span><b>{selectedPlot.plot_code}</b></div>
            {!profile && <p className="sheet-note">Masuk atau daftar untuk memulai kehidupan di petak ini.</p>}
            {profile && claimedPlotId && <p className="sheet-note">Jatah lahan awal akunmu sudah digunakan.</p>}
            {profile && !claimedPlotId && (ownsAnyBuilding ? <p className="sheet-note">Rumah pertamamu sudah tersedia di lahan milikmu.</p> : <><p className="sheet-note">Pilih lahan kosong ini dan dapatkan satu Rumah Warga gratis. Tidak memakai WGC atau GEM.</p><ActionForm action={claimStarterHome} button="Pilih lahan + rumah gratis"><input type="hidden" name="plot" value={selectedPlot.id} /></ActionForm></>)}
          </>}
          {profile && selectedPlot.owner_id === profile.id && !plotBuilding && !plotConstruction && claimedPlotId === selectedPlot.id && !hasStarterHome && !ownsAnyBuilding && <div className="plot-build" id="build"><h3>Rumah pertamamu</h3><p>Satu rumah awal diberikan gratis untuk warga.</p><ActionForm action={claimStarterHome} button="Ambil rumah gratis"><input type="hidden" name="plot" value={selectedPlot.id} /></ActionForm></div>}
          {profile && selectedPlot.owner_id === profile.id && !plotBuilding && !plotConstruction && (hasStarterHome || ownsAnyBuilding) && <div className="plot-build" id="build"><h3>Bangun di petakmu</h3><p>Pilih bangunan. Biaya dipotong aman dari dompet WGC.</p><ActionForm action={startConstruction} button="Mulai membangun"><input type="hidden" name="plot" value={selectedPlot.id} /><select name="building" defaultValue="" required aria-label="Jenis bangunan"><option value="" disabled>Pilih bangunan</option>{buildingTypes.filter((item) => item.cost_gem === 0).map((item) => <option key={item.id} value={item.id}>{item.name} · {item.cost_wgc === 0 ? "Gratis" : formatNumber(item.cost_wgc) + " WGC"}</option>)}</select></ActionForm></div>}
        </aside>}
      </section>

      {!gameStarted && <section className="game-intro" role="dialog" aria-modal="true" aria-label="Layar pembuka Netizen Gakure">
        <div className="intro-atmosphere" aria-hidden="true"><i/><i/><i/><i/><i/></div>
        <div className="intro-card">
          <img className="intro-logo" src="/netizen-gakure-emblem.png" alt="" />
          <small>SEBUAH DUNIA MILIK WARGA</small>
          <h1>NETIZEN <em>GAKURE</em></h1>
          <p>Temukan tempatmu. Bangun rumahmu. Bentuk masa depan negeri.</p>
          <div className="intro-world-status"><span className={gameReady ? "online" : "loading"}/>{gameReady ? "DUNIA SIAP DIJELAJAHI" : "MENYIAPKAN DUNIA KOTA KEMBANG"}</div>
          <button className="intro-start" type="button" disabled={!gameReady} onClick={() => setGameStarted(true)}>{gameReady ? <>MULAI BERMAIN <span>▶</span></> : <><i/> MEMUAT DUNIA</>}</button>
          <div className="intro-hints"><span>WASD / PANAH <b>BERGERAK</b></span><i/><span>E <b>INTERAKSI</b></span><i/><span>SHIFT <b>BERLARI</b></span></div>
          <small className="intro-version">KOTA KEMBANG · REPUBLIK VIRTUAL</small>
        </div>
      </section>}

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
