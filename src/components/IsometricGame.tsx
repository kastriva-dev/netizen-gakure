/* eslint-disable react-hooks/refs, react-hooks/immutability, react-hooks/set-state-in-effect --
   Shell ini menjembatani engine Phaser yang imperatif dengan React: ref sengaja
   diisi saat render/efek agar scene selalu memanggil closure terbaru, dan state
   lokal (localStorage) dimuat setelah mount agar tidak ada mismatch SSR. */
"use client";

// Shell React untuk dunia Phaser Netizen Gakure: HUD, minimap, chat, emote,
// kustomisasi karakter, misi harian, pengaturan audio, kontrol mobile,
// serta kanal realtime Supabase (presence + broadcast posisi/emote/chat).

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { gatherWorldMaterial, takeJob } from "@/app/actions";
import {
  APPEARANCE_LABELS, ACCESSORY_COUNT, Appearance, HAIR_STYLE_COUNT, HAIR_COLORS,
  OUTFIT_COLORS, OUTFIT_STYLE_COUNT, SHOE_COLORS, SKIN_TONES,
  appearanceHash, loadAppearance, saveAppearance, sanitizeAppearance,
} from "@/game/appearance";
import { AudioManager } from "@/game/audio";
import { censorChat, createRateLimiter } from "@/game/chatFilter";
import { computeWorldLayout, MAP_EDGE } from "@/game/layout";
import { MISSIONS, addSteps, advanceMission, getMissionProgress } from "@/game/missions";
import type { SceneContext, WorldControls } from "@/game/scene";
import { getWorldClock } from "@/game/time";
import type {
  Announcement, ChatMessage, JobInfo, NpcDialog, Plot, Building, BuildingType, RemotePlayer, HomeDecorItem, PlacedHomeDecoration,
} from "@/game/types";
import { EMOTE_SET } from "@/game/types";
import { Minimap } from "@/components/Minimap";
import { CityMinimap } from "@/components/CityMinimap";
import { HomeInterior } from "@/components/HomeInterior";
import { VehicleShowroom } from "@/components/VehicleShowroom";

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
  professionSlug: string | null;
  level: number;
  wgc: number | undefined;
  gem: number | undefined;
  jobs: JobInfo[];
  announcement: Announcement;
  onSelectPlot: (plot: Plot) => void;
  homeInteriorPlot: Plot | null;
  homeDecorInventory: HomeDecorItem[];
  homeDecorations: PlacedHomeDecoration[];
  onEnterHome: (plotId: string) => void;
  onLeaveHome: () => void;
  gameStarted: boolean;
  onGameReady: () => void;
};

type Toast = { id: number; text: string; kind: "info" | "success" | "error" };
type MenuTab = "karakter" | "misi" | "warga" | "pengaturan";
type OnlineUser = { key: string; name: string };

const DIRECTIONS = ["up", "down", "left", "right", "up-left", "up-right", "down-left", "down-right"];

