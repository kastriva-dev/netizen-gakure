// NPC warga Lembah Awal: definisi, rute rutinitas, dan pembaruan per frame.
// Setiap NPC punya nama, peran, appearance sendiri, dan dialog sederhana.

import type * as PhaserNS from "phaser";
import { Appearance } from "./appearance";
import { applyPoseTexture, applyStandTexture, ensureCharacterTextures } from "./character";
import { WorldLayout } from "./layout";
import { Direction, directionFromDelta } from "./types";

export interface NpcWaypoint { x: number; y: number; wait: number; pose?: "sit" | "work" }

export interface NpcDef {
  id: string;
  name: string;
  role: string;
  appearance: Appearance;
  speed: number;
  waypoints: NpcWaypoint[];
  lines: string[];
}

export interface NpcPublicInfo { id: string; name: string; role: string; line: string }

interface NpcActor {
  def: NpcDef;
  sprite: PhaserNS.GameObjects.Image;
  label: PhaserNS.GameObjects.Text;
  gx: number;
  gy: number;
  target: number;
  waiting: number;
  direction: Direction;
  walkClock: number;
  lineIndex: number;
  bubble: PhaserNS.GameObjects.Text | null;
  bubbleTimer: number;
}

export function createNpcDefs(layout: WorldLayout): NpcDef[] {
  const poi = (kind: string) => layout.pois.find((p) => p.kind === kind) ?? { x: layout.columns / 2, y: layout.rows / 2 };
  const balai = poi("balai"); const pasar = poi("market"); const taman = poi("taman");
  const kebun = poi("farm"); const klinik = poi("klinik"); const posPoi = poi("pos");
  const toko = poi("toko"); const bengkel = poi("workshop"); const lapangan = poi("lapangan");
  const sungai = poi("river"); const hutan = poi("forest");
  const benchA = layout.benches[0] ?? { x: taman.x, y: taman.y };
  const benchB = layout.benches[2] ?? { x: lapangan.x, y: lapangan.y };

  return [
    {
      id: "rani", name: "Rani", role: "Pedagang pasar",
      appearance: { skin: 1, hairStyle: 3, hairColor: 0, outfitColor: 4, outfitStyle: 1, accessory: 3, shoes: 0 },
      speed: 2.2,
      waypoints: [
        { x: pasar.x - 1, y: pasar.y + 1, wait: 5200, pose: "work" },
        { x: lapangan.x + 1, y: lapangan.y - 1, wait: 2600 },
        { x: toko.x, y: toko.y + 1, wait: 3200 },
      ],
      lines: [
        "Selamat datang di Pasar Warga! Hasil kebunmu bisa dijajakan di sini.",
        "Harga sayur lagi bagus, jangan lupa mampir ke Kebun Rakyat.",
        "Kalau mau buka lapak, siapkan barang terbaikmu.",
      ],
    },
    {
      id: "bimo", name: "Bimo", role: "Petani",
      appearance: { skin: 2, hairStyle: 0, hairColor: 1, outfitColor: 0, outfitStyle: 0, accessory: 1, shoes: 1 },
      speed: 2,
      waypoints: [
        { x: kebun.x, y: kebun.y, wait: 6000, pose: "work" },
        { x: sungai.x - 1, y: sungai.y, wait: 2400 },
        { x: pasar.x + 1, y: pasar.y + 1, wait: 2800 },
      ],
      lines: [
        "Kebun Rakyat terbuka untuk semua warga. Tanam, tunggu tumbuh, lalu panen.",
        "Tanah dekat sungai itu subur, tanaman cepat besar.",
        "Kerja keras di kebun membuat dapur negara aman.",
      ],
    },
    {
      id: "sari", name: "Sari", role: "Guru",
      appearance: { skin: 0, hairStyle: 2, hairColor: 0, outfitColor: 3, outfitStyle: 1, accessory: 2, shoes: 2 },
      speed: 2.1,
      waypoints: [
        { x: balai.x + 1, y: balai.y + 1, wait: 4200 },
        { x: taman.x + 1, y: taman.y, wait: 3000 },
        { x: benchA.x, y: benchA.y, wait: 5200, pose: "sit" },
      ],
      lines: [
        "Republik ini dibangun oleh warganya, satu keahlian demi satu keahlian.",
        "Papan pengumuman di dekat balai memuat kabar negara terbaru.",
        "Istirahat di taman itu penting, jangan bekerja terus-menerus.",
      ],
    },
    {
      id: "darto", name: "Pak Darto", role: "Penjaga keamanan",
      appearance: { skin: 2, hairStyle: 0, hairColor: 3, outfitColor: 5, outfitStyle: 1, accessory: 1, shoes: 0 },
      speed: 2.4,
      waypoints: [
        { x: posPoi.x, y: posPoi.y + 1, wait: 4600 },
        { x: balai.x - 1, y: balai.y + 1, wait: 2400 },
        { x: lapangan.x, y: lapangan.y + 1, wait: 2200 },
        { x: pasar.x, y: pasar.y - 1, wait: 2400 },
      ],
      lines: [
        "Situasi Lembah Awal aman. Laporkan hal janggal ke pos keamanan.",
        "Malam hari lampu jalan menyala, jalan utama tetap terang.",
        "Jaga barangmu, jaga juga tetanggamu.",
      ],
    },
    {
      id: "nala", name: "Nala", role: "Dokter",
      appearance: { skin: 1, hairStyle: 3, hairColor: 5, outfitColor: 5, outfitStyle: 1, accessory: 0, shoes: 2 },
      speed: 2.2,
      waypoints: [
        { x: klinik.x, y: klinik.y + 1, wait: 5400, pose: "work" },
        { x: lapangan.x - 1, y: lapangan.y, wait: 2600 },
        { x: taman.x, y: taman.y + 1, wait: 2400 },
      ],
      lines: [
        "Klinik Sehat siaga setiap hari. Jangan tunggu sakit untuk mampir.",
        "Berjalan keliling desa itu olahraga terbaik.",
        "Cuci tangan sebelum makan, ya.",
      ],
    },
    {
      id: "eko", name: "Eko", role: "Pengumpul",
      appearance: { skin: 3, hairStyle: 1, hairColor: 2, outfitColor: 2, outfitStyle: 0, accessory: 0, shoes: 1 },
      speed: 2.6,
      waypoints: [
        { x: hutan.x, y: hutan.y + 1, wait: 4600, pose: "work" },
        { x: sungai.x - 1, y: sungai.y + 1, wait: 3000, pose: "work" },
        { x: bengkel.x, y: bengkel.y + 1, wait: 2800 },
      ],
      lines: [
        "Kayu dan bahan alam kutukut dari rumpun pohon di barat.",
        "Sungai memberi banyak berkah, jangan dikotori.",
        "Bengkel selalu menunggu kiriman bahan dariku.",
      ],
    },
    {
      id: "ayu", name: "Mbak Ayu", role: "Pemilik toko",
      appearance: { skin: 0, hairStyle: 1, hairColor: 4, outfitColor: 1, outfitStyle: 1, accessory: 3, shoes: 0 },
      speed: 2.1,
      waypoints: [
        { x: toko.x, y: toko.y + 1, wait: 5600, pose: "work" },
        { x: pasar.x, y: pasar.y + 1, wait: 3200 },
      ],
      lines: [
        "Toko Kelontong menyediakan kebutuhan harian warga.",
        "Barang daganganku selalu segar dari kebun warga.",
      ],
    },
    {
      id: "rizal", name: "Rizal", role: "Warga santai",
      appearance: { skin: 1, hairStyle: 0, hairColor: 2, outfitColor: 4, outfitStyle: 0, accessory: 2, shoes: 2 },
      speed: 1.8,
      waypoints: [
        { x: benchB.x, y: benchB.y, wait: 7000, pose: "sit" },
        { x: lapangan.x + 1, y: lapangan.y + 1, wait: 2600 },
        { x: taman.x - 1, y: taman.y, wait: 3400 },
      ],
      lines: [
        "Sore terbaik di Lembah Awal itu duduk di lapangan sambil melihat sungai.",
        "Kenalkan, aku Rizal. Selamat bergabung di republik!",
        "Coba sapa warga lain, semuanya ramah di sini.",
      ],
    },
  ];
}

