// Moderasi chat sisi klien: batas panjang, laju kirim, dan sensor kata kasar
// (daftar Bahasa Indonesia umum + varian leetspeak sederhana). Moderasi final
// tetap memerlukan laporan/kebijakan server — ini lapisan pertama.

const BLOCKED = [
  "anjing", "bangsat", "babi", "kontol", "memek", "jembut", "tolol", "goblok",
  "bodoh", "setan", "brengsek", "kampret", "tai", "jancok", "cok", "asu",
  "fuck", "shit", "bitch", "bastard", "dick", "pussy", "nigga",
];

function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/[4@]/g, "a")
    .replace(/[3]/g, "e")
    .replace(/[1!|]/g, "i")
    .replace(/[0]/g, "o")
    .replace(/[$5]/g, "s")
    .replace(/[^a-z\s]/g, "");
}

export function censorChat(input: string): { ok: boolean; text: string; reason?: string } {
  const trimmed = input.replace(/\s+/g, " ").trim();
  if (trimmed.length === 0) return { ok: false, text: "", reason: "Pesan kosong." };
  if (trimmed.length > 140) return { ok: false, text: "", reason: "Pesan maksimal 140 karakter." };
  const words = normalize(trimmed).split(" ");
  let censored = trimmed;
  for (const bad of BLOCKED) {
    if (words.some((word) => word === bad || word.startsWith(bad))) {
      const re = new RegExp(bad.split("").join("\\s*"), "gi");
      censored = censored.replace(re, "*".repeat(bad.length));
    }
  }
  return { ok: true, text: censored };
}

export function createRateLimiter(minIntervalMs: number) {
  let last = 0;
  return () => {
    const now = Date.now();
    if (now - last < minIntervalMs) return false;
    last = now;
    return true;
  };
}
