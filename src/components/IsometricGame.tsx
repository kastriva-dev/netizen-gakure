"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import type { RealtimeChannel } from "@supabase/supabase-js";

type Plot = { id: string; plot_code: string; grid_x: number; grid_y: number; owner_id: string | null; district_id: string };
type Building = { plot_id: string; building_type_id: string; owner_id: string };
type BuildingType = { id: string; slug: string; name: string };
type TouchVector = { x: number; y: number };
type RemotePlayer = { key: string; x: number; y: number; direction: string; moving: boolean; name: string };
type LocalPosition = { x: number; y: number; direction: string; moving: boolean };
type CitizenInfo = { key: string; name: string; moving: boolean };
type GameControls = { zoom: (amount: number) => void; interact: () => void; toggleMenu: () => void; setRemotePlayers: (players: RemotePlayer[]) => void };
type Announcement = { title: string; body: string } | null;
type AmbientAudio = { context: AudioContext; master: GainNode; river: GainNode; rain: GainNode; birdTimer: number | null };

type Props = {
  districtName: string;
  districtId: string;
  description: string;
  userId: string | null;
  plots: Plot[];
  buildings: Building[];
  buildingTypes: BuildingType[];
  constructionPlotIds: string[];
  claimedPlotId: string | null;
  characterName: string;
  professionName: string | null;
  level: number;
  wgc: number | undefined;
  announcement: Announcement;
  onSelectPlot: (plot: Plot) => void;
};

const TILE_W = 92;
const TILE_H = 46;
const MAP_EDGE = 3;
const WORLD_DAY_MS = 24 * 60 * 1000;

function getWorldClock(now: number | null) {
  if (now === null) return { period: "WAKTU DUNIA", time: "--:--", weather: "CUACA" };
  const dayProgress = (now % WORLD_DAY_MS) / WORLD_DAY_MS;
  const totalMinutes = Math.floor(dayProgress * 24 * 60);
  const hour = Math.floor(totalMinutes / 60);
  const minute = totalMinutes % 60;
  const period = hour < 5 ? "MALAM" : hour < 7 ? "FAJAR" : hour < 17 ? "SIANG" : hour < 19 ? "SENJA" : "MALAM";
  const weatherCycle = Math.floor(now / WORLD_DAY_MS) % 4;
  const weather = ["CERAH", "BERAWAN", "HUJAN", "BERAWAN"][weatherCycle];
  return { period, time: `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`, weather };
}