export class NpcManager {
  private actors: NpcActor[] = [];

  constructor(
    Phaser: typeof PhaserNS,
    private scene: PhaserNS.Scene,
    private layout: WorldLayout,
    defs: NpcDef[],
  ) {
    for (const def of defs) {
      ensureCharacterTextures(Phaser, scene, `npc-${def.id}`, def.appearance);
      const start = def.waypoints[0];
      const point = layout.pointAt(start.x, start.y);
      const sprite = scene.add.image(point.x, point.y, "").setOrigin(0.5, 0.86).setDepth(point.y + 15);
      applyStandTexture(sprite, `npc-${def.id}`, "down", 0);
      const label = scene.add.text(point.x, point.y - 46, def.name, {
        fontFamily: "Arial", fontSize: "9px", color: "#f4f0e5",
        backgroundColor: "#536d68cc", padding: { x: 5, y: 2 },
      }).setOrigin(0.5, 1).setDepth(point.y + 17);
      this.actors.push({
        def, sprite, label, gx: start.x, gy: start.y, target: 1,
        waiting: start.wait / 2, direction: "down", walkClock: 0, lineIndex: 0,
        bubble: null, bubbleTimer: 0,
      });
    }
  }

  update(delta: number) {
    for (const actor of this.actors) {
      if (actor.bubbleTimer > 0) {
        actor.bubbleTimer -= delta;
        if (actor.bubbleTimer <= 0 && actor.bubble) {
          actor.bubble.destroy(); actor.bubble = null;
        }
      }
      const waypoint = actor.def.waypoints[actor.target];
      if (actor.waiting > 0) {
        actor.waiting -= delta;
        // Pose diam: duduk / bekerja sesuai waypoint.
        if (waypoint.pose === "sit") applyPoseTexture(actor.sprite, `npc-${actor.def.id}`, "sit", actor.direction);
        else if (waypoint.pose === "work") {
          applyPoseTexture(actor.sprite, `npc-${actor.def.id}`, "work", actor.direction, Math.floor(actor.walkClock / 420) % 2);
          actor.walkClock += delta;
        } else applyStandTexture(actor.sprite, `npc-${actor.def.id}`, actor.direction, 0);
      } else {
        const dx = waypoint.x - actor.gx;
        const dy = waypoint.y - actor.gy;
        const distance = Math.hypot(dx, dy);
        if (distance < 0.06) {
          actor.waiting = waypoint.wait;
          actor.gx = waypoint.x; actor.gy = waypoint.y;
          actor.target = (actor.target + 1) % actor.def.waypoints.length;
        } else {
          const step = Math.min(distance, (actor.def.speed * Math.min(delta, 50)) / 1000);
          actor.gx += (dx / distance) * step;
          actor.gy += (dy / distance) * step;
          actor.direction = directionFromDelta(dx, dy);
          actor.walkClock += delta;
          applyStandTexture(actor.sprite, `npc-${actor.def.id}`, actor.direction, 1 + (Math.floor(actor.walkClock / 170) % 2));
        }
      }
      const point = this.layout.pointAt(actor.gx, actor.gy);
      actor.sprite.setPosition(point.x, point.y).setDepth(point.y + 15);
      actor.label.setPosition(point.x, point.y - 46).setDepth(point.y + 17);
      if (actor.bubble) actor.bubble.setPosition(point.x, point.y - 62).setDepth(point.y + 20);
    }
  }

