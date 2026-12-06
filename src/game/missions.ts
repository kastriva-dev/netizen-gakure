// Misi harian warga — dilacak lokal per hari (localStorage), reset otomatis.
// Hadiah berupa bintang lokal (progres kosmetik); WGC tetap hanya lewat RPC server.

export interface MissionDef {
  id: string;
  title: string;
  target: number;
}

export const MISSIONS: MissionDef[] = [
  { id: "steps", title: "Berjalan 400 langkah keliling desa", target: 400 },
  { id: "greet", title: "Sapa 1 warga lain", target: 1 },
  { id: "talk", title: "Mengobrol dengan 2 NPC", target: 2 },
  { id: "board", title: "Baca papan pengumuman", target: 1 },
  { id: "harvest", title: "Panen 2 tanaman di Kebun Rakyat", target: 2 },
  { id: "sit", title: "Duduk santai di bangku", target: 1 },
  { id: "work", title: "Selesaikan 1 pekerjaan profesi", target: 1 },
];

export interface MissionProgress { id: string; progress: number; done: boolean }

const keyForToday = () => {
  const now = new Date();
  return `ng-missions-${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
};

interface StoredState { progress: Record<string, number>; stars: number }

function loadState(): StoredState {
  try {
    const raw = window.localStorage.getItem(keyForToday());
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StoredState>;
      return {
        progress: typeof parsed.progress === "object" && parsed.progress ? parsed.progress as Record<string, number> : {},
        stars: typeof parsed.stars === "number" && Number.isFinite(parsed.stars) ? parsed.stars : 0,
      };
    }
  } catch { /* abaikan, mulai dari nol */ }
  return { progress: {}, stars: 0 };
}

function saveState(state: StoredState) {
  try { window.localStorage.setItem(keyForToday(), JSON.stringify(state)); } catch { /* tidak kritis */ }
}

export function getMissionProgress(): { missions: MissionProgress[]; stars: number } {
  const state = loadState();
  return {
    missions: MISSIONS.map((mission) => {
      const progress = Math.min(state.progress[mission.id] ?? 0, mission.target);
      return { id: mission.id, progress, done: progress >= mission.target };
    }),
    stars: state.stars,
  };
}

/** Tambah progres misi; kembalikan misi yang baru selesai (untuk toast) dan total bintang. */
export function advanceMission(id: string, amount = 1): { completed: MissionDef | null; stars: number } {
  const mission = MISSIONS.find((m) => m.id === id);
  if (!mission) return { completed: null, stars: loadState().stars };
  const state = loadState();
  const before = Math.min(state.progress[id] ?? 0, mission.target);
  if (before >= mission.target) return { completed: null, stars: state.stars };
  const after = Math.min(before + amount, mission.target);
  state.progress[id] = after;
  let completed: MissionDef | null = null;
  if (after >= mission.target) {
    state.stars += 1;
    completed = mission;
  }
  saveState(state);
  return { completed, stars: state.stars };
}

export function addSteps(deltaTiles: number) {
  const mission = MISSIONS.find((m) => m.id === "steps");
  if (!mission) return null;
  const state = loadState();
  const before = Math.min(state.progress.steps ?? 0, mission.target);
  if (before >= mission.target) return null;
  // 1 tile ≈ 2 langkah kaki.
  const after = Math.min(before + Math.round(deltaTiles * 2), mission.target);
  if (after === before) return null;
  state.progress.steps = after;
  let completed: MissionDef | null = null;
  if (after >= mission.target) { state.stars += 1; completed = mission; }
  saveState(state);
  return completed;
}
