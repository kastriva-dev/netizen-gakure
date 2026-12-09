// Tipe bersama untuk dunia game Netizen Gakure.
// Modul ini murni tipe dan konstanta — aman diimpor dari mana saja (SSR maupun browser).

export type Plot = {
  id: string;
  plot_code: string;
  grid_x: number;
  grid_y: number;
  owner_id: string | null;
  district_id: string;
};

export type Building = { plot_id: string; building_type_id: string; owner_id: string };
export type BuildingType = { id: string; slug: string; name: string };
export type HomeDecorItem = { id: string; slug: string; name: string; icon: string; quantity: number };
export type PlacedHomeDecoration = { id: string; plot_id: string; item_id: string; slot: number; slug: string; name: string; icon: string };
export type Announcement = { title: string; body: string } | null;

export type JobInfo = {
  id: string;
  name: string;
  reward_wgc: number;
  cooldown_seconds: number;
};

/** Delapan arah gerakan. Varian kiri memakai tekstur kanan yang dicerminkan. */
export type Direction =
  | "down" | "down-right" | "right" | "up-right"
  | "up" | "up-left" | "left" | "down-left";

export type CardinalDirection = "down" | "up" | "left" | "right";

export type RemotePlayer = {
  key: string;
  x: number;
  y: number;
  direction: Direction;
  moving: boolean;
  name: string;
  appearance: string;
};

export type LocalPosition = {
  x: number;
  y: number;
  direction: Direction;
  moving: boolean;
};

export type ChatMessage = {
  key: string;
  name: string;
  text: string;
  at: number;
  self: boolean;
};

export type NpcDialog = {
  id: string;
  name: string;
  role: string;
  line: string;
};

export type PoiKind =
  | "board" | "market" | "balai" | "farm" | "klinik" | "pos"
  | "taman" | "lapangan" | "toko" | "workshop" | "river" | "forest";

export type Poi = {
  kind: PoiKind;
  x: number;
  y: number;
  name: string;
  radius: number;
};

export const EMOTE_SET = ["👋", "❤️", "🎉", "🌱"] as const;

export function directionFromDelta(dx: number, dy: number): Direction {
  const horizontal = dx > 0.12 ? "right" : dx < -0.12 ? "left" : "";
  const vertical = dy > 0.12 ? "down" : dy < -0.12 ? "up" : "";
  if (horizontal && vertical) return `${vertical}-${horizontal}` as Direction;
  return (vertical || horizontal || "down") as Direction;
}

/** Arah kiri memakai tekstur arah kanan yang dicerminkan secara horizontal. */
export function resolveTextureDirection(direction: Direction): { base: Direction; flip: boolean } {
  switch (direction) {
    case "left": return { base: "right", flip: true };
    case "up-left": return { base: "up-right", flip: true };
    case "down-left": return { base: "down-right", flip: true };
    default: return { base: direction, flip: false };
  }
}

export function nearestCardinal(direction: Direction): CardinalDirection {
  if (direction === "down-left" || direction === "down-right") return "down";
  if (direction === "up-left" || direction === "up-right") return "up";
  return direction as CardinalDirection;
}