  /** NPC terdekat dalam radius interaksi (satuan tile), atau null. */
  nearest(gx: number, gy: number, radius: number): NpcPublicInfo | null {
    let best: NpcActor | null = null;
    let bestDistance = radius;
    for (const actor of this.actors) {
      const distance = Math.hypot(actor.gx - gx, actor.gy - gy);
      if (distance < bestDistance) { best = actor; bestDistance = distance; }
    }
    if (!best) return null;
    const line = best.def.lines[best.lineIndex % best.def.lines.length];
    best.lineIndex += 1;
    return { id: best.def.id, name: best.def.name, role: best.def.role, line };
  }

  /** Gelembung dialog singkat di atas NPC. */
  showBubble(id: string, text: string) {
    const actor = this.actors.find((a) => a.def.id === id);
    if (!actor) return;
    actor.bubble?.destroy();
    const point = this.layout.pointAt(actor.gx, actor.gy);
    const short = text.length > 42 ? text.slice(0, 41) + "…" : text;
    actor.bubble = this.scene.add.text(point.x, point.y - 62, short, {
      fontFamily: "Arial", fontSize: "9px", color: "#332911",
      backgroundColor: "#fff9e9", padding: { x: 6, y: 4 }, wordWrap: { width: 150 },
    }).setOrigin(0.5, 1).setDepth(point.y + 20);
    actor.bubbleTimer = 2600;
  }

  destroy() {
    for (const actor of this.actors) {
      actor.sprite.destroy(); actor.label.destroy(); actor.bubble?.destroy();
    }
    this.actors = [];
  }
}