export function IsometricGame(props: Props) {
  const mountRef = useRef<HTMLDivElement>(null);
  const controlsRef = useRef<WorldControls | null>(null);
  const audioRef = useRef<AudioManager | null>(null);
  const channelRef = useRef<RealtimeChannel | null>(null);
  const selectRef = useRef(props.onSelectPlot);
  selectRef.current = props.onSelectPlot;
  const enterHomeRef = useRef(props.onEnterHome);
  enterHomeRef.current = props.onEnterHome;

  const [appearance, setAppearance] = useState<Appearance>(() => sanitizeAppearance({}));
  const [appearanceReady, setAppearanceReady] = useState(false);
  const [engineReady, setEngineReady] = useState(false);
  const [worldMode, setWorldMode] = useState<"3d" | "2.5d">("3d");
  const [error, setError] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuTab, setMenuTab] = useState<MenuTab>("karakter");
  const [announcementOpen, setAnnouncementOpen] = useState(false);
  const [npcDialog, setNpcDialog] = useState<NpcDialog | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [volumes, setVolumes] = useState({ master: 0.6, music: 0.5, sfx: 0.8, ambience: 0.7 });
  const [worldTime, setWorldTime] = useState<number | null>(null);
  const [connectionState, setConnectionState] = useState("Eksplorasi pribadi");
  const [onlineUsers, setOnlineUsers] = useState<OnlineUser[]>([]);
  const [chatOpen, setChatOpen] = useState(false);
  const [navigationOpen, setNavigationOpen] = useState(false);
  const [navigationStatus, setNavigationStatus] = useState("Pilih tempat tujuan");
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatDraft, setChatDraft] = useState("");
  const [playerPos, setPlayerPos] = useState({ x: 0.5, y: 0.5 });
  const [missionState, setMissionState] = useState(() => ({ missions: MISSIONS.map((m) => ({ id: m.id, progress: 0, done: false })), stars: 0 }));
  const [harvested, setHarvested] = useState(0);
  const [farmInfo, setFarmInfo] = useState<{ growing: number; grown: number } | null>(null);
  const [inVehicle, setInVehicle] = useState(false);
  const [runActive, setRunActive] = useState(false);
  const [working, setWorking] = useState(false);
  const [showroomOpen, setShowroomOpen] = useState(false);

  useEffect(() => {
    controlsRef.current?.setSuspended(Boolean(props.homeInteriorPlot) || showroomOpen || !props.gameStarted);
  }, [props.homeInteriorPlot, showroomOpen, props.gameStarted]);
  const enterHome = useCallback((plotId: string) => {
    controlsRef.current?.setSuspended(true);
    enterHomeRef.current(plotId);
  }, []);
  const leaveHome = useCallback(() => {
    controlsRef.current?.setSuspended(false);
    props.onLeaveHome();
  }, [props.onLeaveHome]);
  const enterShowroom = useCallback(() => {
    controlsRef.current?.setSuspended(true);
    setShowroomOpen(true);
  }, []);
  const leaveShowroom = useCallback(() => {
    controlsRef.current?.setSuspended(false);
    setShowroomOpen(false);
  }, []);

  const toastId = useRef(0);
  const pushToast = useCallback((text: string, kind: Toast["kind"] = "info") => {
    const id = ++toastId.current;
    setToasts((list) => [...list.slice(-3), { id, text, kind }]);
    window.setTimeout(() => setToasts((list) => list.filter((toast) => toast.id !== id)), 4200);
  }, []);

  // Kustomisasi karakter dimuat dari localStorage setelah mount (aman SSR).
  useEffect(() => {
    setAppearance(loadAppearance());
    setMissionState(getMissionProgress());
    setAppearanceReady(true);
  }, []);

  useEffect(() => {
    setWorldTime(Date.now());
    const timer = window.setInterval(() => setWorldTime(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const worldClock = getWorldClock(worldTime);

  const audio = useCallback((): AudioManager => {
    if (!audioRef.current) audioRef.current = new AudioManager();
    return audioRef.current;
  }, []);

  useEffect(() => () => {
    const manager = audioRef.current;
    audioRef.current = null;
    if (manager) void manager.dispose();
  }, []);

  const missionEvent = useCallback((id: string, amount = 1) => {
    const { completed } = advanceMission(id, amount);
    if (completed) {
      pushToast(`Misi selesai: ${completed.title} ★`, "success");
      audio().reward();
    }
    setMissionState(getMissionProgress());
  }, [audio, pushToast]);

  const stepsEvent = useCallback((deltaTiles: number) => {
    const completed = addSteps(deltaTiles);
    if (completed) {
      pushToast(`Misi selesai: ${completed.title} ★`, "success");
      audio().reward();
      setMissionState(getMissionProgress());
    }
  }, [audio, pushToast]);

  // ---- Audio ----

  const toggleSound = async () => {
    const manager = audio();
    if (soundEnabled) {
      await manager.disable();
      setSoundEnabled(false);
    } else {
      manager.setVolume("master", volumes.master);
      manager.setVolume("music", volumes.music);
      manager.setVolume("sfx", volumes.sfx);
      manager.setVolume("ambience", volumes.ambience);
      await manager.enable();
      setSoundEnabled(true);
      manager.uiTone();
    }
  };

  const changeVolume = (channel: "master" | "music" | "sfx" | "ambience", value: number) => {
    setVolumes((current) => ({ ...current, [channel]: value }));
    audio().setVolume(channel, value);
  };

  // ---- Kerja profesi (server action takeJob; cooldown divalidasi server) ----

  const runWork = useCallback(async () => {
    const job = props.jobs[0];
    if (!job) {
      pushToast("Pilih profesi dulu di dashboard untuk bisa bekerja.", "error");
      return;
    }
    setWorking(true);
    try {
      const form = new FormData();
      form.set("job", job.id);
      const result = await takeJob({}, form);
      if (result.error) pushToast(result.error, "error");
      else {
        pushToast(result.success ?? `Pekerjaan selesai. +${job.reward_wgc} WGC`, "success");
        audio().reward();
      }
    } catch {
      pushToast("Pekerjaan gagal diproses. Coba lagi.", "error");
    } finally {
      setWorking(false);
    }
  }, [audio, props.jobs, pushToast]);

  // Refs untuk hook scene agar selalu memanggil closure terbaru.
  const hooksRef = useRef<{
    pushToast: typeof pushToast;
    missionEvent: typeof missionEvent;
    stepsEvent: typeof stepsEvent;
    runWork: typeof runWork;
    chatKey: string;
    publishChat: (text: string) => void;
    presenceAppearance: () => string;
  }>({
    pushToast, missionEvent, stepsEvent, runWork,
    chatKey: "",
    publishChat: () => undefined,
    presenceAppearance: () => appearanceHash(appearance),
  });
  hooksRef.current.pushToast = pushToast;
  hooksRef.current.missionEvent = missionEvent;
  hooksRef.current.stepsEvent = stepsEvent;
  hooksRef.current.runWork = runWork;
  hooksRef.current.presenceAppearance = () => appearanceHash(appearance);

  // ---- Boot dunia (3D atau 2.5D) ----

  const bootKey = useMemo(() => [
    props.districtName,
    props.plots.length,
    props.buildings.length,
    props.constructionPlotIds.join(","),
    props.claimedPlotId ?? "",
    props.characterName,
    props.professionSlug ?? "",
    props.jobs.length,
  ].join("|"), [props.districtName, props.plots.length, props.buildings.length, props.constructionPlotIds, props.claimedPlotId, props.characterName, props.professionSlug, props.jobs.length]);

  useEffect(() => {
    if (!appearanceReady) return;
    let disposed = false;
    let game: { destroy: (removeCanvas: boolean, noReturn?: boolean) => void } | null = null;
    let disposeThreeWorld: (() => void) | null = null;
    const bootAppearance = appearance;

    async function startGame() {
      if (!mountRef.current || props.plots.length === 0) return;
      try {
        const layoutModule = await import("@/game/layout");
        if (disposed || !mountRef.current) return;
        const layout = layoutModule.computeWorldLayout({
          plots: props.plots,
          buildings: props.buildings,
          buildingTypes: props.buildingTypes,
          constructionPlotIds: props.constructionPlotIds,
          claimedPlotId: props.claimedPlotId,
        });
        if (!layout) return;

        const context: SceneContext = {
          layout,
          plots: props.plots,
          buildings: props.buildings,
          buildingTypes: props.buildingTypes,
          characterName: props.characterName,
          userId: props.userId,
          claimedPlotId: props.claimedPlotId,
          appearance: bootAppearance,
          appearanceHash: appearanceHash(bootAppearance),
          professionSlug: props.professionSlug,
          hasJobs: props.jobs.length > 0,
          hooks: {
            selectPlot: (plot) => selectRef.current(plot),
            openBoard: () => setAnnouncementOpen(true),
            npcTalk: (npc) => setNpcDialog(npc),
            toggleMenu: () => setMenuOpen((open) => !open),
            missionEvent: (id, amount) => hooksRef.current.missionEvent(id, amount),
            steps: (delta) => hooksRef.current.stepsEvent(delta),
            work: () => void hooksRef.current.runWork(),
            harvest: (total) => {
              setHarvested(total);
              hooksRef.current.pushToast(`Panen berhasil! Total panen sesi ini: ${total} 🌾`, "success");
            },
            publishPosition: (position) => publishPositionRef.current(position),
            publishEmote: (emote) => publishEmoteRef.current(emote),
            minimap: (x, y) => setPlayerPos({ x, y }),
            riverMix: (amount) => audioRef.current?.setRiverMix(amount),
            marketMix: (amount) => audioRef.current?.setMarketMix(amount),
            setDaytime: (dayTime, raining) => {
              audioRef.current?.setDaytime(dayTime);
              audioRef.current?.setRaining(raining);
              audioRef.current?.setWindCalm(getWorldClock(Date.now()).weatherIndex === 3);
            },
            sfx: (name) => {
              const manager = audioRef.current;
              if (!manager) return;
              if (name === "footstep-grass") manager.footstep("grass");
              else if (name === "footstep-road") manager.footstep("road");
              else if (name === "footstep-soil") manager.footstep("soil");
              else if (name === "ui") manager.uiTone();
              else if (name === "plant") manager.plant();
              else if (name === "harvest") manager.harvest();
              else if (name === "work") manager.work();
              else if (name === "door") manager.door();
              else if (name === "reward") manager.reward();
              else if (name === "chat") manager.chatPop();
            },
            vehicleChange: (inside) => setInVehicle(inside),
            farmChanged: (summary) => setFarmInfo({ growing: summary.growing, grown: summary.grown }),
            enterHome,
          },
        };

        if (worldMode === "3d") {
          const worldModule = await import("@/game/threeWorld");
          if (disposed || !mountRef.current) return;
          const controls = worldModule.createThreeWorld({
            container: mountRef.current,
            plots: props.plots,
            buildings: props.buildings,
            buildingTypes: props.buildingTypes,
            districtName: props.districtName,
            characterName: props.characterName,
            userId: props.userId,
            claimedPlotId: props.claimedPlotId,
            enterHome,
            enterShowroom,
            gatherMaterial: (material) => {
              if (!props.userId) { pushToast("Masuk sebagai warga untuk mengumpulkan bahan.", "error"); return; }
              const form = new FormData(); form.set("material", material);
              void gatherWorldMaterial({}, form).then((result) => {
                if (result.error) pushToast(result.error, "error");
                else { pushToast(result.success ?? "Bahan berhasil masuk ke tas.", "success"); audio().harvest(); }
              }).catch(() => pushToast("Bahan gagal dikumpulkan. Coba lagi.", "error"));
            },
            appearance: bootAppearance,
            publishPosition: context.hooks.publishPosition,
            publishEmote: context.hooks.publishEmote,
            selectPlot: context.hooks.selectPlot,
            missionEvent: context.hooks.missionEvent,
            setPlayerPos: (x, y) => setPlayerPos({ x, y }),
            onNavigationChange: setNavigationStatus,
            onReady: () => setEngineReady(true),
          });
          controlsRef.current = controls;
          disposeThreeWorld = controls.destroy;
          props.onGameReady();
          return;
        }

        const [phaserModule, sceneModule] = await Promise.all([import("phaser"), import("@/game/scene")]);
        if (disposed || !mountRef.current) return;
        const Phaser = phaserModule.default;

        const WorldScene = sceneModule.createWorldSceneClass(Phaser, context);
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
        if (process.env.NODE_ENV === "development") {
          (window as unknown as { __ngGame?: unknown }).__ngGame = game;
        }
        // Ambil kontrol setelah scene siap.
        const poll = window.setInterval(() => {
          if (disposed) { window.clearInterval(poll); return; }
          const scene = (game as unknown as { scene: { getScene: (key: string) => unknown } }).scene
            .getScene("netizen-world") as { controls?: () => WorldControls } | null;
          if (scene?.controls) {
            controlsRef.current = scene.controls();
            setEngineReady(true);
            props.onGameReady();
            window.clearInterval(poll);
          }
        }, 120);
      } catch (cause) {
        console.error("Mesin dunia gagal dimuat", cause);
        if (!disposed) setError("Dunia permainan belum dapat dimuat. Silakan muat ulang halaman.");
      }
    }

    void startGame();
    return () => {
      disposed = true;
      controlsRef.current = null;
      disposeThreeWorld?.();
      if (game) game.destroy(true);
      setEngineReady(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bootKey, appearanceReady, worldMode]);

  // Ganti appearance langsung tanpa reboot dunia.
  const updateAppearance = (patch: Partial<Appearance>) => {
    setAppearance((current) => {
      const next = sanitizeAppearance({ ...current, ...patch });
      saveAppearance(next);
      controlsRef.current?.refreshAppearance(appearanceHash(next), next);
      void channelRef.current?.track({ online: true, name: props.characterName.slice(0, 24), appearance: appearanceHash(next) });
      return next;
    });
  };

  // ---- Realtime multiplayer ----

  const publishPositionRef = useRef<(position: { x: number; y: number; direction: string; moving: boolean }) => void>(() => undefined);
  const publishEmoteRef = useRef<(emote: string) => void>(() => undefined);
  const chatRateLimit = useRef(createRateLimiter(1600));

  useEffect(() => {
    if (!props.userId) { setConnectionState("Masuk untuk multiplayer"); setOnlineUsers([]); return; }

    let disposed = false;
    const hooks = hooksRef.current;
    let channel: RealtimeChannel | null = null;
    let supabaseClient: ReturnType<typeof createClient> | null = null;
    const sessionKey = crypto.randomUUID();
    hooksRef.current.chatKey = sessionKey;
    const remotePlayers = new Map<string, RemotePlayer>();
    let lastSend = 0;
    let lastEmote = 0;

    const presenceEntry = (key: string) => {
      const entries = channel?.presenceState<Record<string, unknown>>()[key];
      if (!Array.isArray(entries)) return { name: "Warga online", appearance: "" };
      const entry = entries.find((item) => item && typeof item === "object") as Record<string, unknown> | undefined;
      const name = typeof entry?.name === "string" ? entry.name.trim().slice(0, 24) || "Warga online" : "Warga online";
      const appearanceValue = typeof entry?.appearance === "string" ? entry.appearance.slice(0, 32) : "";
      return { name, appearance: appearanceValue };
    };

    const pushChat = (message: ChatMessage) => {
      setChatMessages((list) => [...list.slice(-29), message]);
      if (message.key === sessionKey) controlsRef.current?.showChatBubble(message.text);
      else controlsRef.current?.applyRemoteChat(message.key, message.text);
      audioRef.current?.chatPop();
    };
    hooksRef.current.publishChat = (text) => {
      const censored = censorChat(text);
      if (!censored.ok) { pushToast(censored.reason ?? "Pesan tidak valid.", "error"); return; }
      if (!chatRateLimit.current()) { pushToast("Kirim pesan tidak terlalu cepat.", "error"); return; }
      const message: ChatMessage = {
        key: sessionKey,
        name: props.characterName.slice(0, 24),
        text: censored.text,
        at: Date.now(),
        self: true,
      };
      pushChat(message);
      void channel?.send({ type: "broadcast", event: "chat", payload: { key: sessionKey, text: censored.text } });
    };

    const syncRemotePlayers = () => {
      if (!channel) return;
      const presence = channel.presenceState<Record<string, unknown>>();
      const connected = new Set(Object.keys(presence));
      for (const key of remotePlayers.keys()) if (!connected.has(key)) remotePlayers.delete(key);
      setOnlineUsers([...connected].filter((key) => key !== sessionKey).map((key) => ({ key, name: presenceEntry(key).name })));
      controlsRef.current?.setRemotePlayers([...remotePlayers.values()].map((player) => ({
        ...player,
        name: presenceEntry(player.key).name,
        appearance: presenceEntry(player.key).appearance,
      })));
    };

    const publishPosition = (position: { x: number; y: number; direction: string; moving: boolean }) => {
      const now = Date.now();
      if (!channel || now - lastSend < 120) return;
      lastSend = now;
      void channel.send({ type: "broadcast", event: "position", payload: { key: sessionKey, x: position.x, y: position.y, direction: position.direction, moving: position.moving } });
    };
    publishPositionRef.current = publishPosition;
    publishEmoteRef.current = (emote) => {
      if (!channel || !EMOTE_SET.includes(emote as (typeof EMOTE_SET)[number])) return;
      const now = Date.now();
      if (now - lastEmote < 1800) return;
      lastEmote = now;
      void channel.send({ type: "broadcast", event: "emote", payload: { key: sessionKey, emote } });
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
        channelRef.current = channel;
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
            if (!DIRECTIONS.includes(String(position.direction))) return;
            if (typeof position.moving !== "boolean") return;
            const identity = presenceEntry(position.key);
            remotePlayers.set(position.key, {
              key: position.key,
              x: position.x,
              y: position.y,
              direction: String(position.direction) as RemotePlayer["direction"],
              moving: position.moving,
              name: identity.name,
              appearance: identity.appearance,
            });
            syncRemotePlayers();
          })
          .on("broadcast", { event: "emote" }, ({ payload }) => {
            if (!payload || typeof payload !== "object") return;
            const message = payload as Record<string, unknown>;
            if (typeof message.key !== "string" || message.key === sessionKey || !Object.keys(channel?.presenceState() ?? {}).includes(message.key)) return;
            if (!EMOTE_SET.includes(String(message.emote) as (typeof EMOTE_SET)[number])) return;
            controlsRef.current?.applyRemoteEmote(message.key, String(message.emote));
          })
          .on("broadcast", { event: "chat" }, ({ payload }) => {
            if (!payload || typeof payload !== "object") return;
            const message = payload as Record<string, unknown>;
            if (typeof message.key !== "string" || message.key === sessionKey || !Object.keys(channel?.presenceState() ?? {}).includes(message.key)) return;
            if (typeof message.text !== "string") return;
            const censored = censorChat(message.text);
            if (!censored.ok) return;
            const identity = presenceEntry(message.key);
            pushChat({ key: message.key, name: identity.name, text: censored.text, at: Date.now(), self: false });
          })
          .subscribe((status) => {
            if (disposed) return;
            if (status === "SUBSCRIBED") {
              setConnectionState("Terhubung");
              void channel?.track({
                online: true,
                name: props.characterName.slice(0, 24),
                appearance: hooksRef.current.presenceAppearance(),
              });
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
      channelRef.current = null;
      hooks.publishChat = () => undefined;
      if (channel && supabaseClient) void supabaseClient.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.districtId, props.userId]);

  // ---- Kontrol sentuh ----

  const setJoystick = (event: React.PointerEvent<HTMLButtonElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - (rect.left + rect.width / 2)) / (rect.width * 0.36);
    const y = (event.clientY - (rect.top + rect.height / 2)) / (rect.height * 0.36);
    const length = Math.max(1, Math.hypot(x, y));
    controlsRef.current?.setTouch(x / length, y / length);
  };
  const stopJoystick = () => controlsRef.current?.setTouch(0, 0);

  const sendChat = () => {
    hooksRef.current.publishChat(chatDraft);
    setChatDraft("");
  };

  const plotOrigin = useMemo(() => ({
    minX: Math.min(...props.plots.map((plot) => plot.grid_x)),
    minY: Math.min(...props.plots.map((plot) => plot.grid_y)),
  }), [props.plots]);
  const mapSize = useMemo(() => ({
    columns: Math.max(...props.plots.map((plot) => plot.grid_x)) - plotOrigin.minX + 1 + MAP_EDGE * 2,
    rows: Math.max(...props.plots.map((plot) => plot.grid_y)) - plotOrigin.minY + 1 + MAP_EDGE * 2,
  }), [props.plots, plotOrigin]);
  const minimapLayout = useMemo(() => computeWorldLayout({
    plots: props.plots,
    buildings: props.buildings,
    buildingTypes: props.buildingTypes,
    constructionPlotIds: props.constructionPlotIds,
    claimedPlotId: props.claimedPlotId,
  }), [props.plots, props.buildings, props.buildingTypes, props.constructionPlotIds, props.claimedPlotId]);
  const navigationDestinations = useMemo(() => {
    const destinations = [
      { id: "shop", label: "Toko Perkakas", detail: "Perlengkapan kota" },
      { id: "showroom", label: "Showroom Kendaraan", detail: "Mobil dan motor" },
    ];
    const home = props.plots.find((plot) => plot.id === props.claimedPlotId);
    if (home && props.buildings.some((building) => building.plot_id === home.id && building.owner_id === props.userId)) {
      destinations.push({ id: `home:${home.id}`, label: `Rumahku · ${home.plot_code}`, detail: "Kembali ke rumah" });
    }
    return destinations;
  }, [props.plots, props.buildings, props.claimedPlotId, props.userId]);
  const personalHome = props.plots.find((plot) => plot.id === props.claimedPlotId && plot.owner_id === props.userId && props.buildings.some((building) => building.plot_id === plot.id && building.owner_id === props.userId));

  const appearanceField = (
    label: string,
    field: keyof Appearance,
    count: number,
    labels: readonly string[],
  ) => (
    <label className="studio-field">
      <small>{label}</small>
      <select
        value={appearance[field]}
        onChange={(event) => updateAppearance({ [field]: Number(event.target.value) })}
      >
        {Array.from({ length: count }, (_, index) => (
          <option key={index} value={index}>{labels[index] ?? `Model ${index + 1}`}</option>
        ))}
      </select>
    </label>
  );

  return <div className={`game-shell ${props.homeInteriorPlot || showroomOpen ? "home-open" : ""} ${worldMode === "3d" ? "world-mode-3d" : "world-mode-isometric"}`}>
    <div className="game-canvas" ref={mountRef} aria-label={`Dunia ${worldMode === "3d" ? "3D" : "isometrik"} ${props.districtName}`} />
    {props.homeInteriorPlot && <HomeInterior
      plotId={props.homeInteriorPlot.id}
      plotCode={props.homeInteriorPlot.plot_code}
      characterName={props.characterName}
      inventoryDecor={props.homeDecorInventory}
      decorations={props.homeDecorations}
      onExit={leaveHome}
    />}
    {showroomOpen && <VehicleShowroom onExit={leaveShowroom} />}
    {!engineReady && !error && <div className="game-loading"><div className="loading-card"><span className="loading-emblem"><img src="/netizen-gakure-emblem.png" alt=""/></span><small>NETIZEN GAKURE</small><b>Menyiapkan dunia</b><span>{props.districtName} · membangun lingkungan permainan</span><i className="loading-meter"><i/></i><em>MEMUAT PETA · WARGA · SUASANA</em></div></div>}
    {error && <div className="game-error" role="alert">{error}</div>}

    <div className="game-hud">
      <div className="game-hud-identity"><b>{props.characterName}</b><small>{props.professionName ?? "Warga"} · Lv. {props.level}</small></div>
      <div className="game-hud-balance">🟡 {props.wgc === undefined ? "—" : new Intl.NumberFormat("id-ID").format(props.wgc)} WGC</div>
      <div className="game-hud-balance">💎 {props.gem === undefined ? "—" : new Intl.NumberFormat("id-ID").format(props.gem)} GEM</div>
      <div className="game-connection"><i /> {connectionState}{onlineUsers.length > 0 ? ` · ${onlineUsers.length + 1}` : ""}</div>
    </div>

    <div className="game-title">
      <small>DUNIA MILIK WARGA</small>
      <b>{props.districtName}</b>
      <span className="game-clock">{worldClock.weather} · {worldClock.period} · {worldClock.time}</span>
      {(harvested > 0 || missionState.stars > 0 || (farmInfo && (farmInfo.growing > 0 || farmInfo.grown > 0))) && (
        <span className="game-clock">★ {missionState.stars}{harvested > 0 ? ` · 🌾 ${harvested}` : ""}{farmInfo && (farmInfo.growing + farmInfo.grown) > 0 ? ` · 🌱 ${farmInfo.grown} siap` : ""}</span>
      )}
    </div>

    <div className="game-minimap">
      <Minimap
        columns={mapSize.columns}
        rows={mapSize.rows}
        plots={props.plots}
        plotOrigin={plotOrigin}
        edge={MAP_EDGE}
        playerPos={playerPos}
        roadRoutes={minimapLayout?.roadRoutes.map((route) => route.map((point) => minimapLayout.gridAt(point.x, point.y))) ?? []}
        riverPath={minimapLayout?.riverPath.map((point) => minimapLayout.gridAt(point.x, point.y)) ?? []}
        bridges={minimapLayout?.bridges.map((bridge) => ({ ...minimapLayout.gridAt(bridge.x, bridge.y), angle: bridge.angle })) ?? []}
        pois={minimapLayout?.pois ?? []}
      />
    </div>

    {worldMode === "3d" && !navigationOpen && <CityMinimap plots={props.plots} buildings={props.buildings} playerPos={playerPos} />}

    <div className="game-tools">
      <button className="game-mode-toggle" type="button" aria-label={worldMode === "3d" ? "Beralih ke peta isometrik" : "Beralih ke dunia 3D"} onClick={() => setWorldMode((mode) => mode === "3d" ? "2.5d" : "3d")}>{worldMode === "3d" ? "2D" : "3D"}</button>
      <button type="button" aria-label="Buka navigasi tujuan" aria-pressed={navigationOpen} onClick={() => setNavigationOpen((open) => !open)}>➤</button>
      <button type="button" aria-label="Perbesar dunia" onClick={() => controlsRef.current?.zoom(0.12)}>＋</button>
      <button type="button" aria-label="Perkecil dunia" onClick={() => controlsRef.current?.zoom(-0.12)}>−</button>
      <button type="button" aria-label={soundEnabled ? "Matikan suara dunia" : "Aktifkan suara dunia"} aria-pressed={soundEnabled} onClick={() => void toggleSound()}>{soundEnabled ? "♫" : "♪"}</button>
      {props.userId && <button type="button" aria-label="Buka chat warga" aria-pressed={chatOpen} onClick={() => setChatOpen((open) => !open)}>✉</button>}
      <button type="button" aria-label="Buka menu permainan" onClick={() => setMenuOpen((open) => !open)}>☰</button>
    </div>

    {navigationOpen && <div className="game-nav-panel" aria-label="Navigasi tujuan">
      <div><b>Navigasi Kota</b><button type="button" aria-label="Tutup navigasi" onClick={() => setNavigationOpen(false)}>×</button></div>
      <small>{navigationStatus}</small>
      <button type="button" onClick={() => { enterShowroom(); setNavigationOpen(false); }}><span>🚘</span><b>Masuk ke showroom</b><small>Lihat dan pilih model mobil atau motor</small></button>
      {personalHome && <button type="button" onClick={() => { enterHome(personalHome.id); setNavigationOpen(false); }}><span>⌂</span><b>Masuk ke rumah pribadi</b><small>Buka interior rumahmu sekarang</small></button>}
      {navigationDestinations.map((destination) => <button key={destination.id} type="button" onClick={() => {
        if (worldMode !== "3d" || !controlsRef.current?.navigateTo) {
          setNavigationStatus("Navigasi otomatis tersedia di mode 3D");
          return;
        }
        controlsRef.current.navigateTo(destination);
        setNavigationOpen(false);
      }}><span>⌖</span><b>{destination.label}</b><small>{destination.detail}</small></button>)}
      <small>Panah, WASD, atau joystick menghentikan navigasi otomatis.</small>
    </div>}

    <div className="game-toasts" aria-live="polite">
      {toasts.map((toast) => <div key={toast.id} className={`game-toast ${toast.kind}`}>{toast.text}</div>)}
    </div>

    <div className="desktop-game-help">WASD / ↑ ↓ ← → bergerak · Shift lari · E interaksi (bahan alam, rumah, NPC, kendaraan) · Esc menu</div>

    <div className="mobile-game-controls">
      <button className="virtual-joystick" type="button" aria-label="Joystick gerak"
        onPointerDown={(event) => { event.currentTarget.setPointerCapture(event.pointerId); setJoystick(event); }}
        onPointerMove={(event) => { if (event.currentTarget.hasPointerCapture(event.pointerId)) setJoystick(event); }}
        onPointerUp={stopJoystick} onPointerCancel={stopJoystick}><span>✥</span></button>
      <div className="mobile-game-actions">
        <button className={`game-run ${runActive ? "active" : ""}`} type="button" aria-pressed={runActive}
          onClick={() => setRunActive((active) => { controlsRef.current?.setTouchRun(!active); return !active; })}>»<small>LARI</small></button>
        <button className="game-interact" type="button" aria-label={inVehicle ? "Keluar dari mobil" : "Interaksi"} onClick={() => controlsRef.current?.interact()}>E<br /><small>{inVehicle ? "KELUAR" : "INTERAKSI"}</small></button>
      </div>
    </div>

    {props.userId && <div className="game-emotes" aria-label="Sapa warga di sekitar">
      {EMOTE_SET.map((emote) => (
        <button key={emote} type="button" aria-label={`Kirim emote ${emote}`} title={`Kirim ${emote}`}
          onClick={() => { publishEmoteRef.current(emote); controlsRef.current?.showChatBubble(emote); }}>{emote}</button>
      ))}
    </div>}

    {chatOpen && props.userId && <div className="game-chat" role="log" aria-label="Chat warga">
      <div className="game-chat-log">
        {chatMessages.length === 0 && <p className="game-chat-empty">Belum ada pesan. Sapa warga lain!</p>}
        {chatMessages.map((message, index) => (
          <p key={index} className={message.self ? "self" : ""}><b>{message.self ? "Kamu" : message.name}</b>{message.text}</p>
        ))}
      </div>
      <div className="game-chat-input">
        <input
          value={chatDraft}
          maxLength={140}
          placeholder="Tulis pesan…"
          aria-label="Tulis pesan chat"
          onChange={(event) => setChatDraft(event.target.value)}
          onKeyDown={(event) => { if (event.key === "Enter") sendChat(); }}
        />
        <button type="button" onClick={sendChat} aria-label="Kirim pesan">➤</button>
      </div>
    </div>}

    {npcDialog && <div className="game-menu game-citizen" role="dialog" aria-modal="true" aria-label={`Percakapan dengan ${npcDialog.name}`}>
      <button className="game-dialog-close" type="button" aria-label="Tutup percakapan" onClick={() => setNpcDialog(null)}>×</button>
      <small>{npcDialog.role.toUpperCase()}</small>
      <b>{npcDialog.name}</b>
      <p>“{npcDialog.line}”</p>
      <button type="button" onClick={() => setNpcDialog(null)}>Lanjutkan</button>
    </div>}

    {announcementOpen && <div className="game-menu game-announcement" role="dialog" aria-modal="true" aria-label="Papan pengumuman negara">
      <button className="game-dialog-close" type="button" aria-label="Tutup pengumuman" onClick={() => setAnnouncementOpen(false)}>×</button>
      <small>PAPAN PENGUMUMAN NEGARA</small>
      <b>{props.announcement?.title ?? "Belum ada pengumuman"}</b>
      <p>{props.announcement?.body ?? "Pengumuman terbaru akan muncul di sini."}</p>
      <button type="button" onClick={() => setAnnouncementOpen(false)}>Tutup</button>
    </div>}

    {menuOpen && <div className="game-menu game-panel" role="dialog" aria-label="Menu permainan">
      <button className="game-dialog-close" type="button" aria-label="Tutup menu" onClick={() => setMenuOpen(false)}>×</button>
      <div className="game-tabs" role="tablist">
        {([["karakter", "Karakter"], ["misi", `Misi ★${missionState.stars}`], ["warga", `Warga (${onlineUsers.length})`], ["pengaturan", "Audio"]] as [MenuTab, string][]).map(([tab, tabLabel]) => (
          <button key={tab} type="button" role="tab" aria-selected={menuTab === tab} className={menuTab === tab ? "active" : ""} onClick={() => setMenuTab(tab)}>{tabLabel}</button>
        ))}
      </div>

      {menuTab === "karakter" && <div className="game-studio">
        <small>SESUAIKAN WARGAMU — langsung terlihat oleh warga lain</small>
        <div className="studio-grid">
          {appearanceField("Warna kulit", "skin", SKIN_TONES.length, APPEARANCE_LABELS.skin)}
          {appearanceField("Gaya rambut", "hairStyle", HAIR_STYLE_COUNT, APPEARANCE_LABELS.hairStyle)}
          {appearanceField("Warna rambut", "hairColor", HAIR_COLORS.length, APPEARANCE_LABELS.hairColor)}
          {appearanceField("Warna pakaian", "outfitColor", OUTFIT_COLORS.length, APPEARANCE_LABELS.outfitColor)}
          {appearanceField("Model pakaian", "outfitStyle", OUTFIT_STYLE_COUNT, APPEARANCE_LABELS.outfitStyle)}
          {appearanceField("Aksesori", "accessory", ACCESSORY_COUNT, APPEARANCE_LABELS.accessory)}
          {appearanceField("Sepatu", "shoes", SHOE_COLORS.length, APPEARANCE_LABELS.shoes)}
        </div>
      </div>}

      {menuTab === "misi" && <div className="game-missions">
        <small>MISI HARIAN — diatur ulang setiap hari</small>
        {MISSIONS.map((mission) => {
          const state = missionState.missions.find((item) => item.id === mission.id);
          const progress = state?.progress ?? 0;
          return (
            <div key={mission.id} className={`mission ${state?.done ? "done" : ""}`}>
              <span>{state?.done ? "✓" : "○"} {mission.title}</span>
              <b>{progress}/{mission.target}</b>
            </div>
          );
        })}
        <p className="mission-note">Hadiah bintang bersifat progres lokal; hadiah WGC hanya dari pekerjaan resmi negara.</p>
      </div>}

      {menuTab === "warga" && <div className="game-online">
        <small>WARGA ONLINE DI DISTRIK INI</small>
        {onlineUsers.length === 0 && <p>Belum ada warga lain yang online. Ajak temanmu masuk!</p>}
        {onlineUsers.map((user) => (
          <div key={user.key} className="online-row">
            <span className="online-dot" /> <b>{user.name}</b>
            <button type="button" onClick={() => publishEmoteRef.current("👋")}>Sapa 👋</button>
          </div>
        ))}
        <Link className="friends-shortcut" href="/friends">Kelola daftar teman ↗</Link>
      </div>}

      {menuTab === "pengaturan" && <div className="game-settings">
        <small>AUDIO DUNIA</small>
        {(["master", "music", "sfx", "ambience"] as const).map((channel) => (
          <label key={channel} className="setting-row">
            <span>{{ master: "Volume utama", music: "Musik", sfx: "Efek suara", ambience: "Suasana" }[channel]}</span>
            <input type="range" min={0} max={1} step={0.05} value={volumes[channel]} onChange={(event) => changeVolume(channel, Number(event.target.value))} />
          </label>
        ))}
        <button type="button" onClick={() => void toggleSound()}>{soundEnabled ? "Matikan semua suara" : "Aktifkan suara"}</button>
      </div>}

      <div className="game-menu-actions">
        <Link href={props.userId ? "/market" : "/login"}>{props.userId ? "Tas & Pasar" : "Masuk untuk membuka pasar"}</Link>
        <Link href={props.userId ? "/dashboard" : "/login"}>{props.userId ? "Dashboard warga" : "Masuk sebagai warga"}</Link>
        <button type="button" onClick={() => setMenuOpen(false)}>Kembali bermain</button>
      </div>
    </div>}

    {working && <div className="game-working">Menyelesaikan pekerjaan…</div>}
  </div>;
}
