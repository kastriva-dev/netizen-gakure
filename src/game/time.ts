// Siklus waktu & cuaca dunia — dibagi scene Phaser dan HUD React.

export const WORLD_DAY_MS = 24 * 60 * 1000;

export type WeatherKind = "CERAH" | "MENDUNG" | "HUJAN" | "KABUT";

export interface WorldClock {
  period: string;
  time: string;
  weather: WeatherKind;
  weatherIndex: number; // 0 cerah, 1 mendung, 2 hujan, 3 kabut
  hour: number;
  daylight: number;     // 0 malam – 1 siang penuh
  isNight: boolean;
}

export function getWorldClock(now: number | null): WorldClock {
  if (now === null) {
    return { period: "WAKTU DUNIA", time: "--:--", weather: "CERAH", weatherIndex: 0, hour: 12, daylight: 1, isNight: false };
  }
  const dayProgress = (now % WORLD_DAY_MS) / WORLD_DAY_MS;
  const totalMinutes = Math.floor(dayProgress * 24 * 60);
  const hour = Math.floor(totalMinutes / 60);
  const minute = totalMinutes % 60;
  const period = hour < 5 ? "MALAM" : hour < 7 ? "FAJAR" : hour < 17 ? "SIANG" : hour < 19 ? "SENJA" : "MALAM";
  const weatherIndex = Math.floor(now / WORLD_DAY_MS) % 4;
  const weather: WeatherKind = (["CERAH", "MENDUNG", "HUJAN", "KABUT"] as const)[weatherIndex];
  const daylight = Math.max(0, Math.sin(((hour - 5) / 14) * Math.PI));
  return {
    period,
    time: `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`,
    weather,
    weatherIndex,
    hour,
    daylight,
    isNight: daylight < 0.22,
  };
}