export function IsometricGame(props: Props) {
  const mountRef = useRef<HTMLDivElement>(null);
  const touchRef = useRef<TouchVector>({ x: 0, y: 0 });
  const controlsRef = useRef<GameControls | null>(null);
  const selectRef = useRef(props.onSelectPlot);
  const selectCitizenRef = useRef<(citizen: CitizenInfo) => void>(() => undefined);
  const publishPositionRef = useRef<(position: LocalPosition) => void>(() => undefined);
  const publishEmoteRef = useRef<(emote: string) => void>(() => undefined);
  const applyRemoteEmoteRef = useRef<(key: string, emote: string) => void>(() => undefined);
  const applyRemotePlayersRef = useRef<(players: RemotePlayer[]) => void>(() => undefined);
  const announcementRef = useRef(props.announcement);
  const playUiToneRef = useRef<() => void>(() => undefined);
  const playFootstepRef = useRef<() => void>(() => undefined);
  const setRiverMixRef = useRef<(amount: number) => void>(() => undefined);
  const riverProximityRef = useRef(0);
  const entryChimePlayedRef = useRef(false);
  const audioRef = useRef<AmbientAudio | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [announcementOpen, setAnnouncementOpen] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [volume, setVolume] = useState(0.35);
  const [engineReady, setEngineReady] = useState(false);
  const [worldTime, setWorldTime] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [connectionState, setConnectionState] = useState("Eksplorasi pribadi");
  const [onlineCount, setOnlineCount] = useState(0);
  const [citizenInfo, setCitizenInfo] = useState<CitizenInfo | null>(null);
  const [inVehicle, setInVehicle] = useState(false);

  selectRef.current = props.onSelectPlot;
  selectCitizenRef.current = setCitizenInfo;
  announcementRef.current = props.announcement;

  useEffect(() => {
    setWorldTime(Date.now());
    const timer = window.setInterval(() => setWorldTime(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const worldClock = getWorldClock(worldTime);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.rain.gain.setTargetAtTime(worldClock.weather === "HUJAN" ? 0.055 : 0.0001, audio.context.currentTime, 0.8);
  }, [worldClock.weather]);

  useEffect(() => () => {
    const audio = audioRef.current;
    audioRef.current = null;
    if (audio) {
      if (audio.birdTimer !== null) window.clearTimeout(audio.birdTimer);
      void audio.context.close();
    }
  }, []);

  const scheduleBirdCall = (audio: AmbientAudio) => {
    if (audio.birdTimer !== null) window.clearTimeout(audio.birdTimer);
    audio.birdTimer = window.setTimeout(() => {
      if (audio.context.state !== "running") return;
      if (getWorldClock(Date.now()).weather !== "HUJAN") {
        const now = audio.context.currentTime;
        const bird = audio.context.createOscillator();
        const envelope = audio.context.createGain();
        bird.type = "sine";
        bird.frequency.setValueAtTime(1800 + Math.random() * 450, now);
        bird.frequency.exponentialRampToValueAtTime(1250 + Math.random() * 300, now + 0.14);
        envelope.gain.setValueAtTime(0.0001, now);
        envelope.gain.exponentialRampToValueAtTime(0.12, now + 0.035);
        envelope.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);
        bird.connect(envelope).connect(audio.master);
        bird.start(now);
        bird.stop(now + 0.36);
      }
      audio.birdTimer = null;
      scheduleBirdCall(audio);
    }, 4200 + Math.random() * 3800);
  };

  const playFootstep = () => {
    const audio = audioRef.current;
    if (!audio || audio.context.state !== "running") return;
    const { context } = audio;
    const duration = 0.07;
    const buffer = context.createBuffer(1, Math.ceil(context.sampleRate * duration), context.sampleRate);
    const samples = buffer.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = (Math.random() * 2 - 1) * (1 - i / samples.length);
    const source = context.createBufferSource();
    const filter = context.createBiquadFilter();
    const envelope = context.createGain();
    filter.type = "lowpass"; filter.frequency.value = 720;
    envelope.gain.setValueAtTime(0.1, context.currentTime);
    envelope.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + duration);
    source.buffer = buffer;
    source.connect(filter).connect(envelope).connect(audio.master);
    source.start();
    source.stop(context.currentTime + duration);
  };
  playFootstepRef.current = playFootstep;

  const playUiTone = () => {
    const audio = audioRef.current;
    if (!audio || audio.context.state !== "running") return;
    const now = audio.context.currentTime;
    const oscillator = audio.context.createOscillator();
    const envelope = audio.context.createGain();
    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(720, now);
    oscillator.frequency.exponentialRampToValueAtTime(520, now + 0.16);
    envelope.gain.setValueAtTime(0.0001, now);
    envelope.gain.exponentialRampToValueAtTime(0.11, now + 0.018);
    envelope.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
    oscillator.connect(envelope).connect(audio.master);
    oscillator.start(now);
    oscillator.stop(now + 0.24);
  };
  playUiToneRef.current = playUiTone;

  const toggleSound = async () => {
    try {
      let audio = audioRef.current;
      if (!audio) {
        const context = new AudioContext();
        const master = context.createGain();
        master.gain.value = volume;
        master.connect(context.destination);
        const makeNoise = (cutoff: number, kind: BiquadFilterType, gainValue: number) => {
          const noise = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
          const samples = noise.getChannelData(0);
          for (let i = 0; i < samples.length; i++) samples[i] = (Math.random() * 2 - 1) * 0.22;
          const source = context.createBufferSource();
          source.buffer = noise; source.loop = true;
          const filter = context.createBiquadFilter(); filter.type = kind; filter.frequency.value = cutoff;
          const gain = context.createGain(); gain.gain.value = gainValue;
          source.connect(filter).connect(gain).connect(master); source.start();
          return gain;
        };
        makeNoise(380, "lowpass", 0.11);
        const river = makeNoise(680, "bandpass", riverProximityRef.current * 0.18);
        const rain = makeNoise(1900, "highpass", worldClock.weather === "HUJAN" ? 0.055 : 0.0001);
        audio = { context, master, river, rain, birdTimer: null };
        audioRef.current = audio;
      }
      if (soundEnabled) {
        if (audio.birdTimer !== null) { window.clearTimeout(audio.birdTimer); audio.birdTimer = null; }
        await audio.context.suspend();
        setSoundEnabled(false);
      } else {
        audio.master.gain.setTargetAtTime(volume, audio.context.currentTime, 0.08);
        await audio.context.resume();
        if (!entryChimePlayedRef.current) {
          playUiToneRef.current();
          entryChimePlayedRef.current = true;
        }
        scheduleBirdCall(audio);
        setSoundEnabled(true);
      }
    } catch (cause) {
      console.error("Audio dunia tidak dapat diaktifkan", cause);
    }
  };

  const changeVolume = (value: number) => {
    setVolume(value);
    const audio = audioRef.current;
    if (audio) audio.master.gain.setTargetAtTime(value, audio.context.currentTime, 0.08);
  };

  const setRiverMix = (amount: number) => {
    const audio = audioRef.current;
    const clamped = Math.max(0, Math.min(1, amount));
    if (Math.abs(clamped - riverProximityRef.current) < 0.02) return;
    riverProximityRef.current = clamped;
    if (audio) audio.river.gain.setTargetAtTime(clamped * 0.18, audio.context.currentTime, 0.4);
  };
  setRiverMixRef.current = setRiverMix;

  useEffect(() => {
    let disposed = false;
    let game: { destroy: (removeCanvas: boolean, noReturn?: boolean) => void } | null = null;

    async function startGame() {
      if (!mountRef.current || props.plots.length === 0) return;
      setInVehicle(false);

      try {
        const phaserModule = await import("phaser");
        if (disposed || !mountRef.current) return;
        const Phaser = phaserModule.default;
        const minX = Math.min(...props.plots.map((plot) => plot.grid_x));
        const minY = Math.min(...props.plots.map((plot) => plot.grid_y));
        const maxX = Math.max(...props.plots.map((plot) => plot.grid_x));
        const maxY = Math.max(...props.plots.map((plot) => plot.grid_y));
        const plotColumns = maxX - minX + 1;
        const plotRows = maxY - minY + 1;
        // The database still owns only real lots. This edge is public scenery and
        // walkable city space, so it can never be selected or claimed.
        const columns = plotColumns + MAP_EDGE * 2;
        const rows = plotRows + MAP_EDGE * 2;
        const offsetX = rows * TILE_W / 2 + 76;
        const offsetY = 116;
        const worldWidth = (columns + rows) * TILE_W / 2 + 152;
        const worldHeight = (columns + rows) * TILE_H / 2 + 210;
        const plotsById = new Map(props.plots.map((plot) => [plot.id, plot]));
        const buildingTypesById = new Map(props.buildingTypes.map((type) => [type.id, type]));
        const plotX = (plot: Plot) => plot.grid_x - minX + MAP_EDGE;
        const plotY = (plot: Plot) => plot.grid_y - minY + MAP_EDGE;
        const plotsByTile = new Map(props.plots.map((plot) => [`${plotX(plot)}:${plotY(plot)}`, plot]));
        const buildingsByTile = new Map<string, Building>();
        for (const building of props.buildings) {
          const plot = plotsById.get(building.plot_id);
          if (plot) buildingsByTile.set(`${plotX(plot)}:${plotY(plot)}`, building);
        }
        const constructionSet = new Set(props.constructionPlotIds);
        const pointAt = (x: number, y: number) => ({
          x: offsetX + (x - y) * TILE_W / 2,
          y: offsetY + (x + y) * TILE_H / 2,
        });
        const distanceToRoad = (gridX: number, gridY: number) => {
          const point = pointAt(gridX, gridY);
          let nearest = Number.POSITIVE_INFINITY;
          for (const route of roadRoutes) {
            for (let index = 0; index < route.length - 1; index++) {
              const from = route[index]; const to = route[index + 1];
              const dx = to.x - from.x; const dy = to.y - from.y;
              const ratio = Phaser.Math.Clamp(((point.x - from.x) * dx + (point.y - from.y) * dy) / (dx * dx + dy * dy), 0, 1);
              nearest = Math.min(nearest, Math.hypot(point.x - (from.x + dx * ratio), point.y - (from.y + dy * ratio)));
            }
          }
          return nearest;
        };
        const blockedTiles = new Set(buildingsByTile.keys());
        let spawn = props.claimedPlotId ? props.plots.find((plot) => plot.id === props.claimedPlotId) : undefined;
        if (props.claimedPlotId && (!spawn || buildingsByTile.has(`${plotX(spawn)}:${plotY(spawn)}`))) {
          spawn = props.plots.find((plot) => !buildingsByTile.has(`${plotX(plot)}:${plotY(plot)}`));
        }
        const initialX = spawn ? plotX(spawn) : MAP_EDGE + (plotColumns - 1) / 2;
        const initialY = spawn ? plotY(spawn) : MAP_EDGE + (plotRows - 1) / 2;
        const trees = [
          [1, 1], [columns - 2, 1], [1, rows - 2], [columns - 2, rows - 2],
          [Math.floor(columns * 0.72), Math.floor(rows * 0.25)],
          [Math.floor(columns * 0.25), Math.floor(rows * 0.72)],
        ].filter(([x, y]) => x >= 0 && y >= 0 && x < columns && y < rows && !plotsByTile.has(`${x}:${y}`) && !buildingsByTile.has(`${x}:${y}`) && !(Math.round(initialX) === x && Math.round(initialY) === y));
        for (const [x, y] of trees) blockedTiles.add(`${x}:${y}`);
        const rocks = [[3, 2], [columns - 3, rows - 3], [Math.floor(columns / 2), rows - 2]]
          .filter(([x, y]) => x >= 0 && y >= 0 && x < columns && y < rows && !plotsByTile.has(`${x}:${y}`) && !buildingsByTile.has(`${x}:${y}`) && !(Math.round(initialX) === x && Math.round(initialY) === y));
        for (const [x, y] of rocks) blockedTiles.add(`${x}:${y}`);
        let boardTile = Array.from(plotsByTile.keys(), (key) => {
          const [x, y] = key.split(":").map(Number);
          return { x, y };
        })
          .filter(({ x, y }) => !blockedTiles.has(`${x}:${y}`) && !(Math.round(initialX) === x && Math.round(initialY) === y))
          .sort((a, b) => Math.hypot(a.x - columns / 2, a.y - rows / 2) - Math.hypot(b.x - columns / 2, b.y - rows / 2))[0];
        if (boardTile) blockedTiles.add(`${boardTile.x}:${boardTile.y}`);
        const centerX = MAP_EDGE + plotColumns / 2;
        const northY = MAP_EDGE + plotRows * 0.22;
        const southY = MAP_EDGE + plotRows * 0.72;
        const roadRoutes = [
          [[centerX - 0.7, -0.2], [centerX - 0.1, MAP_EDGE + plotRows * 0.18], [centerX + 0.2, MAP_EDGE + plotRows * 0.48], [centerX + 0.85, rows + 0.2]],
          [[-0.2, northY + 0.25], [MAP_EDGE + plotColumns * 0.28, northY - 0.08], [MAP_EDGE + plotColumns * 0.62, northY + 0.14], [columns + 0.2, northY - 0.05]],
          [[-0.2, southY + 0.15], [MAP_EDGE + plotColumns * 0.3, southY - 0.1], [MAP_EDGE + plotColumns * 0.68, southY + 0.12], [columns + 0.2, southY - 0.08]],
        ].map((route) => route.map(([x, y]) => pointAt(x, y)));
        type TrafficCar = { sprite: Phaser.GameObjects.Container; route: { x: number; y: number }[]; segmentLengths: number[]; routeLength: number; distance: number; speed: number; direction: 1 | -1 };
        const roadTiles = new Set<string>();
        for (let y = 0; y < rows; y++) {
          for (let x = 0; x < columns; x++) {
            const key = `${x}:${y}`;
            if (distanceToRoad(x, y) <= 36) roadTiles.add(key);
          }
        }
        if (boardTile && roadTiles.has(`${boardTile.x}:${boardTile.y}`)) {
          blockedTiles.delete(`${boardTile.x}:${boardTile.y}`);
          boardTile = Array.from(plotsByTile.keys(), (key) => {
            const [x, y] = key.split(":").map(Number);
            return { x, y };
          })
            .filter(({ x, y }) => !roadTiles.has(`${x}:${y}`) && !blockedTiles.has(`${x}:${y}`) && !(Math.round(initialX) === x && Math.round(initialY) === y))
            .sort((a, b) => Math.hypot(a.x - columns / 2, a.y - rows / 2) - Math.hypot(b.x - columns / 2, b.y - rows / 2))[0];
          if (boardTile) blockedTiles.add(`${boardTile.x}:${boardTile.y}`);
        }

        class WorldScene extends Phaser.Scene {
          private player!: Phaser.GameObjects.Image;
          private nameTag!: Phaser.GameObjects.Text;
          private keys: Record<string, { isDown: boolean }> = {};
          private gridX = initialX;
          private gridY = initialY;
          private facing = "down";
          private footstepClock = 0;
          private speed = 3.1;
          private sunGlow!: Phaser.GameObjects.Arc;
          private sun!: Phaser.GameObjects.Arc;
          private moon!: Phaser.GameObjects.Arc;
          private nightOverlay!: Phaser.GameObjects.Rectangle;
          private lastSkyUpdate = 0;
          private weatherClouds: Phaser.GameObjects.Graphics[] = [];
          private rainDrops: Phaser.GameObjects.Line[] = [];
          private localBubble: Phaser.GameObjects.Text | null = null;
          private remoteActors = new Map<string, { sprite: Phaser.GameObjects.Image; label: Phaser.GameObjects.Text; bubble: Phaser.GameObjects.Text | null; targetX: number; targetY: number; direction: string; moving: boolean; walkClock: number; name: string }>();
          private publishClock = 0;
          private walkClock = 0;
          private lastPublished: LocalPosition | null = null;
          private trafficCars: TrafficCar[] = [];
          private drivingCar: TrafficCar | null = null;

          constructor() { super("netizen-world"); }

          create() {
            const background = this.add.graphics();
            background.fillGradientStyle(0x9fbd94, 0x9fbd94, 0xe2dfbe, 0xe2dfbe, 1);
            background.fillRect(0, 0, worldWidth, worldHeight);
            this.sunGlow = this.add.circle(0, 0, 32, 0xf2d887, 0.2).setDepth(3);
            this.sun = this.add.circle(0, 0, 18, 0xffedb0, 1).setDepth(4);
            this.moon = this.add.circle(0, 0, 13, 0xf4f0dc, 1).setDepth(4);
            this.drawExpandedGround();
            this.drawRiver();
            this.drawRoad();
            this.drawLand();
            this.createTraffic();
            this.drawDecorations();
            this.drawHouses();
            if (boardTile) this.drawAnnouncementBoard(pointAt(boardTile.x, boardTile.y));
            this.createCharacter();
            this.nightOverlay = this.add.rectangle(0, 0, worldWidth, worldHeight, 0x17243c, 1)
              .setOrigin(0)
              .setDepth(worldHeight + 100)
              .setBlendMode(Phaser.BlendModes.MULTIPLY);
            this.weatherClouds = Array.from({ length: 3 }, (_, index) => {
              const cloud = this.add.graphics();
              cloud.fillStyle(0xdfe6d7, 0.9);
              cloud.fillEllipse(0, 10, 78, 22);
              cloud.fillCircle(-22, 8, 12);
              cloud.fillCircle(-5, 1, 16);
              cloud.fillCircle(15, 6, 14);
              cloud.fillCircle(28, 11, 10);
              cloud.fillStyle(0xf4f0e5, 0.36);
              cloud.fillEllipse(-4, 2, 34, 8);
              cloud.setPosition(worldWidth * (0.14 + index * 0.34), 68 + (index % 2) * 38).setDepth(5).setAlpha(0);
              return cloud;
            });
            this.rainDrops = Array.from({ length: 42 }, () => this.add.line(
              Math.random() * worldWidth,
              Math.random() * worldHeight,
              0,
              0,
              -5,
              15,
              0xe6f1ef,
              0.34,
            ).setOrigin(0, 0).setDepth(worldHeight + 110).setVisible(false));
            this.updateTimeOfDay(Date.now());
            applyRemotePlayersRef.current = (players) => this.setRemotePlayers(players);
            applyRemoteEmoteRef.current = (key, emote) => {
              const actor = this.remoteActors.get(key);
              if (!actor) return;
              actor.bubble?.destroy();
              actor.bubble = this.add.text(actor.sprite.x, actor.sprite.y - 66, emote, { fontSize: "22px", backgroundColor: "#fff9e9", padding: { x: 7, y: 4 } }).setOrigin(0.5, 1).setDepth(actor.sprite.y + 25);
              const bubble = actor.bubble;
              this.time.delayedCall(1500, () => { if (actor.bubble === bubble) { bubble.destroy(); actor.bubble = null; } });
            };

            this.cameras.main.setBounds(0, 0, worldWidth, worldHeight);
            this.cameras.main.setZoom(window.matchMedia("(max-width: 760px)").matches ? 0.88 : 1.05);
            this.cameras.main.startFollow(this.player, true, 0.12, 0.12);
            this.cameras.main.setDeadzone(120, 90);
            this.keys = this.input.keyboard?.addKeys("W,A,S,D,UP,DOWN,LEFT,RIGHT,E,ESC", false) as Record<string, { isDown: boolean }> ?? {};
            this.input.on("pointerdown", (pointer: { x: number; y: number }) => {
              const worldPoint = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
              for (const [key, actor] of this.remoteActors) {
                if (Math.abs(worldPoint.x - actor.sprite.x) < 25 && worldPoint.y >= actor.sprite.y - 60 && worldPoint.y <= actor.sprite.y + 6) {
                  selectCitizenRef.current({ key, name: actor.name, moving: actor.moving });
                  playUiToneRef.current();
                  return;
                }
              }
              const xIso = (worldPoint.x - offsetX) / (TILE_W / 2);
              const yIso = (worldPoint.y - offsetY) / (TILE_H / 2);
              const x = Math.round((xIso + yIso) / 2);
              const y = Math.round((yIso - xIso) / 2);
              const plot = plotsByTile.get(`${x}:${y}`);
              if (plot) { playUiToneRef.current(); selectRef.current(plot); }
              else if (boardTile && Math.hypot(x - boardTile.x, y - boardTile.y) < 0.75) { playUiToneRef.current(); setAnnouncementOpen(true); }
            });
            this.input.keyboard?.on("keydown-E", () => this.interactNearby());
            this.input.keyboard?.on("keydown-ESC", () => setMenuOpen((open) => !open));
            controlsRef.current = {
              zoom: (amount) => this.cameras.main.setZoom(Phaser.Math.Clamp(this.cameras.main.zoom + amount, 0.62, 1.55)),
              interact: () => this.interactNearby(),
              toggleMenu: () => setMenuOpen((open) => !open),
              setRemotePlayers: (players) => this.setRemotePlayers(players),
            };
            setEngineReady(true);
          }

          private drawRiver() {
            const graphics = this.add.graphics().setDepth(2);
            const river = [
              [MAP_EDGE + plotColumns * 0.88, -0.3],
              [MAP_EDGE + plotColumns * 0.82, MAP_EDGE + plotRows * 0.12],
              [MAP_EDGE + plotColumns * 0.67, MAP_EDGE + plotRows * 0.48],
              [MAP_EDGE + plotColumns * 0.72, MAP_EDGE + plotRows * 0.78],
              [MAP_EDGE + plotColumns * 0.56, rows + 0.3],
            ].map(([x, y]) => pointAt(x, y));
            const stroke = (width: number, color: number, alpha: number, points = river) => {
              graphics.lineStyle(width, color, alpha);
              graphics.beginPath(); graphics.moveTo(points[0].x, points[0].y);
              for (const point of points.slice(1)) graphics.lineTo(point.x, point.y);
              graphics.strokePath();
            };
            stroke(40, 0x829d79, 1);
            stroke(28, 0x78a7a3, 0.95);
            stroke(2, 0xd0e1cc, 0.55);
          }

          private updateTimeOfDay(now: number) {
            if (now - this.lastSkyUpdate < 5000) return;
            this.lastSkyUpdate = now;
            const progress = (now % WORLD_DAY_MS) / WORLD_DAY_MS;
            const hour = progress * 24;
            const daylight = Math.max(0, Math.sin(((hour - 5) / 14) * Math.PI));
            const night = 0.38 * (1 - daylight);
            const cloudy = Math.floor(now / WORLD_DAY_MS) % 4;
            const weatherDim = cloudy === 1 || cloudy === 3 ? 0.08 : cloudy === 2 ? 0.16 : 0;
            const sunProgress = Phaser.Math.Clamp((hour - 5) / 14, 0, 1);
            const sunX = worldWidth * (0.08 + sunProgress * 0.84);
            const sunY = 145 - Math.sin(sunProgress * Math.PI) * 105;
            const moonProgress = (progress + 0.5) % 1;
            const moonX = worldWidth * (0.08 + moonProgress * 0.84);
            const moonY = 145 - Math.sin(moonProgress * Math.PI) * 105;
            this.sunGlow.setPosition(sunX, sunY).setAlpha(0.08 + daylight * 0.18).setVisible(daylight > 0.04);
            this.sun.setPosition(sunX, sunY).setAlpha(daylight).setVisible(daylight > 0.04);
            this.moon.setPosition(moonX, moonY).setAlpha(night / 0.38).setVisible(night > 0.18);
            this.nightOverlay.setAlpha(Math.min(0.54, night + weatherDim));
          }

          private updateWeather(now: number, delta: number) {
            const weatherCycle = Math.floor(now / WORLD_DAY_MS) % 4;
            const raining = weatherCycle === 2;
            const cloudAlpha = weatherCycle === 1 || weatherCycle === 3 ? 0.82 : raining ? 0.55 : 0;
            for (const cloud of this.weatherClouds) {
              const nextX = cloud.x + delta * 0.008;
              cloud.setPosition(nextX > worldWidth + 45 ? -45 : nextX, cloud.y);
              if (Math.abs(cloud.alpha - cloudAlpha) > 0.02) cloud.setAlpha(cloudAlpha);
            }
            for (const drop of this.rainDrops) {
              if (drop.visible !== raining) drop.setVisible(raining);
              if (!raining) continue;
              const nextY = drop.y + delta * 0.62;
              if (nextY > worldHeight) drop.setPosition(Math.random() * worldWidth, -18);
              else drop.setPosition(drop.x - delta * 0.12, nextY);
            }
          }

          private drawRoad() {
            for (const route of roadRoutes) {
              for (let segment = 0; segment < route.length - 1; segment++) {
                const from = route[segment]; const to = route[segment + 1];
                const dx = to.x - from.x; const dy = to.y - from.y;
                const length = Math.hypot(dx, dy);
                if (!length) continue;
                const normalX = -dy / length; const normalY = dx / length;
                for (let distance = 0; distance < length; distance += 42) {
                  const startRatio = distance / length;
                  const endRatio = Math.min(1, (distance + 42) / length);
                  const startX = from.x + dx * startRatio; const startY = from.y + dy * startRatio;
                  const endX = from.x + dx * endRatio; const endY = from.y + dy * endRatio;
                  // Keep paving below the parcel layer; the transparent ground strip
                  // above it makes the road read as part of the map instead of a ribbon.
                  const section = this.add.graphics().setDepth(1);
                  const stroke = (width: number, color: number, alpha: number) => {
                    section.lineStyle(width, color, alpha);
                    section.lineBetween(startX, startY, endX, endY);
                  };
                  // Wide shoulders, curb, and asphalt form one continuous two-lane road.
                  stroke(72, 0x817c6c, 0.96);
                  stroke(62, 0xc9bea2, 0.96);
                  stroke(54, 0x454947, 1);

                  const firstDash = 12 + Math.ceil((distance - 12) / 34) * 34;
                  for (let dashStart = Math.max(0, firstDash); dashStart < Math.min(length, distance + 42); dashStart += 34) {
                    const dashEnd = Math.min(length, dashStart + 15);
                    const a = dashStart / length; const b = dashEnd / length;
                    section.lineStyle(2, 0xf2cd68, 0.92);
                    section.lineBetween(from.x + dx * a, from.y + dy * a, from.x + dx * b, from.y + dy * b);
                    for (const laneOffset of [-17, 17]) {
                      section.lineStyle(1, 0xe8e6d8, 0.48);
                      section.lineBetween(from.x + dx * a + normalX * laneOffset, from.y + dy * a + normalY * laneOffset, from.x + dx * b + normalX * laneOffset, from.y + dy * b + normalY * laneOffset);
                    }
                  }
                }
              }
            }

            // Mark the two junctions where the arterial meets the neighborhood streets.
            const intersection = (first: { x: number; y: number }[], second: { x: number; y: number }[]) => {
              for (let firstIndex = 0; firstIndex < first.length - 1; firstIndex++) {
                const a = first[firstIndex]; const b = first[firstIndex + 1];
                for (let secondIndex = 0; secondIndex < second.length - 1; secondIndex++) {
                  const c = second[secondIndex]; const d = second[secondIndex + 1];
                  const rx = b.x - a.x; const ry = b.y - a.y;
                  const sx = d.x - c.x; const sy = d.y - c.y;
                  const denominator = rx * sy - ry * sx;
                  if (Math.abs(denominator) < 0.001) continue;
                  const t = ((c.x - a.x) * sy - (c.y - a.y) * sx) / denominator;
                  const u = ((c.x - a.x) * ry - (c.y - a.y) * rx) / denominator;
                  if (t < 0 || t > 1 || u < 0 || u > 1) continue;
                  const point = { x: a.x + t * rx, y: a.y + t * ry };
                  const tangentLength = Math.hypot(sx, sy);
                  const tangentX = sx / tangentLength; const tangentY = sy / tangentLength;
                  const normalX = -tangentY; const normalY = tangentX;
                  const crossing = this.add.graphics().setDepth(1);
                  crossing.lineStyle(3, 0xf0ecdc, 0.88);
                  for (let offset = -22; offset <= 22; offset += 9) {
                    crossing.lineBetween(point.x + tangentX * offset - normalX * 22, point.y + tangentY * offset - normalY * 22, point.x + tangentX * offset + normalX * 22, point.y + tangentY * offset + normalY * 22);
                  }
                }
              }
            };
            intersection(roadRoutes[0], roadRoutes[1]);
            intersection(roadRoutes[0], roadRoutes[2]);
          }

          private createTraffic() {
            const route = roadRoutes[0];
            const segmentLengths = route.slice(1).map((point, index) => Math.hypot(point.x - route[index].x, point.y - route[index].y));
            const routeLength = segmentLengths.reduce((total, length) => total + length, 0);
            const paintCar = (color: number) => {
              const sprite = this.add.container(0, 0);
              const car = this.add.graphics();
              car.fillStyle(0x24302c, 0.24); car.fillEllipse(1, 5, 44, 24);
              car.fillStyle(0x202422, 1);
              car.fillRoundedRect(-17, -12, 10, 5, 2); car.fillRoundedRect(8, -12, 10, 5, 2);
              car.fillRoundedRect(-17, 7, 10, 5, 2); car.fillRoundedRect(8, 7, 10, 5, 2);
              car.fillStyle(color, 1); car.fillRoundedRect(-20, -10, 40, 20, 6);
              car.fillStyle(0xffffff, 0.14); car.fillRoundedRect(-17, -8, 33, 4, 3);
              car.fillStyle(0x243b42, 1); car.fillRoundedRect(-7, -8, 14, 16, 4);
              car.fillStyle(0x9cc5c8, 0.88); car.fillRoundedRect(-5, -6, 10, 12, 3);
              car.fillStyle(0xfff0b0, 1); car.fillRoundedRect(16, -7, 3, 4, 1); car.fillRoundedRect(16, 3, 3, 4, 1);
              car.fillStyle(0xe96d53, 1); car.fillRoundedRect(-19, -7, 3, 4, 1); car.fillRoundedRect(-19, 3, 3, 4, 1);
              sprite.add(car);
              return sprite;
            };
            const fleet = [
              { color: 0xc45b45, distance: 0.1, speed: 38, direction: 1 as const },
              { color: 0xe0b64e, distance: 0.54, speed: 34, direction: -1 as const },
              { color: 0x577a91, distance: 0.82, speed: 31, direction: 1 as const },
            ];
            this.trafficCars = fleet.map((car) => ({
              sprite: paintCar(car.color), route, segmentLengths, routeLength,
              distance: routeLength * car.distance, speed: car.speed, direction: car.direction,
            }));
            this.updateTraffic(0);
          }

          private updateTraffic(delta: number) {
            for (const vehicle of this.trafficCars) {
              if (vehicle.speed <= 0) continue;
              vehicle.distance = ((vehicle.distance + delta * vehicle.speed / 1000 * vehicle.direction) % vehicle.routeLength + vehicle.routeLength) % vehicle.routeLength;
              let remaining = vehicle.distance;
              let segment = 0;
              while (segment < vehicle.segmentLengths.length - 1 && remaining > vehicle.segmentLengths[segment]) {
                remaining -= vehicle.segmentLengths[segment];
                segment++;
              }
              const from = vehicle.route[segment]; const to = vehicle.route[segment + 1];
              const ratio = vehicle.segmentLengths[segment] ? remaining / vehicle.segmentLengths[segment] : 0;
              const x = Phaser.Math.Linear(from.x, to.x, ratio);
              const y = Phaser.Math.Linear(from.y, to.y, ratio);
              const direction = vehicle.direction;
              vehicle.sprite.setPosition(x, y).setRotation(Math.atan2(to.y - from.y, to.x - from.x) + (direction < 0 ? Math.PI : 0));
              vehicle.sprite.setDepth(y + 11);
            }
          }

          private drawExpandedGround() {
            for (let y = 0; y < rows; y++) {
              for (let x = 0; x < columns; x++) {
                if (plotsByTile.has(`${x}:${y}`)) continue;
                const point = pointAt(x, y);
                const tile = this.add.graphics({ x: point.x, y: point.y });
                const variation = (x * 17 + y * 29) % 4;
                const greens = [0xb8c9a2, 0xb3c49c, 0xbacba5, 0xb0c199];
                tile.fillStyle(greens[variation], roadTiles.has(`${x}:${y}`) ? 0.46 : 1);
                tile.lineStyle(1, 0x91a381, 0.52);
                tile.beginPath(); tile.moveTo(0, -TILE_H / 2); tile.lineTo(TILE_W / 2, 0); tile.lineTo(0, TILE_H / 2); tile.lineTo(-TILE_W / 2, 0); tile.closePath(); tile.fillPath(); tile.strokePath();
                // Small grass marks give the public verge texture without implying a claimable lot.
                if ((x * 7 + y * 11) % 5 === 0) {
                  tile.lineStyle(1, 0x788e69, 0.28);
                  tile.lineBetween(-5, 1, -3, -3);
                  tile.lineBetween(1, 2, 3, -2);
                }
                tile.setDepth(point.y - 3);
              }
            }
          }

          private drawLand() {
            const ordered = [...props.plots].sort((a, b) => (a.grid_x + a.grid_y) - (b.grid_x + b.grid_y));
            for (const plot of ordered) {
              const x = plotX(plot); const y = plotY(plot); const point = pointAt(x, y);
              const tile = this.add.graphics({ x: point.x, y: point.y });
              const owned = Boolean(plot.owner_id);
              const color = owned ? 0xb9cc9f : ((x + y) % 2 === 0 ? 0xc8d6ae : 0xc1d0a5);
              const streetSurface = roadTiles.has(`${x}:${y}`);
              tile.fillStyle(color, streetSurface ? 0.46 : 1); tile.lineStyle(1, 0x849875, streetSurface ? 0.36 : 0.7);
              tile.beginPath(); tile.moveTo(0, -TILE_H / 2); tile.lineTo(TILE_W / 2, 0); tile.lineTo(0, TILE_H / 2); tile.lineTo(-TILE_W / 2, 0); tile.closePath(); tile.fillPath(); tile.strokePath();
              if (owned) { tile.fillStyle(0x397855, 1); tile.fillCircle(0, 0, 3); }
              const code = this.add.text(point.x, point.y + 6, plot.plot_code.split("-").slice(-2).join("-"), { fontFamily: "Arial", fontSize: "8px", color: "#637557" }).setOrigin(0.5).setAlpha(0.85);
              code.setDepth(point.y + 2);
              tile.setDepth(point.y - 2);
            }
          }

          private drawDecorations() {
            for (const [x, y] of rocks) {
              const point = pointAt(x, y);
              const rock = this.add.ellipse(point.x, point.y, 25, 16, 0x8b8a76, 0.95).setStrokeStyle(2, 0x6f705f, 1);
              rock.setDepth(point.y + 4);
            }
            const mountain = this.add.graphics();
            mountain.fillStyle(0x71876d, 0.9);
            mountain.fillTriangle(0, 178, worldWidth * 0.15, 42, worldWidth * 0.31, 178);
            mountain.fillTriangle(worldWidth * 0.18, 178, worldWidth * 0.39, 18, worldWidth * 0.61, 178);
            mountain.fillStyle(0x85977a, 0.92);
            mountain.fillTriangle(worldWidth * 0.49, 178, worldWidth * 0.72, 48, worldWidth * 0.91, 178);
            mountain.fillTriangle(worldWidth * 0.78, 178, worldWidth * 0.92, 74, worldWidth, 178);
            mountain.fillStyle(0xe2e2d0, 0.82);
            mountain.fillTriangle(worldWidth * 0.39, 18, worldWidth * 0.44, 61, worldWidth * 0.49, 48);
            mountain.fillTriangle(worldWidth * 0.15, 42, worldWidth * 0.2, 78, worldWidth * 0.25, 68);
            mountain.setDepth(1);

            for (const [x, y] of trees) {
              const point = pointAt(x, y);
              const tree = this.add.graphics({ x: point.x, y: point.y - 7 });
              tree.fillStyle(0x72543b, 1); tree.fillRect(-3, 2, 6, 18);
              tree.fillStyle(0x386b50, 1); tree.fillTriangle(0, -34, -17, 1, 17, 1);
              tree.fillStyle(0x4f805b, 1); tree.fillTriangle(0, -25, -14, 8, 14, 8);
              tree.setDepth(point.y + 14);
              const shadow = this.add.ellipse(point.x, point.y + 12, 30, 12, 0x364932, 0.18);
              shadow.setDepth(point.y - 1);
            }

          }

          private drawHouses() {
            for (const plot of props.plots) {
              const building = buildingsByTile.get(`${plotX(plot)}:${plotY(plot)}`);
              const underConstruction = constructionSet.has(plot.id);
              if (!building && !underConstruction) continue;
              const point = pointAt(plotX(plot), plotY(plot));
              if (building) {
              const house = this.add.graphics({ x: point.x, y: point.y - 17 });
              const buildingType = buildingTypesById.get(building.building_type_id);
              if (buildingType?.slug === "taman-lentera") {
                house.fillStyle(0x624b37, 0.2); house.fillEllipse(0, 29, 54, 18);
                house.fillStyle(0x6f8b60, 1); house.fillEllipse(0, 15, 48, 24);
                house.fillStyle(0x9b8866, 1); house.fillRect(-22, 10, 44, 5);
                house.fillStyle(0x624b37, 1); house.fillRect(-3, -19, 6, 29);
                house.fillStyle(0xd6ad55, 1); house.fillRoundedRect(-8, -31, 16, 13, 4);
                house.fillStyle(0xffe8a3, 1); house.fillCircle(0, -25, 3);
                house.fillStyle(0xe68b70, 1); house.fillCircle(-15, 8, 3); house.fillCircle(15, 8, 3);
                house.fillStyle(0xf4e4a3, 1); house.fillCircle(-10, 19, 3); house.fillCircle(11, 19, 3);
              } else {
                house.fillStyle(0x624b37, 0.2); house.fillEllipse(0, 29, 54, 18);
                house.fillStyle(building.owner_id === plot.owner_id ? 0xd6ad55 : 0xa95e45, 1);
                house.fillPoints([{ x: 0, y: -28 }, { x: 27, y: -8 }, { x: 0, y: 6 }, { x: -27, y: -8 }], true);
                house.fillStyle(0xf2e6c7, 1); house.fillRect(-20, -8, 40, 27);
                house.fillStyle(0xd4c5a0, 1); house.fillPoints([{ x: 20, y: -8 }, { x: 28, y: -13 }, { x: 28, y: 13 }, { x: 20, y: 19 }], true);
                house.fillStyle(0x785b3f, 1); house.fillRect(-5, 2, 10, 17);
                house.fillStyle(0x739697, 1); house.fillRect(-15, -2, 7, 7); house.fillRect(8, -2, 7, 7);
              }
              house.setDepth(point.y + 8);
              }
              if (underConstruction) {
                const scaffold = this.add.graphics({ x: point.x + 22, y: point.y - 36 });
                scaffold.lineStyle(3, 0xb78332, 1); scaffold.strokeRect(-8, -10, 20, 36); scaffold.lineBetween(-11, -12, 16, -12); scaffold.setDepth(point.y + 18);
              }
            }
          }

          private drawAnnouncementBoard(point: { x: number; y: number }) {
            const board = this.add.graphics({ x: point.x + 24, y: point.y - 20 });
            board.fillStyle(0x624b37, 1); board.fillRect(-3, 0, 6, 26);
            board.fillStyle(0x174c36, 1); board.fillRoundedRect(-27, -25, 54, 31, 4);
            board.lineStyle(2, 0xd6ad55, 1); board.strokeRoundedRect(-27, -25, 54, 31, 4);
            board.fillStyle(0xf4f0e5, 1); board.fillRect(-18, -17, 36, 2); board.fillRect(-14, -10, 28, 2);
            board.setDepth(point.y + 22);
            this.add.text(point.x + 24, point.y - 54, "PAPAN NEGARA", { fontFamily: "Arial", fontSize: "8px", color: "#fff9e9", backgroundColor: "#174c36", padding: { x: 4, y: 2 } }).setOrigin(0.5, 1).setDepth(point.y + 23);
          }

          private createCharacter() {
            const shadow = this.add.ellipse(0, 17, 26, 10, 0x253628, 0.28).setDepth(0);
            const start = pointAt(this.gridX, this.gridY);
            shadow.setPosition(start.x, start.y + 11);
            const directions = ["down", "up", "left", "right"] as const;
            for (const direction of directions) {
              for (let frame = 0; frame < 3; frame++) {
                const g = this.make.graphics({ x: 0, y: 0 }, false);
                const stride = frame === 1 ? -2 : frame === 2 ? 2 : 0;
                const leftLegX = 14 + stride;
                const rightLegX = 25 - stride;

                g.fillStyle(0x26332e, 0.16); g.fillEllipse(20, 51, 23, 6);
                g.fillStyle(0x34443d, 1);
                g.fillRoundedRect(leftLegX - 3, 35, 7, 13, 3);
                g.fillRoundedRect(rightLegX - 3, 35, 7, 13, 3);
                g.fillStyle(0x40382e, 1);
                g.fillRoundedRect(leftLegX - 4, 46, 9, 5, 2);
                g.fillRoundedRect(rightLegX - 4, 46, 9, 5, 2);

                g.fillStyle(0x15513a, 1);
                g.fillRoundedRect(7, 23, 8, 14, 4);
                g.fillRoundedRect(25, 23, 8, 14, 4);
                g.fillStyle(0x1c6247, 1); g.fillRoundedRect(10, 20, 20, 19, 6);
                g.fillStyle(0xd6ad55, 1); g.fillRoundedRect(18, 23, 4, 15, 2);
                g.fillTriangle(20, 26, 23, 29, 20, 32); g.fillTriangle(20, 26, 17, 29, 20, 32);
                g.fillStyle(0xf4f0e5, 1); g.fillRoundedRect(15, 21, 10, 3, 1);

                g.fillStyle(0x302a28, 1); g.fillEllipse(20, 14, 23, 23);
                g.fillStyle(0xd8a77f, 1); g.fillRoundedRect(11, 8, 18, 21, 7);
                g.fillStyle(0x302a28, 1);
                g.fillEllipse(20, 9, 22, 11);
                g.fillTriangle(9, 9, 14, 2, 19, 11);
                g.fillTriangle(17, 9, 24, 2, 31, 12);
                if (direction !== "up") {
                  g.fillStyle(0x6d4937, 1);
                  if (direction === "down") { g.fillCircle(16, 18, 1.5); g.fillCircle(24, 18, 1.5); }
                  else g.fillCircle(direction === "right" ? 24 : 16, 18, 1.5);
                } else {
                  g.fillStyle(0x183f32, 1); g.fillRoundedRect(13, 17, 14, 8, 4);
                  g.fillStyle(0xd6ad55, 1); g.fillRect(18, 27, 4, 7);
                }
                g.generateTexture(`citizen-${direction}-${frame}`, 40, 56);
                g.destroy();
              }
            }
            this.player = this.add.image(start.x, start.y, "citizen-down-0").setOrigin(0.5, 0.86).setDepth(start.y + 15);
            this.nameTag = this.add.text(start.x, start.y - 48, props.characterName, { fontFamily: "Arial", fontSize: "12px", color: "#fff9e9", backgroundColor: "#174c36", padding: { x: 7, y: 4 }, fontStyle: "bold" }).setOrigin(0.5, 1).setDepth(start.y + 18);
          }

          private setRemotePlayers(players: RemotePlayer[]) {
            const active = new Set(players.map((player) => player.key));
            for (const [key, actor] of this.remoteActors) {
              if (!active.has(key)) { actor.sprite.destroy(); actor.label.destroy(); actor.bubble?.destroy(); this.remoteActors.delete(key); }
            }
            for (const player of players) {
              let actor = this.remoteActors.get(player.key);
              const x = Phaser.Math.Clamp(player.x, 0, 1) * (columns - 1);
              const y = Phaser.Math.Clamp(player.y, 0, 1) * (rows - 1);
              const point = pointAt(x, y);
              if (!actor) {
                const sprite = this.add.image(point.x, point.y, `citizen-${player.direction}-0`).setOrigin(0.5, 0.86);
                const label = this.add.text(point.x, point.y - 42, player.name, { fontFamily: "Arial", fontSize: "10px", color: "#fff9e9", backgroundColor: "#536d68", padding: { x: 6, y: 3 } }).setOrigin(0.5, 1);
                actor = { sprite, label, bubble: null, targetX: point.x, targetY: point.y, direction: player.direction, moving: false, walkClock: 0, name: player.name };
                this.remoteActors.set(player.key, actor);
              }
              actor.targetX = point.x; actor.targetY = point.y; actor.direction = player.direction; actor.moving = player.moving; actor.name = player.name;
              actor.label.setText(player.name);
            }
          }

          private interactNearby() {
            const playerPoint = pointAt(this.gridX, this.gridY);
            if (this.drivingCar) {
              // Park the car where the driver leaves it; it remains available to enter again.
              this.drivingCar.speed = 0;
              this.drivingCar = null;
              this.player.setVisible(true);
              setInVehicle(false);
              playUiToneRef.current();
              return;
            }
            const nearestCar = this.trafficCars
              .map((vehicle) => ({ vehicle, distance: Math.hypot(vehicle.sprite.x - playerPoint.x, vehicle.sprite.y - playerPoint.y) }))
              .sort((a, b) => a.distance - b.distance)[0];
            if (nearestCar && nearestCar.distance < 68) {
              this.drivingCar = nearestCar.vehicle;
              this.drivingCar.speed = 0;
              const carIsoX = (this.drivingCar.sprite.x - offsetX) / (TILE_W / 2);
              const carIsoY = (this.drivingCar.sprite.y - offsetY) / (TILE_H / 2);
              this.gridX = Phaser.Math.Clamp((carIsoX + carIsoY) / 2, 0, columns - 1);
              this.gridY = Phaser.Math.Clamp((carIsoY - carIsoX) / 2, 0, rows - 1);
              this.player.setVisible(false);
              setInVehicle(true);
              playUiToneRef.current();
              return;
            }
            let nearestPlayer: { key: string; distance: number } | null = null;
            for (const [key, actor] of this.remoteActors) {
              const distance = Math.hypot(actor.sprite.x - playerPoint.x, actor.sprite.y - playerPoint.y);
              if (!nearestPlayer || distance < nearestPlayer.distance) nearestPlayer = { key, distance };
            }
            if (nearestPlayer && nearestPlayer.distance < TILE_W * 1.45) {
              playUiToneRef.current();
              publishEmoteRef.current("👋");
              this.localBubble?.destroy();
              this.localBubble = this.add.text(playerPoint.x, playerPoint.y - 66, "👋", { fontSize: "22px", backgroundColor: "#fff9e9", padding: { x: 7, y: 4 } }).setOrigin(0.5, 1).setDepth(playerPoint.y + 25);
              const bubble = this.localBubble;
              this.time.delayedCall(1500, () => { if (this.localBubble === bubble) { bubble.destroy(); this.localBubble = null; } });
              return;
            }
            let nearest: Plot | undefined;
            let nearestDistance = Number.POSITIVE_INFINITY;
            for (const plot of props.plots) {
              const x = plotX(plot); const y = plotY(plot);
              const distance = Math.hypot(x - this.gridX, y - this.gridY);
              if (distance < nearestDistance) { nearest = plot; nearestDistance = distance; }
            }
            const boardDistance = boardTile ? Math.hypot(boardTile.x - this.gridX, boardTile.y - this.gridY) : Number.POSITIVE_INFINITY;
            if (boardDistance < 1.45 && boardDistance <= nearestDistance) { playUiToneRef.current(); setAnnouncementOpen(true); }
            else if (nearest && nearestDistance < 1.45) { playUiToneRef.current(); selectRef.current(nearest); }
          }

          update(_time: number, delta: number) {
            const now = Date.now();
            this.updateTimeOfDay(now);
            this.updateWeather(now, delta);
            this.updateTraffic(delta);
            const active = document.activeElement;
            if (active instanceof HTMLElement && (active.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(active.tagName))) return;
            const touch = touchRef.current;
            let dx = (Number(this.keys.D?.isDown || this.keys.RIGHT?.isDown) - Number(this.keys.A?.isDown || this.keys.LEFT?.isDown)) + touch.x;
            let dy = (Number(this.keys.S?.isDown || this.keys.DOWN?.isDown) - Number(this.keys.W?.isDown || this.keys.UP?.isDown)) + touch.y;
            const length = Math.hypot(dx, dy);
            if (length > 1) { dx /= length; dy /= length; }
            const movementSpeed = this.drivingCar ? 8.5 : this.speed;
            const step = Math.min(delta / 1000, 0.05) * movementSpeed;
            const nextX = Phaser.Math.Clamp(this.gridX + dx * step, 0, columns - 1);
            const nextY = Phaser.Math.Clamp(this.gridY + dy * step, 0, rows - 1);
            const collides = (x: number, y: number) => {
              const tileX = Math.round(x); const tileY = Math.round(y);
              return Math.abs(x - tileX) < 0.38 && Math.abs(y - tileY) < 0.38 && blockedTiles.has(`${tileX}:${tileY}`);
            };
            if (this.drivingCar) {
              const candidates: Array<[number, number]> = [[nextX, nextY], [nextX, this.gridY], [this.gridX, nextY]]
                .filter(([x, y]) => !collides(x, y) && distanceToRoad(x, y) < 26)
                .sort((a, b) => Math.hypot(a[0] - nextX, a[1] - nextY) - Math.hypot(b[0] - nextX, b[1] - nextY));
              if (candidates[0]) { this.gridX = candidates[0][0]; this.gridY = candidates[0][1]; }
            } else {
              if (!collides(nextX, this.gridY)) this.gridX = nextX;
              if (!collides(this.gridX, nextY)) this.gridY = nextY;
            }
            if (dx < -0.12) this.facing = "left";
            else if (dx > 0.12) this.facing = "right";
            else if (dy < -0.12) this.facing = "up";
            else if (dy > 0.12) this.facing = "down";
            const point = pointAt(this.gridX, this.gridY);
            const walking = length > 0.12;
            if (walking) this.walkClock += delta;
            const walkFrame = walking ? 1 + (Math.floor(this.walkClock / 170) % 2) : 0;
            const progress = Phaser.Math.Clamp((this.gridY - MAP_EDGE) / Math.max(plotRows, 1), 0, 1);
            const riverCenterX = MAP_EDGE + plotColumns * (0.88 - 0.32 * progress + Math.sin(progress * Math.PI) * 0.04);
            setRiverMixRef.current(1 - Math.min(1, Math.abs(this.gridX - riverCenterX) / 1.4));
            this.player.setPosition(point.x, point.y + (length > 0 ? Math.sin(_time / 75) * 2 : 0));
            this.player.setTexture(`citizen-${this.facing}-${walkFrame}`);
            this.player.setDepth(point.y + 15);
            this.nameTag.setPosition(point.x, point.y - (this.drivingCar ? 28 : 48)).setDepth(this.drivingCar ? Math.max(point.y + 30, worldHeight / 2 + 20) : point.y + 18);
            this.nameTag.setVisible(true);
            if (this.drivingCar) {
              this.drivingCar.sprite.setPosition(point.x, point.y).setDepth(point.y + 12);
              if (length > 0.12) {
                const screenDX = dx - dy;
                const screenDY = dx + dy;
                this.drivingCar.sprite.setRotation(Math.atan2(screenDY, screenDX));
              }
            }
            this.localBubble?.setPosition(point.x, point.y - 66).setDepth(point.y + 25);
            for (const actor of this.remoteActors.values()) {
              const blend = Math.min(1, delta / 110);
              actor.sprite.x = Phaser.Math.Linear(actor.sprite.x, actor.targetX, blend);
              actor.sprite.y = Phaser.Math.Linear(actor.sprite.y, actor.targetY, blend);
              if (actor.moving) actor.walkClock += delta;
              else actor.walkClock = 0;
              const remoteFrame = actor.moving ? 1 + (Math.floor(actor.walkClock / 170) % 2) : 0;
              actor.sprite.setTexture(`citizen-${actor.direction}-${remoteFrame}`);
              actor.sprite.setDepth(actor.sprite.y + 15);
              actor.label.setPosition(actor.sprite.x, actor.sprite.y - 48).setDepth(actor.sprite.y + 18);
              actor.bubble?.setPosition(actor.sprite.x, actor.sprite.y - 66).setDepth(actor.sprite.y + 25);
            }
            this.publishClock += delta;
            const moved = !this.lastPublished || Math.abs(this.gridX / Math.max(columns - 1, 1) - this.lastPublished.x) > 0.025 || Math.abs(this.gridY / Math.max(rows - 1, 1) - this.lastPublished.y) > 0.025 || this.facing !== this.lastPublished.direction || walking !== this.lastPublished.moving;
            if (this.publishClock >= 140 && moved) {
              const position = { x: this.gridX / Math.max(columns - 1, 1), y: this.gridY / Math.max(rows - 1, 1), direction: this.facing, moving: walking };
              this.lastPublished = position; this.publishClock = 0; publishPositionRef.current(position);
            }
            if (walking) {
              this.footstepClock += delta;
              if (this.footstepClock >= 340) { this.footstepClock = 0; playFootstepRef.current(); }
            } else this.footstepClock = 0;
          }
        }

        game = new Phaser.Game({
          type: Phaser.AUTO,
          parent: mountRef.current,
          backgroundColor: "#a8bd91",
          transparent: false,
          antialias: true,
          render: { pixelArt: false, roundPixels: true },
          scale: { mode: Phaser.Scale.RESIZE, width: 1280, height: 720 },
          scene: WorldScene,
        });
      } catch (cause) {
        console.error("Phaser gagal dimuat", cause);
        if (!disposed) setError("Dunia permainan belum dapat dimuat. Silakan muat ulang halaman.");
      }
    }

    void startGame();
    return () => {
      disposed = true;
      controlsRef.current = null;
      if (game) game.destroy(true);
      setEngineReady(false);
    };
  }, [props.districtName, props.plots, props.buildings, props.constructionPlotIds, props.claimedPlotId, props.characterName]);

  useEffect(() => {
    if (!props.userId) { setConnectionState("Masuk untuk multiplayer"); setOnlineCount(0); return; }

    let disposed = false;
    let channel: RealtimeChannel | null = null;
    let supabaseClient: ReturnType<typeof createClient> | null = null;
    const sessionKey = crypto.randomUUID();
    const remotePlayers = new Map<string, RemotePlayer>();
    let lastSend = 0;
    let lastEmote = 0;

    const presenceName = (key: string) => {
      const entries = channel?.presenceState<Record<string, unknown>>()[key];
      if (!Array.isArray(entries)) return "Warga online";
      const name = entries.find((entry) => entry && typeof entry === "object" && typeof (entry as Record<string, unknown>).name === "string") as Record<string, unknown> | undefined;
      return typeof name?.name === "string" ? name.name.trim().slice(0, 24) || "Warga online" : "Warga online";
    };

    const publishPosition = (position: LocalPosition) => {
      const now = Date.now();
      if (!channel || now - lastSend < 120) return;
      lastSend = now;
      void channel.send({ type: "broadcast", event: "position", payload: { key: sessionKey, x: position.x, y: position.y, direction: position.direction, moving: position.moving } });
    };
    publishPositionRef.current = publishPosition;
    publishEmoteRef.current = (emote) => {
      if (!channel || !["👋", "❤️", "🎉", "🌱"].includes(emote)) return;
      const now = Date.now();
      if (now - lastEmote < 1800) return;
      lastEmote = now;
      void channel.send({ type: "broadcast", event: "emote", payload: { key: sessionKey, emote } });
    };

    const syncRemotePlayers = () => {
      if (!channel) return;
      const presence = channel.presenceState<Record<string, unknown>>();
      const connected = new Set(Object.keys(presence));
      for (const key of remotePlayers.keys()) if (!connected.has(key)) remotePlayers.delete(key);
      setOnlineCount(connected.size);
      applyRemotePlayersRef.current([...remotePlayers.values()].map((player) => ({ ...player, name: presenceName(player.key) })));
    };

    async function connect() {
      try {
        supabaseClient = createClient();
        const { data: { user }, error: authError } = await supabaseClient.auth.getUser();
        if (disposed) return;
        if (authError || !user || user.id !== props.userId) { setConnectionState("Sesi perlu diperbarui"); return; }

        channel = supabaseClient.channel(`district:${props.districtId}`, {
          config: { private: true, presence: { key: sessionKey }, broadcast: { self: false } },
        });
        channel
          .on("presence", { event: "sync" }, syncRemotePlayers)
          .on("presence", { event: "join" }, syncRemotePlayers)
          .on("presence", { event: "leave" }, syncRemotePlayers)
          .on("broadcast", { event: "position" }, ({ payload }) => {
            if (!payload || typeof payload !== "object") return;
            const position = payload as Record<string, unknown>;
            if (typeof position.key !== "string" || position.key === sessionKey) return;
            if (!Object.keys(channel?.presenceState() ?? {}).includes(position.key)) return;
            if (typeof position.x !== "number" || !Number.isFinite(position.x) || position.x < 0 || position.x > 1) return;
            if (typeof position.y !== "number" || !Number.isFinite(position.y) || position.y < 0 || position.y > 1) return;
            if (!["up", "down", "left", "right"].includes(String(position.direction))) return;
            if (typeof position.moving !== "boolean") return;
            remotePlayers.set(position.key, { key: position.key, x: position.x, y: position.y, direction: String(position.direction), moving: position.moving, name: presenceName(position.key) });
            applyRemotePlayersRef.current([...remotePlayers.values()].map((player) => ({ ...player, name: presenceName(player.key) })));
          })
          .on("broadcast", { event: "emote" }, ({ payload }) => {
            if (!payload || typeof payload !== "object") return;
            const message = payload as Record<string, unknown>;
            if (typeof message.key !== "string" || message.key === sessionKey || !Object.keys(channel?.presenceState() ?? {}).includes(message.key)) return;
            if (!["👋", "❤️", "🎉", "🌱"].includes(String(message.emote))) return;
            applyRemoteEmoteRef.current(message.key, String(message.emote));
          })
          .subscribe((status) => {
            if (disposed) return;
            if (status === "SUBSCRIBED") {
              setConnectionState("Terhubung");
              void channel?.track({ online: true, name: props.characterName.slice(0, 24) });
            } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
              setConnectionState("Menghubungkan ulang…");
            } else {
              setConnectionState("Menghubungkan…");
            }
          });
      } catch (cause) {
        console.error("Realtime dunia belum tersedia", cause);
        if (!disposed) setConnectionState("Realtime perlu konfigurasi");
      }
    }

    void connect();
    return () => {
      disposed = true;
      publishPositionRef.current = () => undefined;
      publishEmoteRef.current = () => undefined;
      applyRemotePlayersRef.current = () => undefined;
      applyRemoteEmoteRef.current = () => undefined;
       if (channel && supabaseClient) void supabaseClient.removeChannel(channel);
    };
  }, [props.districtId, props.userId]);

  const setJoystick = (event: React.PointerEvent<HTMLButtonElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - (rect.left + rect.width / 2)) / (rect.width * 0.36);
    const y = (event.clientY - (rect.top + rect.height / 2)) / (rect.height * 0.36);
    const length = Math.max(1, Math.hypot(x, y));
    touchRef.current = { x: x / length, y: y / length };
  };

  return <div className="game-shell">
    <div className="game-canvas" ref={mountRef} aria-label={`Dunia isometrik ${props.districtName}`} />
    {!engineReady && !error && <div className="game-loading">Membangun dunia {props.districtName}…</div>}
    {error && <div className="game-error" role="alert">{error}</div>}
    <div className="game-hud">
      <div className="game-hud-identity"><b>{props.characterName}</b><small>{props.professionName ?? "Warga"} · Lv. {props.level}</small></div>
      <div className="game-hud-balance">🟡 {props.wgc === undefined ? "—" : new Intl.NumberFormat("id-ID").format(props.wgc)} WGC</div>
      <div className="game-connection"><i /> {connectionState}{onlineCount > 0 ? ` · ${onlineCount}` : ""}</div>
    </div>
    <div className="game-title"><small>DUNIA MILIK WARGA</small><b>{props.districtName}</b><span className="game-clock">{worldClock.weather} · {worldClock.period} · {worldClock.time}</span></div>
    <div className="game-tools">
      <button type="button" aria-label="Perbesar dunia" onClick={() => controlsRef.current?.zoom(0.12)}>＋</button>
      <button type="button" aria-label="Perkecil dunia" onClick={() => controlsRef.current?.zoom(-0.12)}>−</button>
      <button type="button" aria-label={soundEnabled ? "Matikan suara dunia" : "Aktifkan suara dunia"} aria-pressed={soundEnabled} onClick={() => void toggleSound()}>{soundEnabled ? "♫" : "♪"}</button>
      <button type="button" aria-label="Buka menu permainan" onClick={() => controlsRef.current?.toggleMenu()}>☰</button>
    </div>
    {soundEnabled && <label className="game-volume"><span>Volume suasana</span><input aria-label="Volume suasana dunia" type="range" min="0" max="1" step="0.05" value={volume} onChange={(event) => changeVolume(Number(event.target.value))} /></label>}
    <div className="desktop-game-help">WASD / ↑ ↓ ← → untuk bergerak · E dekat mobil untuk masuk/keluar dan berkendara · Esc untuk menu</div>
    <div className="mobile-game-controls">
      <button className="virtual-joystick" type="button" aria-label="Joystick gerak" onPointerDown={(event) => { event.currentTarget.setPointerCapture(event.pointerId); setJoystick(event); }} onPointerMove={(event) => { if (event.currentTarget.hasPointerCapture(event.pointerId)) setJoystick(event); }} onPointerUp={() => { touchRef.current = { x: 0, y: 0 }; }} onPointerCancel={() => { touchRef.current = { x: 0, y: 0 }; }}><span>✥</span></button>
      <button className="game-interact" type="button" aria-label={inVehicle ? "Keluar dari mobil" : "Interaksi atau masuk mobil"} onClick={() => controlsRef.current?.interact()}>E<br /><small>{inVehicle ? "KELUAR" : "INTERAKSI"}</small></button>
    </div>
    {props.userId && <div className="game-emotes" aria-label="Sapa warga di sekitar">{["👋", "❤️", "🎉", "🌱"].map((emote) => <button key={emote} type="button" aria-label={`Kirim emote ${emote}`} title={`Kirim ${emote}`} onClick={() => publishEmoteRef.current(emote)}>{emote}</button>)}</div>}
    {citizenInfo && <div className="game-menu game-citizen" role="dialog" aria-modal="true" aria-label={`Informasi warga ${citizenInfo.name}`}>
      <button className="game-dialog-close" type="button" aria-label="Tutup informasi warga" onClick={() => setCitizenInfo(null)}>×</button>
      <small>WARGA DI SEKITARMU</small>
      <b>{citizenInfo.name}</b>
      <p>{citizenInfo.moving ? "Sedang berjalan" : "Sedang berhenti"} · Terhubung sekarang</p>
      <button type="button" onClick={() => { publishEmoteRef.current("👋"); setCitizenInfo(null); }}>Sapa warga 👋</button>
    </div>}
    {menuOpen && <div className="game-menu" role="dialog" aria-label="Menu permainan">
      <b>Menu dunia</b>
      <p>{props.description}</p>
      <p>{engineReady ? "Dunia siap dijelajahi." : "Menyiapkan dunia…"}</p>
      <div className="game-menu-actions">
        <Link href={props.userId ? "/dashboard" : "/login"}>{props.userId ? "Dashboard warga" : "Masuk sebagai warga"}</Link>
        <button type="button" onClick={() => setMenuOpen(false)}>Kembali bermain</button>
      </div>
    </div>}
    {announcementOpen && <div className="game-menu game-announcement" role="dialog" aria-modal="true" aria-label="Papan pengumuman negara"><button className="game-dialog-close" type="button" aria-label="Tutup pengumuman" onClick={() => setAnnouncementOpen(false)}>×</button><small>PAPAN PENGUMUMAN NEGARA</small><b>{announcementRef.current?.title ?? "Belum ada pengumuman"}</b><p>{announcementRef.current?.body ?? "Pengumuman terbaru akan muncul di sini."}</p><button type="button" onClick={() => setAnnouncementOpen(false)}>Tutup</button></div>}
  </div>;
}
