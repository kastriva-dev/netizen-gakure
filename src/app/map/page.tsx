import Link from "next/link";
import { WorldMap } from "@/components/WorldMap";
import { hasSupabaseConfig } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function MapPage() {
  if (!hasSupabaseConfig) {
    return <main className="world-fallback"><Link className="world-brand" href="/"><span className="brand-mark" aria-hidden="true"/><span>NETIZEN <b>GAKURE</b></span></Link><section className="world-empty"><span>⌂</span><h1>Hubungkan Supabase</h1><p>Konfigurasikan environment dan terapkan migrasi untuk membuka dunia Netizen Gakure.</p><Link href="/login">Kembali ke halaman utama</Link></section></main>;
  }

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const [districtResult, plotResult, buildingResult, constructionResult, typeResult, populationResult, announcementResult] = await Promise.all([
    supabase.from("districts").select("id,name,description").order("name"),
    supabase.from("plots").select("id,plot_code,grid_x,grid_y,owner_id,district_id").order("grid_x").order("grid_y"),
    supabase.from("buildings").select("id,plot_id,building_type_id,owner_id"),
    supabase.from("constructions").select("id,plot_id,building_type_id,owner_id,status,started_at,completes_at"),
    supabase.from("building_types").select("id,slug,name,cost_wgc,cost_gem").order("cost_wgc"),
    supabase.rpc("population_count"),
    supabase.from("announcements").select("title,body").eq("published", true).order("created_at", { ascending: false }).limit(1).maybeSingle(),
  ]);

  const [profileResult, walletResult, claimResult] = user ? await Promise.all([
    supabase.from("profiles").select("id,character_name,level,profession_id").eq("id", user.id).maybeSingle(),
    supabase.from("wallets").select("currency,balance").eq("owner_id", user.id),
    supabase.from("starter_claims").select("plot_id").eq("user_id", user.id).maybeSingle(),
  ]) : [{ data: null }, { data: [] }, { data: null }];
  const professionId = profileResult.data?.profession_id;
  const professionResult = professionId ? await supabase.from("professions").select("name,slug").eq("id", professionId).maybeSingle() : { data: null };
  const jobsResult = professionId ? await supabase.from("jobs").select("id,name,reward_wgc,cooldown_seconds").eq("profession_id", professionId).eq("active", true) : { data: [] };
  const [decorInventoryResult,placedDecorResult] = user ? await Promise.all([
    supabase.from("inventory").select("item_id,quantity,item_catalog(id,slug,name,icon,category)").eq("owner_id",user.id).gt("quantity",0),
    supabase.from("home_decorations").select("id,plot_id,item_id,slot,item_catalog(id,slug,name,icon)").eq("owner_id",user.id),
  ]) : [{data:[]},{data:[]}];
  const decorInventory=(decorInventoryResult.data??[]).flatMap((entry)=>{
    const item=Array.isArray(entry.item_catalog)?entry.item_catalog[0]:entry.item_catalog;
    return item?.category==="decor"?[{id:entry.item_id,slug:item.slug,name:item.name,icon:item.icon,quantity:entry.quantity}]:[];
  });
  const placedDecorations=(placedDecorResult.data??[]).flatMap((entry)=>{
    const item=Array.isArray(entry.item_catalog)?entry.item_catalog[0]:entry.item_catalog;
    return item?[{id:entry.id,plot_id:entry.plot_id,item_id:entry.item_id,slot:entry.slot,slug:item.slug,name:item.name,icon:item.icon}]:[];
  });

  return <WorldMap
    districts={districtResult.data ?? []}
    plots={plotResult.data ?? []}
    buildings={buildingResult.data ?? []}
    constructions={constructionResult.data ?? []}
    buildingTypes={typeResult.data ?? []}
    population={typeof populationResult.data === "number" ? populationResult.data : null}
    profile={profileResult.data}
    professionName={professionResult.data?.name ?? null}
    professionSlug={professionResult.data?.slug ?? null}
    jobs={jobsResult.data ?? []}
    wallets={walletResult.data ?? []}
    claimedPlotId={claimResult.data?.plot_id ?? null}
    announcement={announcementResult.data}
    decorInventory={decorInventory}
    placedDecorations={placedDecorations}
  />;
}
