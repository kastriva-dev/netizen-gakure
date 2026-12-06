// Kustomisasi karakter Netizen Gakure: palet orisinal, nilai default,
// validasi, penyimpanan lokal, dan hash untuk cache tekstur & sinkronisasi.

export interface Appearance {
  skin: number;        // indeks SKIN_TONES
  hairStyle: number;   // 0 crop, 1 belah samping, 2 panjang, 3 sanggul
  hairColor: number;   // indeks HAIR_COLORS
  outfitColor: number; // indeks OUTFIT_COLORS
  outfitStyle: number; // 0 tunik, 1 kemeja
  accessory: number;   // 0 tanpa, 1 topi, 2 kacamata, 3 syal
  shoes: number;       // indeks SHOE_COLORS
}

export const SKIN_TONES = [0xf0c8a2, 0xd8a77f, 0xb07b52, 0x8a5a38];
export const HAIR_COLORS = [0x302a28, 0x5a4030, 0x8a5a2a, 0xb0a894, 0x3f5a4c, 0x7a3b3b];
export const OUTFIT_COLORS = [0x1c6247, 0x3a5a8c, 0x8c4a3a, 0x6a4a8c, 0xb08a3a, 0x48707a];
export const SHOE_COLORS = [0x40382e, 0x6a4a30, 0x2e3a44];
export const HAIR_STYLE_COUNT = 4;
export const OUTFIT_STYLE_COUNT = 2;
export const ACCESSORY_COUNT = 4;

export const APPEARANCE_LABELS = {
  skin: ["Terang", "Sawo matang", "Gelap", "Dalaman"],
  hairStyle: ["Crop rapi", "Belah samping", "Panjang", "Sanggul"],
  hairColor: ["Hitam", "Cokelat", "Pirang", "Abu-abu", "Hijau lumut", "Merah bata"],
  outfitColor: ["Hutan", "Laut", "Bata", "Anggur", "Emas", "Batu"],
  outfitStyle: ["Tunik warga", "Kemeja kerja"],
  accessory: ["Tanpa aksesori", "Topi", "Kacamata", "Syal"],
  shoes: ["Cokelat tua", "Cokelat kulit", "Biru gelap"],
} as const;

export function defaultAppearance(): Appearance {
  return { skin: 1, hairStyle: 0, hairColor: 0, outfitColor: 0, outfitStyle: 0, accessory: 0, shoes: 0 };
}

function clampIndex(value: unknown, length: number, fallback: number): number {
  const n = typeof value === "number" && Number.isFinite(value) ? Math.floor(value) : fallback;
  return ((n % length) + length) % length;
}

export function sanitizeAppearance(input: unknown): Appearance {
  const source = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const base = defaultAppearance();
  return {
    skin: clampIndex(source.skin, SKIN_TONES.length, base.skin),
    hairStyle: clampIndex(source.hairStyle, HAIR_STYLE_COUNT, base.hairStyle),
    hairColor: clampIndex(source.hairColor, HAIR_COLORS.length, base.hairColor),
    outfitColor: clampIndex(source.outfitColor, OUTFIT_COLORS.length, base.outfitColor),
    outfitStyle: clampIndex(source.outfitStyle, OUTFIT_STYLE_COUNT, base.outfitStyle),
    accessory: clampIndex(source.accessory, ACCESSORY_COUNT, base.accessory),
    shoes: clampIndex(source.shoes, SHOE_COLORS.length, base.shoes),
  };
}

export function appearanceFromHash(hash: string): Appearance {
  const parts = hash.split("-").map((part) => Number.parseInt(part, 36));
  return sanitizeAppearance({
    skin: parts[0], hairStyle: parts[1], hairColor: parts[2],
    outfitColor: parts[3], outfitStyle: parts[4], accessory: parts[5], shoes: parts[6],
  });
}

export function appearanceHash(appearance: Appearance): string {
  const a = sanitizeAppearance(appearance);
  return [a.skin, a.hairStyle, a.hairColor, a.outfitColor, a.outfitStyle, a.accessory, a.shoes]
    .map((n) => n.toString(36)).join("-");
}

const STORAGE_KEY = "ng-appearance-v1";

export function loadAppearance(): Appearance {
  try {
    const raw = typeof window !== "undefined" ? window.localStorage.getItem(STORAGE_KEY) : null;
    return raw ? sanitizeAppearance(JSON.parse(raw)) : defaultAppearance();
  } catch {
    return defaultAppearance();
  }
}

export function saveAppearance(appearance: Appearance) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(sanitizeAppearance(appearance)));
  } catch { /* penyimpanan tidak tersedia — kustomisasi hanya berlaku sesi ini */ }
}
