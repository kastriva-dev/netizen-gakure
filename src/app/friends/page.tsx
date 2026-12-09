import Link from "next/link";
import { redirect } from "next/navigation";
import { ActionForm } from "@/components/ActionForm";
import { CitizenSearch } from "@/components/CitizenSearch";
import { removeFriend, respondFriendRequest } from "@/app/actions";
import { createClient } from "@/lib/supabase/server";
import { hasSupabaseConfig } from "@/lib/supabase/config";

export const dynamic = "force-dynamic";

export default async function FriendsPage() {
  if (!hasSupabaseConfig) return <main className="friends-page"><h1>Warga & teman</h1><p>Daftar teman tersedia setelah koneksi Supabase siap.</p><Link href="/map">Kembali ke dunia</Link></main>;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: relationships, error } = await supabase.from("player_friendships")
    .select("id,requester_id,addressee_id,status,created_at")
    .or(`requester_id.eq.${user.id},addressee_id.eq.${user.id}`)
    .order("created_at", { ascending: false });
  const rows = relationships ?? [];
  const citizenIds = Array.from(new Set(rows.flatMap((row) => [row.requester_id, row.addressee_id])));
  const namesResult = citizenIds.length
    ? await supabase.from("friend_visible_names").select("id,character_name").in("id", citizenIds)
    : { data: [] };
  const names = new Map((namesResult.data ?? []).map((citizen) => [citizen.id, citizen.character_name]));
  const incoming = rows.filter((row) => row.status === "pending" && row.addressee_id === user.id);
  const outgoing = rows.filter((row) => row.status === "pending" && row.requester_id === user.id);
  const friends = rows.filter((row) => row.status === "accepted");
  const otherId = (row: (typeof rows)[number]) => row.requester_id === user.id ? row.addressee_id : row.requester_id;

  return <main className="friends-page">
    <header className="friends-header">
      <Link href="/map">← Kembali ke kota</Link>
      <div><small>WARGA NETIZEN GAKURE</small><h1>Teman seperjalanan</h1><p>Tambah teman, terima permintaan, dan bangun komunitasmu di Kota Kembang.</p></div>
      <Link className="friends-dashboard-link" href="/dashboard">Dashboard ↗</Link>
    </header>
    {error && <div className="market-schema-notice"><b>Daftar teman belum dapat dimuat.</b><span>Hubungkan kembali Supabase lalu muat ulang halaman.</span></div>}
    <CitizenSearch />
    <section className="friends-panel"><small>MENUNGGU JAWABANMU</small><h2>Permintaan masuk <span>{incoming.length}</span></h2>
      {incoming.length ? incoming.map((row) => <article className="friend-row" key={row.id}>
        <span className="friend-avatar">{(names.get(row.requester_id) ?? "W").slice(0, 1).toUpperCase()}</span><b>{names.get(row.requester_id) ?? "Warga"}</b>
        <div className="friend-actions">
          <ActionForm action={respondFriendRequest} button="Terima" activity="social"><input type="hidden" name="friendship" value={row.id}/><input type="hidden" name="accept" value="true"/></ActionForm>
          <ActionForm action={respondFriendRequest} button="Tolak" activity="social"><input type="hidden" name="friendship" value={row.id}/><input type="hidden" name="accept" value="false"/></ActionForm>
        </div>
      </article>) : <p className="friends-empty">Belum ada permintaan pertemanan baru.</p>}
    </section>
    <section className="friends-panel"><small>TERKIRIM DARI AKUNMU</small><h2>Menunggu konfirmasi <span>{outgoing.length}</span></h2>
      {outgoing.length ? outgoing.map((row) => <article className="friend-row" key={row.id}>
        <span className="friend-avatar">{(names.get(row.addressee_id) ?? "W").slice(0, 1).toUpperCase()}</span><b>{names.get(row.addressee_id) ?? "Warga"}</b><span className="friend-pending">Menunggu jawaban</span>
      </article>) : <p className="friends-empty">Belum ada permintaan yang menunggu.</p>}
    </section>
    <section className="friends-panel"><small>KOMUNITASMU</small><h2>Daftar teman <span>{friends.length}</span></h2>
      {friends.length ? friends.map((row) => <article className="friend-row" key={row.id}>
        <span className="friend-avatar">{(names.get(otherId(row)) ?? "W").slice(0, 1).toUpperCase()}</span><b>{names.get(otherId(row)) ?? "Warga"}</b>
        <ActionForm action={removeFriend} button="Hapus" activity="social"><input type="hidden" name="friendship" value={row.id}/></ActionForm>
      </article>) : <p className="friends-empty">Teman yang menerima permintaanmu akan muncul di sini.</p>}
    </section>
  </main>;
}
