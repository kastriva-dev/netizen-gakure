"use client";

import { useActionState } from "react";
import { ActionForm } from "@/components/ActionForm";
import { requestFriend, searchCitizens } from "@/app/actions";

export function CitizenSearch() {
  const [state, search, pending] = useActionState(searchCitizens, { results: [] });
  return <section className="friends-panel">
    <small>CARI KAWAN BARU</small>
    <h2>Temukan warga</h2>
    <p>Cari berdasarkan awal nama karakter. Pencarian hanya menampilkan nama dan karakter yang cocok.</p>
    <form action={search} className="citizen-search-form">
      <input name="query" minLength={3} maxLength={24} required placeholder="Ketik minimal 3 huruf nama" aria-label="Cari nama warga" />
      <button className="btn" disabled={pending}>{pending ? "Mencari…" : "Cari warga"}</button>
    </form>
    {state.error && <p className="error" role="alert">{state.error}</p>}
    {state.results?.map((citizen) => <article className="friend-row" key={citizen.id}>
      <span className="friend-avatar">{citizen.character_name.slice(0, 1).toUpperCase()}</span>
      <b>{citizen.character_name}</b>
      <ActionForm action={requestFriend} button="Tambah teman" activity="social"><input type="hidden" name="target" value={citizen.id} /></ActionForm>
    </article>)}
    {state.results?.length === 0 && !state.error && <p className="friends-empty">Cari warga untuk mengirim permintaan pertemanan.</p>}
  </section>;
}
