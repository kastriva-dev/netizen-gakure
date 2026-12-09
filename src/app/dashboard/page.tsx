import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { hasSupabaseConfig } from "@/lib/supabase/config";
import { SignOutButton } from "@/components/SignOutButton";
import { ActionForm } from "@/components/ActionForm";
import { chooseProfession, finishConstruction, startConstruction, takeJob } from "@/app/actions";

export const dynamic = "force-dynamic";
const fmt = (value: number | string) => Number(value).toLocaleString("id-ID");

export default async function Dashboard() {
  if (!hasSupabaseConfig) return <main className="citizen-dashboard"><div className="game-empty-state"><span>◈</span><h1>Hubungkan dunia</h1><p>Isi .env.local dan siapkan koneksi Supabase untuk memuat data warga.</p><Link className="game-primary-link" href="/">Kembali ke gerbang</Link></div></main>;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const [profileResult, walletResult, activityResult, newsResult, professionResult, jobsResult, plotsResult, constructionResult, buildingResult, populationResult] = await Promise.all([
    supabase.from("profiles").select("id,character_name,avatar_url,profession_id,level,xp,role,created_at").eq("id", user.id).maybeSingle(),
    supabase.from("wallets").select("currency,balance").eq("owner_id", user.id),
    supabase.from("activities").select("id,message,created_at,kind").eq("owner_id", user.id).order("created_at", { ascending: false }).limit(8),
    supabase.from("announcements").select("id,title,body,created_at").eq("published", true).order("created_at", { ascending: false }).limit(5),
    supabase.from("professions").select("id,name,description").eq("active", true).order("name"),
    supabase.from("jobs").select("id,name,profession_id,reward_wgc,cooldown_seconds").eq("active", true),
    supabase.from("plots").select("id,plot_code").eq("owner_id", user.id),
    supabase.from("constructions").select("id,status,completes_at,plot_id,building_type_id").eq("owner_id", user.id),
    supabase.from("building_types").select("id,name,cost_wgc").eq("cost_gem", 0),
    supabase.rpc("population_count"),
  ]);
  const profile = profileResult.data;
  const errors = [profileResult.error, walletResult.error, activityResult.error, newsResult.error, professionResult.error, jobsResult.error, plotsResult.error, constructionResult.error, buildingResult.error, populationResult.error].some(Boolean);
  const wallets = walletResult.data ?? [];
  const wgc = wallets.find((wallet) => wallet.currency === "WGC")?.balance ?? 0;
  const gem = wallets.find((wallet) => wallet.currency === "GEM")?.balance ?? 0;
  const profession = professionResult.data?.find((item) => item.id === profile?.profession_id);
  const myJobs = (jobsResult.data ?? []).filter((job) => job.profession_id === profile?.profession_id);
  const staff = profile?.role === "admin" || profile?.role === "president";
  const xpProgress = Math.max(8, (Number(profile?.xp ?? 0) % 100));
  const activityIcon = (kind: string) => kind === "job" ? "⚒" : kind === "market" ? "🪙" : kind === "gather" ? "🪵" : kind === "craft" ? "⚒" : "✦";

  return <main className="citizen-dashboard">
    <nav className="citizen-topbar">
      <Link className="brand" href="/">✦ NETIZEN GAKURE</Link>
      <div className="topbar-player"><span className="topbar-avatar">{profile?.character_name?.slice(0, 1).toUpperCase() ?? "W"}</span><span><b>{profile?.character_name ?? "Warga"}</b><small>{profession?.name ?? "Warga baru"} · Lv. {profile?.level ?? 1}</small></span></div>
      <div className="topbar-actions"><Link href="/map">Masuk ke kota ↗</Link><SignOutButton /></div>
    </nav>

    <section className="dashboard-world-banner">
      <div className="banner-sky"><i className="banner-sun"/><i className="banner-cloud cloud-one"/><i className="banner-cloud cloud-two"/><div className="banner-mountain mountain-back"/><div className="banner-mountain mountain-front"/><div className="banner-town">⌂　⌂　⌂　⌂　⌂</div><div className="banner-road"/><div className="banner-player"><span>🧍</span><b>{profile?.character_name ?? "Penjelajah"}</b></div></div>
      <div className="banner-copy"><small>REPUBLIK NETIZEN GAKURE · KOTA KEMBANG</small><h1>Selamat datang,<br/><em>{profile?.character_name ?? "warga"}.</em></h1><p>Petualanganmu berlanjut. Pilih kegiatan, bangun rumah, dan bertemu warga lain.</p><div className="banner-xp"><span>LV. {profile?.level ?? 1}</span><i><b style={{ width: `${xpProgress}%` }}/></i><small>{fmt(profile?.xp ?? 0)} XP</small></div><Link className="game-primary-link" href="/map">Lanjutkan bermain <span>▶</span></Link></div>
      <div className="banner-status"><span className="status-pulse"/> DUNIA SIAP DIJELAJAHI</div>
    </section>

    <div className="dashboard-quick-stats">
      <article><span className="quick-stat-icon">♟</span><div><small>POPULASI NEGARA</small><b>{populationResult.data == null ? "—" : fmt(populationResult.data)}</b><em>Warga terdaftar</em></div></article>
      <article><span className="quick-stat-icon gold">◉</span><div><small>DOMPET WGC</small><b>{fmt(wgc)} <small>WGC</small></b><em>Untuk kebutuhan harian</em></div></article>
      <article><span className="quick-stat-icon blue">◇</span><div><small>DOMPET GEM</small><b>{fmt(gem)} <small>GEM</small></b><em>Mata uang khusus</em></div></article>
      <article><span className="quick-stat-icon green">⌂</span><div><small>LAHAN DIMILIKI</small><b>{plotsResult.data?.length ?? 0}</b><em>Wilayah tempat tinggal</em></div></article>
    </div>

    <div className="dashboard-game-layout">
      <aside className="game-sidebar">
        <small>MENU WARGA</small>
        <Link className="active" href="/dashboard"><span>◈</span> Ruang warga</Link>
        <Link href="/map"><span>▦</span> Kota Kembang</Link>
        <Link href="/friends"><span>♙</span> Teman warga</Link>
        <Link href="/market"><span>🎒</span> Tas & pasar</Link>
        <a href="#jobs"><span>⚒</span> Pekerjaan</a>
        <a href="#buildings"><span>⌂</span> Pembangunan</a>
        <a href="#news"><span>⚑</span> Pengumuman</a>
        {staff && <Link href="/admin"><span>⚙</span> Administrasi</Link>}
        <div className="sidebar-tip"><span>✧</span><b>Petualangan hari ini</b><small>Kunjungi kota untuk bekerja dan bertemu warga.</small><Link href="/map">Buka peta ↗</Link></div>
      </aside>

      <section className="dashboard-main-content">
        {errors && <div className="dashboard-notice">Sebagian data warga belum dimuat. Coba segarkan halaman setelah koneksi pulih.</div>}
        <section className="dashboard-profile-card">
          <div className="profile-medallion">{profile?.character_name?.slice(0, 1).toUpperCase() ?? "W"}</div>
          <div className="profile-summary"><small>KARTU WARGA</small><h2>{profile?.character_name ?? "Warga"}</h2><p>{profession?.name ?? "Belum memilih profesi"} · Bergabung {profile?.created_at ? new Date(profile.created_at).toLocaleDateString("id-ID") : "—"}</p><div className="profile-badges"><span>LEVEL {profile?.level ?? 1}</span><span>{fmt(profile?.xp ?? 0)} XP</span><span>{plotsResult.data?.length ?? 0} PETAK</span></div></div>
          <Link href="/friends" className="profile-social-link">Temukan kawan <span>↗</span></Link>
        </section>

        <section className="game-section-card" id="jobs">
          <div className="game-section-heading"><div><small>GUILD KOTA KEMBANG</small><h2>Pekerjaan warga</h2><p>Ambil tugas sesuai profesimu dan dapatkan WGC.</p></div><span className="section-emblem">⚒</span></div>
          {!profile?.profession_id ? <div className="profession-pick"><span>🧭</span><div><b>Pilih jalan profesimu</b><small>Profesi membuka pekerjaan dan hadiah harian.</small></div><ActionForm action={chooseProfession} button="Pilih profesi" activity="social"><select name="profession" required defaultValue=""><option value="" disabled>Pilih profesi</option>{professionResult.data?.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.description}</option>)}</select></ActionForm></div> : myJobs.length ? <div className="dashboard-job-grid">{myJobs.map((job) => <article className="dashboard-job-card" key={job.id}><div className="quest-rarity">TUGAS PROFESI <span>★</span></div><div className="job-card-main"><span className="job-emblem">⚒</span><div><h3>{job.name}</h3><p>Selesaikan tugas ini di distrik dan kumpulkan upahmu.</p></div></div><div className="quest-reward"><span>HADIAH</span><b>🟡 {fmt(job.reward_wgc)} WGC</b></div><ActionForm action={takeJob} button="Mulai bekerja" activity="work"><input type="hidden" name="job" value={job.id}/></ActionForm></article>)}</div> : <p className="game-empty-note">Belum ada tugas yang tersedia untuk profesi ini.</p>}
        </section>

        <section className="game-section-card" id="buildings">
          <div className="game-section-heading"><div><small>PEMBANGUNAN KOTA</small><h2>Rumah & bangunan</h2><p>Gunakan petak milikmu untuk mengembangkan lingkungan.</p></div><span className="section-emblem">⌂</span></div>
          {plotsResult.data?.length ? <div className="dashboard-plot-list">{plotsResult.data.map((plot) => <article className="dashboard-plot-card" key={plot.id}><div className="plot-card-heading"><span>▦</span><div><small>PETAK MILIKMU</small><b>{plot.plot_code}</b></div></div><div className="plot-build-options">{buildingResult.data?.map((building) => <ActionForm key={building.id} action={startConstruction} button={`Bangun ${building.name} · ${fmt(building.cost_wgc)} WGC`} activity="build"><input type="hidden" name="plot" value={plot.id}/><input type="hidden" name="building" value={building.id}/></ActionForm>)}</div></article>)}</div> : <div className="game-empty-note">Klaim lahan dan rumah gratis dari peta kota untuk mulai membangun. <Link href="/map">Buka peta ↗</Link></div>}
          {constructionResult.data?.map((building) => <article className="construction-status-card" key={building.id}><span className={building.status === "building" ? "construction-hammer" : "construction-check"}>{building.status === "building" ? "⚒" : "✓"}</span><div><b>{building.status === "building" ? "Pembangunan berlangsung" : "Bangunan selesai"}</b><small>Perkiraan selesai {new Date(building.completes_at).toLocaleString("id-ID")}</small></div>{building.status === "building" && <ActionForm action={finishConstruction} button="Periksa bangunan" activity="build"><input type="hidden" name="construction" value={building.id}/></ActionForm>}</article>)}
        </section>

        <section className="dashboard-bottom-grid">
          <article className="game-section-card" id="wallet"><div className="game-section-heading compact"><div><small>DOMPET NEGARA</small><h2>Riwayat transaksi</h2></div><span className="section-emblem">◉</span></div><Ledger owner={user.id}/></article>
          <article className="game-section-card" id="news"><div className="game-section-heading compact"><div><small>WARTA KOTA</small><h2>Pengumuman</h2></div><span className="section-emblem">⚑</span></div>{newsResult.data?.length ? newsResult.data.map((news) => <div className="dashboard-news-card" key={news.id}><small>{new Date(news.created_at).toLocaleDateString("id-ID")}</small><b>{news.title}</b><p>{news.body}</p></div>) : <p className="game-empty-note">Belum ada pengumuman negara.</p>}</article>
        </section>
        <section className="game-section-card dashboard-activity-card"><div className="game-section-heading compact"><div><small>JURNAL PETUALANGAN</small><h2>Aktivitas terakhir</h2></div><Link href="/market">Buka tas ↗</Link></div>{activityResult.data?.length ? <div className="dashboard-activity-list">{activityResult.data.map((activity) => <article key={activity.id}><span>{activityIcon(activity.kind ?? "")}</span><div><p>{activity.message}</p><time>{new Date(activity.created_at).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" })}</time></div></article>)}</div> : <p className="game-empty-note">Jurnal akan mencatat kegiatanmu di kota.</p>}</section>
      </section>
    </div>
    <footer className="dashboard-game-footer"><span>✦ Netizen Gakure · Dunia milik warga</span><Link href="/map">Kembali bermain ↗</Link></footer>
  </main>;
}

async function Ledger({ owner }: { owner: string }) {
  const supabase = await createClient();
  const { data, error } = await supabase.from("wallet_ledger").select("currency,amount,reason,created_at").eq("owner_id", owner).order("created_at", { ascending: false }).limit(8);
  if (error) return <p className="game-empty-note">Riwayat transaksi belum tersedia.</p>;
  return data?.length ? <div className="dashboard-ledger">{data.map((item, index) => <article key={`${item.created_at}-${index}`}><span>{item.amount >= 0 ? "↗" : "↘"}</span><div><b className={item.amount >= 0 ? "ledger-positive" : "ledger-negative"}>{item.amount > 0 ? "+" : ""}{fmt(item.amount)} {item.currency}</b><small>{item.reason.replaceAll("_", " ")}</small></div><time>{new Date(item.created_at).toLocaleDateString("id-ID")}</time></article>)}</div> : <p className="game-empty-note">Dompetmu belum memiliki transaksi.</p>;
}
