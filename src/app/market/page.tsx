import Link from "next/link";
import { redirect } from "next/navigation";
import { ActionForm } from "@/components/ActionForm";
import { buyMarketItem, buyPlayerMarketListing, cancelPlayerMarketListing, craftInventoryItem, createPlayerMarketListing, gatherWorldMaterial, sellMarketItem, useInventoryItem } from "@/app/actions";
import { createClient } from "@/lib/supabase/server";
import { hasSupabaseConfig } from "@/lib/supabase/config";

export const dynamic = "force-dynamic";

const categoryName: Record<string,string> = { consumable:"Kebutuhan", seed:"Benih", material:"Bahan", decor:"Dekorasi" };
const fmt=(value:number|string)=>Number(value).toLocaleString("id-ID");

export default async function MarketPage() {
  if (!hasSupabaseConfig) return <main className="market-page"><h1>Pasar Kota Kembang</h1><p>Pasar akan tersedia setelah koneksi permainan siap.</p><Link href="/map">Kembali ke dunia</Link></main>;
  const supabase=await createClient();
  const {data:{user}}=await supabase.auth.getUser();
  if(!user) redirect("/login");
  const [catalog,inventory,wallet,vitals,profile,recipes,ingredients,listings,activity]=await Promise.all([
    supabase.from("item_catalog").select("id,slug,name,description,category,buy_price,sell_price,icon,usable").eq("active",true).order("category").order("buy_price"),
    supabase.from("inventory").select("item_id,quantity,item_catalog(id,name,description,category,buy_price,sell_price,icon,usable)").eq("owner_id",user.id).gt("quantity",0),
    supabase.from("wallets").select("balance").eq("owner_id",user.id).eq("currency","WGC").maybeSingle(),
    supabase.from("player_vitals").select("energy,hunger,health").eq("owner_id",user.id).maybeSingle(),
    supabase.from("profiles").select("character_name").eq("id",user.id).maybeSingle(),
    supabase.from("craft_recipes").select("output_item_id,output_quantity").eq("active",true),
    supabase.from("craft_recipe_ingredients").select("output_item_id,item_id,quantity"),
    supabase.from("player_market_listings").select("id,seller_id,item_id,quantity,unit_price,status,created_at,item_catalog(id,name,icon)").or(`status.eq.active,seller_id.eq.${user.id}`).order("created_at",{ascending:false}).limit(60),
    supabase.from("activities").select("id,kind,message,created_at").eq("owner_id",user.id).in("kind",["market","item","gather","craft"]).order("created_at",{ascending:false}).limit(20),
  ]);
  const sellerIds=Array.from(new Set((listings.data??[]).map((listing)=>listing.seller_id)));
  const sellerNamesResult=sellerIds.length?await supabase.from("market_seller_names").select("id,character_name").in("id",sellerIds):{data:[]};
  const sellerNames=new Map((sellerNamesResult.data??[]).map((seller)=>[seller.id,seller.character_name]));
  const owned=new Map((inventory.data??[]).map((entry)=>[entry.item_id,entry]));
  const vitalsData=vitals.data??{energy:100,hunger:100,health:100};
  return <main className="market-page">
    <header className="market-header"><Link href="/map" className="market-back">← Kembali ke kota</Link><div><small>PASAR WARGA · KOTA KEMBANG</small><h1>Perbekalan & barang</h1><p>Hai {profile.data?.character_name??"Warga"}, kumpulkan barang, gunakan, buat, atau jual kembali.</p></div><div className="market-wallet">🟡 {fmt(wallet.data?.balance??0)} <b>WGC</b></div></header>
    {(catalog.error||inventory.error||vitals.error||recipes.error||ingredients.error||listings.error)&&<div className="market-schema-notice"><b>Pasar atau bengkel sedang disiapkan.</b><span>Pastikan koneksi pasar warga dan data inventaris tersedia.</span></div>}
    <section className="vitals-row" aria-label="Kondisi karakter">
      {([ ["Tenaga",vitalsData.energy,"⚡"],["Kenyang",vitalsData.hunger,"🍲"],["Kesehatan",vitalsData.health,"💚"] ] as [string,number,string][]).map(([label,value,icon])=><article key={label}><span>{icon}</span><div><small>{label}</small><b>{value}%</b><i><i style={{width:`${value}%`}}/></i></div></article>)}
    </section>
    <section className="gather-card"><div><small>JELAJAHI · KUMPULKAN · BAWA PULANG</small><h2>Bahan alam menunggu</h2><p>Kumpulkan kayu dan batu dari titik sumber di peta. Setiap bahan membuatmu sedikit lelah.</p></div><div className="gather-actions"><ActionForm action={gatherWorldMaterial} button="Kumpulkan kayu" activity="gather"><input type="hidden" name="material" value="kayu-pinus"/></ActionForm><ActionForm action={gatherWorldMaterial} button="Kumpulkan batu" activity="gather"><input type="hidden" name="material" value="batu-sungai"/></ActionForm></div></section>
    <section className="market-section"><div className="market-section-heading"><div><small>BARANG PILIHAN</small><h2>Belanja di pasar</h2></div><span>Harga tetap · dibayar dengan WGC</span></div>
      <div className="market-grid">{(catalog.data??[]).map((item)=>{const quantity=owned.get(item.id)?.quantity??0;const recipe=recipes.data?.find((row)=>row.output_item_id===item.id);const needs=(ingredients.data??[]).filter((row)=>row.output_item_id===item.id);return <article className="market-item" key={item.id}><div className="market-item-icon">{item.icon}</div><div className="market-item-copy"><small>{categoryName[item.category]??item.category}</small><h3>{item.name}</h3><p>{item.description}</p><span>Di tas: {quantity}</span></div><div className="market-item-buy"><b>{fmt(item.buy_price)} <small>WGC</small></b><ActionForm action={buyMarketItem} button="Beli" activity="trade"><input type="hidden" name="item" value={item.id}/><input type="number" name="quantity" min="1" max="20" defaultValue="1" aria-label={`Jumlah ${item.name}`}/></ActionForm>{recipe&&<ActionForm action={craftInventoryItem} button="Rakit" activity="craft"><input type="hidden" name="item" value={item.id}/><small className="recipe-cost">{needs.map((need)=>{const material=catalog.data?.find((candidate)=>candidate.id===need.item_id);return `${need.quantity} ${material?.icon??"📦"}`}).join(" + ")}</small></ActionForm>}</div></article>})}</div>
    </section>
    <section className="market-section inventory-section"><div className="market-section-heading"><div><small>BARANG MILIKMU</small><h2>Tas warga</h2></div><span>{inventory.data?.length??0} jenis barang</span></div>
      {inventory.data?.length ? (
        <div className="inventory-grid">
          {inventory.data.map((entry) => {
            const item = Array.isArray(entry.item_catalog) ? entry.item_catalog[0] : entry.item_catalog;
            if (!item) return null;
            return <article className="inventory-item" key={entry.item_id}>
              <span className="market-item-icon">{item.icon}</span>
              <div className="inventory-copy"><h3>{item.name}</h3><small>{entry.quantity} buah · nilai jual {fmt(item.sell_price)} WGC/buah</small></div>
              <div className="inventory-actions">
                {item.usable && <ActionForm action={useInventoryItem} button="Gunakan" activity="use"><input type="hidden" name="item" value={entry.item_id}/></ActionForm>}
                <ActionForm action={sellMarketItem} button="Jual" activity="trade">
                  <input type="hidden" name="item" value={entry.item_id}/>
                  <input type="number" name="quantity" min="1" max={Math.min(99, entry.quantity)} defaultValue="1" aria-label={`Jumlah ${item.name} untuk dijual`}/>
                </ActionForm>
                <details className="listing-create">
                  <summary>Lapak</summary>
                  <ActionForm action={createPlayerMarketListing} button="Pasang" activity="trade">
                    <input type="hidden" name="item" value={entry.item_id}/>
                    <input type="number" name="quantity" min="1" max={Math.min(99, entry.quantity)} defaultValue="1" aria-label={`Jumlah ${item.name} di lapak`}/>
                    <input type="number" name="unit_price" min="1" max="1000000" defaultValue={Math.max(1, item.sell_price)} aria-label={`Harga ${item.name} per buah dalam WGC`}/>
                  </ActionForm>
                </details>
              </div>
            </article>;
          })}
        </div>
      ) : <div className="market-empty"><span>🎒</span><b>Tasmu masih kosong</b><p>Ambil bingkisan warga baru di pasar dan mulailah petualangan.</p></div>}
    </section>
    <section className="market-section inventory-section"><div className="market-section-heading"><div><small>EKONOMI ANTARWARGA</small><h2>Lapak warga</h2></div><span>Barang ditahan aman sampai dibeli atau ditarik</span></div>
      {listings.data?.length?<div className="inventory-grid">{listings.data.map((listing)=>{const item=Array.isArray(listing.item_catalog)?listing.item_catalog[0]:listing.item_catalog;if(!item)return null;const own=listing.seller_id===user.id;return <article className="inventory-item" key={listing.id}><span className="market-item-icon">{item.icon}</span><div className="inventory-copy"><h3>{item.name} · {listing.quantity} buah</h3><small>{fmt(listing.unit_price)} WGC/buah · lapak {sellerNames.get(listing.seller_id)??"Warga"}</small></div><div className="inventory-actions">{listing.status==="active"?(own?<ActionForm action={cancelPlayerMarketListing} button="Tarik lapak" activity="trade"><input type="hidden" name="listing" value={listing.id}/></ActionForm>:<ActionForm action={buyPlayerMarketListing} button={`Beli · ${fmt(listing.unit_price*listing.quantity)} WGC`} activity="trade"><input type="hidden" name="listing" value={listing.id}/></ActionForm>):<span className="listing-status">{listing.status==="sold"?"Terjual":"Ditarik"}</span>}</div></article>})}</div>:<div className="market-empty"><span>🤝</span><b>Belum ada lapak warga</b><p>Pasang barang dari tasmu; warga lain dapat membelinya dengan WGC.</p></div>}
    </section>
    <section className="market-section inventory-section"><div className="market-section-heading"><div><small>CATATAN PERJALANAN</small><h2>Aktivitas terakhir</h2></div><span>{activity.data?.length??0} aktivitas terbaru</span></div>
      {activity.data?.length?<div className="activity-list">{activity.data.map((entry)=>{const icon=entry.kind==="gather"?"🪵":entry.kind==="craft"?"🛠️":entry.kind==="item"?"🎒":"🤝";const time=new Date(entry.created_at).toLocaleString("id-ID",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Jakarta"});return <article key={entry.id}><span>{icon}</span><div><p>{entry.message}</p><time dateTime={entry.created_at}>{time}</time></div></article>})}</div>:<div className="market-empty"><span>📜</span><b>Belum ada aktivitas</b><p>Transaksi dan kegiatanmu di pasar akan tercatat di sini.</p></div>}
    </section>
    <footer className="market-footer"><span>Transaksi dan resep divalidasi di server; hasil rakitan masuk ke tas warga.</span><Link href="/dashboard">Profil & dompet →</Link></footer>
  </main>;
}
