// WorldScene — inti permainan Netizen Gakure (Phaser 3).
// Mencakup: movement 8 arah + lari, kamera, collision, kendaraan, NPC,
// day/night, cuaca (cerah/mendung/hujan/kabut), lampu malam, bertani,
// kerja profesi di tempat kerja, duduk di bangku, interaksi papan & petak,
// serta sinkronisasi pemain remote (posisi, appearance, emote, chat).

import type * as PhaserNS from "phaser";
import { Appearance, appearanceFromHash } from "./appearance";
import { applyPoseTexture, applyStandTexture, ensureCharacterTextures } from "./character";
import { drawWorld } from "./draw";
import { WorldLayout } from "./layout";
import { NpcManager, NpcPublicInfo, createNpcDefs } from "./npcs";
import { getWorldClock } from "./time";
import {
  Building, BuildingType, Direction, LocalPosition, Plot, RemotePlayer, directionFromDelta,
} from "./types";

export interface SceneHooks {
  selectPlot: (plot: Plot) => void;
  openBoard: () => void;
  npcTalk: (npc: NpcPublicInfo) => void;
  toggleMenu: () => void;
  missionEvent: (id: string, amount?: number) => void;
  steps: (deltaTiles: number) => void;
  work: () => void;
  harvest: (total: number) => void;
  publishPosition: (position: LocalPosition) => void;
  publishEmote: (emote: string) => void;
  minimap: (x01: number, y01: number) => void;
  riverMix: (amount: number) => void;
  marketMix: (amount: number) => void;
  setDaytime: (dayTime: boolean, raining: boolean) => void;
  sfx: (name: "footstep-grass" | "footstep-road" | "footstep-soil" | "ui" | "plant" | "harvest" | "work" | "door" | "reward" | "chat") => void;
  vehicleChange: (inVehicle: boolean) => void;
  farmChanged: (summary: { growing: number; grown: number; harvested: number }) => void;
  enterHome: (plotId: string) => void;
}

export interface SceneContext {
  layout: WorldLayout;
  plots: Plot[];
  buildings: Building[];
  buildingTypes: BuildingType[];
  characterName: string;
  userId: string | null;
  claimedPlotId: string | null;
  appearance: Appearance;
  appearanceHash: string;
  professionSlug: string | null;
  hasJobs: boolean;
  hooks: SceneHooks;
}

export interface WorldControls {
  zoom: (amount: number) => void;
  navigateTo?: (destination: { id: string; label: string }) => void;
  interact: () => void;
  setTouch: (x: number, y: number) => void;
  setTouchRun: (active: boolean) => void;
  setRemotePlayers: (players: RemotePlayer[]) => void;
  applyRemoteEmote: (key: string, emote: string) => void;
  applyRemoteChat: (key: string, text: string) => void;
  refreshAppearance: (hash: string, appearance: Appearance) => void;
  showChatBubble: (text: string) => void;
  setSuspended: (suspended: boolean) => void;
}

interface TrafficCar {
  sprite: PhaserNS.GameObjects.Container;
  route: { x: number; y: number }[];
  segmentLengths: number[];
  routeLength: number;
  distance: number;
  speed: number;
  direction: 1 | -1;
  laneOffset: number;
}

interface RemoteActor {
  sprite: PhaserNS.GameObjects.Image;
  label: PhaserNS.GameObjects.Text;
  bubble: PhaserNS.GameObjects.Text | null;
  targetX: number; targetY: number;
  direction: Direction;
  moving: boolean;
  walkClock: number;
  name: string;
  appearance: string;
}

interface FarmPlot {
  stage: 0 | 1 | 2; // kosong, tumbuh, siap panen
  plantedAt: number;
  sprite: PhaserNS.GameObjects.Graphics | null;
}

const WALK_SPEED = 3.1;
const RUN_SPEED = 5.4;
const CAR_SPEED = 8.5;
const FARM_GROW_MS = 45_000;
const WORK_DURATION_MS = 2_400;

/** Petak kerja per profesi; fallback lapangan untuk profesi lain. */
const WORKPLACE_BY_PROFESSION: Record<string, string> = {
  petani: "farm",
  pengumpul: "forest",
  pengrajin: "workshop",
};

export function createWorldSceneClass(Phaser: typeof PhaserNS, ctx: SceneContext) {
  const { layout, hooks } = ctx;
  const { pointAt } = layout;
  const key = (x: number, y: number) => `${x}:${y}`;

  class WorldScene extends Phaser.Scene {
    private player!: PhaserNS.GameObjects.Image;
    private nameTag!: PhaserNS.GameObjects.Text;
    private keys: Record<string, { isDown: boolean }> = {};
    private gridX = layout.spawn.x;
    private gridY = layout.spawn.y;
    private facing: Direction = "down";
    private walkClock = 0;
    private footstepClock = 0;
    private stepAccumulator = 0;
    private sittingBench: { x: number; y: number } | null = null;
    private working = false;
    private workClock = 0;
    private waveClock = 0;
    private localBubble: PhaserNS.GameObjects.Text | null = null;

    private appearanceHash = ctx.appearanceHash;
    private appearance = ctx.appearance;

    private sunGlow!: PhaserNS.GameObjects.Arc;
    private sun!: PhaserNS.GameObjects.Arc;
    private moon!: PhaserNS.GameObjects.Arc;
    private nightOverlay!: PhaserNS.GameObjects.Rectangle;
    private fogOverlay!: PhaserNS.GameObjects.Rectangle;
    private lastSkyUpdate = 0;
    private weatherClouds: PhaserNS.GameObjects.Graphics[] = [];
    private rainDrops: PhaserNS.GameObjects.Line[] = [];
    private lampGlows: PhaserNS.GameObjects.Image[] = [];

    private npcs: NpcManager | null = null;
    private trafficCars: TrafficCar[] = [];
    private drivingCar: TrafficCar | null = null;
    private farm = new Map<string, FarmPlot>();
    private harvestedTotal = 0;

    private remoteActors = new Map<string, RemoteActor>();
    private publishClock = 0;
    private minimapClock = 0;
    private lastPublished: LocalPosition | null = null;

    constructor() { super("netizen-world"); }

    create() {
      const refs = drawWorld(Phaser, this, layout, ctx.plots, ctx.buildingTypes);
      this.lampGlows = refs.lampGlows;
      for (const tile of layout.farmTiles) this.farm.set(tile.key, { stage: 0, plantedAt: 0, sprite: null });

      // Matahari / bulan.
      this.sunGlow = this.add.circle(0, 0, 32, 0xf2d887, 0.2).setDepth(3);
      this.sun = this.add.circle(0, 0, 18, 0xffedb0, 1).setDepth(4);
      this.moon = this.add.circle(0, 0, 13, 0xf4f0dc, 1).setDepth(4);

      this.createTraffic();
      this.createCharacter();
      this.npcs = new NpcManager(Phaser, this, layout, createNpcDefs(layout));

      // Overlay malam (multiply) dan kabut (screen ringan).
      this.nightOverlay = this.add.rectangle(0, 0, layout.worldWidth, layout.worldHeight, 0x17243c, 1)
        .setOrigin(0).setDepth(layout.worldHeight + 100).setBlendMode(Phaser.BlendModes.MULTIPLY);
      this.fogOverlay = this.add.rectangle(0, 0, layout.worldWidth, layout.worldHeight, 0xdfe6d7, 1)
        .setOrigin(0).setDepth(layout.worldHeight + 105).setAlpha(0);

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
        cloud.setPosition(layout.worldWidth * (0.14 + index * 0.34), 68 + (index % 2) * 38).setDepth(5).setAlpha(0);
        return cloud;
      });
      this.rainDrops = Array.from({ length: 42 }, () => this.add.line(
        Math.random() * layout.worldWidth,
        Math.random() * layout.worldHeight,
        0, 0, -5, 15, 0xe6f1ef, 0.34,
      ).setOrigin(0, 0).setDepth(layout.worldHeight + 110).setVisible(false));

      this.updateTimeOfDay(Date.now(), true);

      this.cameras.main.setBounds(0, 0, layout.worldWidth, layout.worldHeight);
      this.cameras.main.setZoom(window.matchMedia("(max-width: 760px)").matches ? 0.88 : 1.05);
      this.cameras.main.startFollow(this.player, true, 0.12, 0.12);
      this.cameras.main.setDeadzone(120, 90);

      this.keys = this.input.keyboard?.addKeys("W,A,S,D,UP,DOWN,LEFT,RIGHT,E,ESC,SHIFT", false) as Record<string, { isDown: boolean }> ?? {};
      this.input.on("pointerdown", (pointer: { x: number; y: number }) => {
        const worldPoint = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
        for (const [actorKey, actor] of this.remoteActors) {
          if (Math.abs(worldPoint.x - actor.sprite.x) < 25 && worldPoint.y >= actor.sprite.y - 60 && worldPoint.y <= actor.sprite.y + 6) {
            hooks.sfx("ui");
            hooks.publishEmote("👋");
            this.showLocalBubble("👋");
            hooks.missionEvent("greet");
            void actorKey;
            return;
          }
        }
        const grid = layout.gridAt(worldPoint.x, worldPoint.y);
        const x = Math.round(grid.x); const y = Math.round(grid.y);
        const plot = layout.plotsByTile.get(key(x, y));
        if (plot) { hooks.sfx("ui"); hooks.selectPlot(plot); }
        else if (layout.boardTile && Math.hypot(x - layout.boardTile.x, y - layout.boardTile.y) < 0.9) {
          hooks.sfx("ui"); this.openBoardPanel();
        }
      });
      this.input.keyboard?.on("keydown-E", () => this.interactNearby());
      this.input.keyboard?.on("keydown-ESC", () => hooks.toggleMenu());
    }

    controls(): WorldControls {
      return {
        zoom: (amount) => this.cameras.main.setZoom(Phaser.Math.Clamp(this.cameras.main.zoom + amount, 0.62, 1.55)),
        interact: () => this.interactNearby(),
        setTouch: (x, y) => { this.touchVector = { x, y }; },
        setTouchRun: (active) => { this.touchRun = active; },
        showChatBubble: (text) => this.showLocalBubble(text),
        setSuspended: (suspended) => { if (suspended) this.scene.pause(); else this.scene.resume(); },
        setRemotePlayers: (players) => this.setRemotePlayers(players),
        applyRemoteEmote: (emoteKey, emote) => {
          const actor = this.remoteActors.get(emoteKey);
          if (actor) this.showActorBubble(actor, emote);
        },
        applyRemoteChat: (chatKey, text) => {
          const actor = this.remoteActors.get(chatKey);
          if (actor) this.showActorBubble(actor, text.length > 36 ? text.slice(0, 35) + "…" : text);
        },
        refreshAppearance: (hash, appearance) => {
          this.appearanceHash = hash;
          this.appearance = appearance;
          ensureCharacterTextures(Phaser, this, hash, appearance);
          applyStandTexture(this.player, hash, this.facing, 0);
        },
      };
    }

    private createCharacter() {
      ensureCharacterTextures(Phaser, this, this.appearanceHash, this.appearance);
      const start = pointAt(this.gridX, this.gridY);
      this.player = this.add.image(start.x, start.y, "").setOrigin(0.5, 0.86).setDepth(start.y + 15);
      applyStandTexture(this.player, this.appearanceHash, "down", 0);
      this.nameTag = this.add.text(start.x, start.y - 48, ctx.characterName, {
        fontFamily: "Arial", fontSize: "12px", color: "#fff9e9",
        backgroundColor: "#174c36", padding: { x: 7, y: 4 }, fontStyle: "bold",
      }).setOrigin(0.5, 1).setDepth(start.y + 18);
    }

    private createTraffic() {
      const route = layout.roadRoutes[0];
      const segmentLengths = route.slice(1).map((point, index) => Math.hypot(point.x - route[index].x, point.y - route[index].y));
      const routeLength = segmentLengths.reduce((total, length) => total + length, 0);
      const paintCar = (color: number) => {
        const sprite = this.add.container(0, 0);
        const car = this.add.graphics();
        car.fillStyle(0x24302c, 0.22); car.fillEllipse(1, 5, 56, 31);
        car.fillStyle(0x202422, 1);
        car.fillRoundedRect(-22, -14, 10, 6, 2); car.fillRoundedRect(12, -14, 10, 6, 2);
        car.fillRoundedRect(-22, 8, 10, 6, 2); car.fillRoundedRect(12, 8, 10, 6, 2);
        car.fillStyle(color, 1); car.fillRoundedRect(-25, -12, 50, 24, 7);
        car.fillStyle(0xffffff, 0.14); car.fillRoundedRect(-21, -10, 42, 4, 3);
        car.fillStyle(0x243b42, 1); car.fillRoundedRect(-10, -9, 21, 18, 5);
        car.fillStyle(0x9cc5c8, 0.88); car.fillRoundedRect(-7, -7, 15, 14, 4);
        car.fillStyle(0xfff0b0, 1); car.fillRoundedRect(22, -8, 3, 5, 1); car.fillRoundedRect(22, 3, 3, 5, 1);
        car.fillStyle(0xe96d53, 1); car.fillRoundedRect(-25, -8, 3, 5, 1); car.fillRoundedRect(-25, 3, 3, 5, 1);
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
        // Arus berlawanan bergerak di sisi jalan masing-masing.
        laneOffset: car.direction * 9,
      }));
      this.updateTraffic(0);
    }

    private updateTraffic(delta: number) {
      for (const vehicle of this.trafficCars) {
        if (vehicle === this.drivingCar) continue;
        if (vehicle.speed <= 0) continue;
        vehicle.distance = ((vehicle.distance + (delta * vehicle.speed) / 1000 * vehicle.direction) % vehicle.routeLength + vehicle.routeLength) % vehicle.routeLength;
        this.placeVehicle(vehicle);
      }
    }

    private placeVehicle(vehicle: TrafficCar) {
      let remaining = vehicle.distance;
      let segment = 0;
      while (segment < vehicle.segmentLengths.length - 1 && remaining > vehicle.segmentLengths[segment]) {
        remaining -= vehicle.segmentLengths[segment];
        segment++;
      }
      const from = vehicle.route[segment]; const to = vehicle.route[segment + 1];
      const ratio = vehicle.segmentLengths[segment] ? remaining / vehicle.segmentLengths[segment] : 0;
      const centerX = Phaser.Math.Linear(from.x, to.x, ratio);
      const centerY = Phaser.Math.Linear(from.y, to.y, ratio);
      const segmentLength = vehicle.segmentLengths[segment] || 1;
      const normalX = -(to.y - from.y) / segmentLength;
      const normalY = (to.x - from.x) / segmentLength;
      const x = centerX + normalX * vehicle.laneOffset;
      const y = centerY + normalY * vehicle.laneOffset;
      vehicle.sprite.setPosition(x, y)
        .setRotation(Math.atan2(to.y - from.y, to.x - from.x) + (vehicle.direction < 0 ? Math.PI : 0))
        .setDepth(y + 11);
    }

    // ---- Waktu & cuaca ----

    private updateTimeOfDay(now: number, force = false) {
      if (!force && now - this.lastSkyUpdate < 5000) return;
      this.lastSkyUpdate = now;
      const clock = getWorldClock(now);
      const progress = (now % (24 * 60 * 1000)) / (24 * 60 * 1000);
      const night = 0.3 * (1 - clock.daylight);
      const weatherDim = clock.weatherIndex === 1 ? 0.05 : clock.weatherIndex === 2 ? 0.12 : clock.weatherIndex === 3 ? 0.04 : 0;
      const sunProgress = Phaser.Math.Clamp((clock.hour - 5) / 14, 0, 1);
      const sunX = layout.worldWidth * (0.08 + sunProgress * 0.84);
      const sunY = 145 - Math.sin(sunProgress * Math.PI) * 105;
      const moonProgress = (progress + 0.5) % 1;
      const moonX = layout.worldWidth * (0.08 + moonProgress * 0.84);
      const moonY = 145 - Math.sin(moonProgress * Math.PI) * 105;
      this.sunGlow.setPosition(sunX, sunY).setAlpha(0.08 + clock.daylight * 0.18).setVisible(clock.daylight > 0.04);
      this.sun.setPosition(sunX, sunY).setAlpha(clock.daylight).setVisible(clock.daylight > 0.04);
      this.moon.setPosition(moonX, moonY).setAlpha(night / 0.3).setVisible(night > 0.14);
      this.nightOverlay.setAlpha(Math.min(0.42, night + weatherDim));
      this.fogOverlay.setAlpha(clock.weatherIndex === 3 ? 0.05 + (1 - clock.daylight) * 0.025 : 0);
      // Lampu mulai menyala bertahap saat senja dan tetap terlihat di atas tint malam.
      const lampAlpha = Phaser.Math.Clamp((0.34 - clock.daylight) / 0.34, 0, 1) * 0.82;
      for (const glow of this.lampGlows) {
        if (Math.abs(glow.alpha - lampAlpha) > 0.03) glow.setAlpha(lampAlpha);
      }
      hooks.setDaytime(!clock.isNight, clock.weatherIndex === 2);
    }

    private updateWeather(now: number, delta: number) {
      const weatherIndex = getWorldClock(now).weatherIndex;
      const raining = weatherIndex === 2;
      const cloudAlpha = weatherIndex === 1 ? 0.82 : raining ? 0.55 : weatherIndex === 3 ? 0.3 : 0;
      for (const cloud of this.weatherClouds) {
        const nextX = cloud.x + delta * 0.008;
        cloud.setPosition(nextX > layout.worldWidth + 45 ? -45 : nextX, cloud.y);
        if (Math.abs(cloud.alpha - cloudAlpha) > 0.02) cloud.setAlpha(cloudAlpha);
      }
      for (const drop of this.rainDrops) {
        if (drop.visible !== raining) drop.setVisible(raining);
        if (!raining) continue;
        const nextY = drop.y + delta * 0.62;
        if (nextY > layout.worldHeight) drop.setPosition(Math.random() * layout.worldWidth, -18);
        else drop.setPosition(drop.x - delta * 0.12, nextY);
      }
    }

    // ---- Pertanian ----

    private updateFarm(now: number) {
      let changed = false;
      for (const [tileKey, plot] of this.farm) {
        if (plot.stage === 1 && now - plot.plantedAt >= FARM_GROW_MS) {
          plot.stage = 2;
          this.paintCrop(tileKey, plot, true);
          changed = true;
        }
      }
      if (changed) this.emitFarmSummary();
    }

    private paintCrop(tileKey: string, plot: FarmPlot, grown: boolean) {
      const [x, y] = tileKey.split(":").map(Number);
      const point = pointAt(x, y);
      plot.sprite?.destroy();
      const crop = this.add.graphics({ x: point.x, y: point.y });
      if (grown) {
        for (const [cx, cy] of [[-14, -2], [0, 4], [14, -2], [-7, 8], [7, 8]] as [number, number][]) {
          crop.fillStyle(0x4f805b, 1);
          crop.fillTriangle(cx, cy - 12, cx - 5, cy, cx + 5, cy);
          crop.fillStyle(0xe0b64e, 1);
          crop.fillCircle(cx, cy - 8, 2.2);
        }
      } else {
        for (const [cx, cy] of [[-14, 0], [0, 5], [14, 0], [-7, 9], [7, 9]] as [number, number][]) {
          crop.fillStyle(0x6fa066, 1);
          crop.fillTriangle(cx, cy - 6, cx - 3, cy, cx + 3, cy);
        }
      }
      crop.setDepth(point.y + 1);
      plot.sprite = crop;
    }

    private emitFarmSummary() {
      let growing = 0; let grown = 0;
      for (const plot of this.farm.values()) {
        if (plot.stage === 1) growing++;
        else if (plot.stage === 2) grown++;
      }
      hooks.farmChanged({ growing, grown, harvested: this.harvestedTotal });
    }

    private farmInteract(): boolean {
      const near = layout.farmTiles
        .map((tile) => ({ tile, distance: Math.hypot(tile.x - this.gridX, tile.y - this.gridY) }))
        .sort((a, b) => a.distance - b.distance)[0];
      if (!near || near.distance > 1.3) return false;
      const plot = this.farm.get(near.tile.key);
      if (!plot) return false;
      if (plot.stage === 0) {
        plot.stage = 1;
        plot.plantedAt = Date.now();
        this.paintCrop(near.tile.key, plot, false);
        hooks.sfx("plant");
        this.startWaveLike("work");
        this.emitFarmSummary();
        return true;
      }
      if (plot.stage === 2) {
        plot.stage = 0;
        plot.sprite?.destroy();
        plot.sprite = null;
        this.harvestedTotal += 1;
        hooks.sfx("harvest");
        hooks.harvest(this.harvestedTotal);
        hooks.missionEvent("harvest");
        this.emitFarmSummary();
        return true;
      }
      // Sedang tumbuh.
      const remaining = Math.max(1, Math.ceil((FARM_GROW_MS - (Date.now() - plot.plantedAt)) / 1000));
      hooks.npcTalk({ id: "kebun", name: "Kebun Rakyat", role: "Tanaman", line: `Tanaman sedang tumbuh… siap panen sekitar ${remaining} detik lagi.` });
      return true;
    }

    // ---- Interaksi ----

    private openBoardPanel() {
      hooks.openBoard();
      hooks.missionEvent("board");
    }

    private startWaveLike(pose: "wave" | "work") {
      this.waveClock = pose === "wave" ? 900 : 1200;
      applyPoseTexture(this.player, this.appearanceHash, pose, this.facing, 0);
    }

    private nearestPoi(kinds: string[], radius: number) {
      let best: { kind: string; name: string; distance: number } | null = null;
      for (const poi of layout.pois) {
        if (!kinds.includes(poi.kind)) continue;
        const distance = Math.hypot(poi.x - this.gridX, poi.y - this.gridY);
        if (distance <= poi.radius && (!best || distance < best.distance)) {
          best = { kind: poi.kind, name: poi.name, distance };
        }
      }
      void radius;
      return best;
    }

    private interactNearby() {
      if (this.working) return;
      const playerPoint = pointAt(this.gridX, this.gridY);

      // Bangun dari duduk.
      if (this.sittingBench) {
        this.sittingBench = null;
        applyStandTexture(this.player, this.appearanceHash, this.facing, 0);
        hooks.sfx("ui");
        return;
      }

      // Keluar dari kendaraan.
      if (this.drivingCar) {
        this.drivingCar.speed = 0;
        this.drivingCar = null;
        this.player.setVisible(true);
        hooks.vehicleChange(false);
        hooks.sfx("door");
        return;
      }

      // Pintu rumah pribadi: gunakan posisi bangunan setelah relokasi plot tepi air/jalan.
      if (ctx.userId) {
        const homes = ctx.plots.filter((plot) => plot.owner_id === ctx.userId && ctx.buildings.some((building) => building.plot_id === plot.id && building.owner_id === ctx.userId));
        let nearestHome: { id: string; distance: number } | null = null;
        for (const home of homes) {
          const tile = layout.plotRenderTiles.get(home.id) ?? {
            x: home.grid_x - Math.min(...ctx.plots.map((p) => p.grid_x)) + (layout.columns - layout.plotColumns) / 2,
            y: home.grid_y - Math.min(...ctx.plots.map((p) => p.grid_y)) + (layout.rows - layout.plotRows) / 2,
          };
          const distance = Math.hypot(tile.x - this.gridX, tile.y - this.gridY);
          if (distance < 2.8 && (!nearestHome || distance < nearestHome.distance)) nearestHome = { id: home.id, distance };
        }
        if (nearestHome) { hooks.sfx("door"); hooks.enterHome(nearestHome.id); return; }
      }

      // Masuk kendaraan.
      const nearestCar = this.trafficCars
        .map((vehicle) => ({ vehicle, distance: Math.hypot(vehicle.sprite.x - playerPoint.x, vehicle.sprite.y - playerPoint.y) }))
        .sort((a, b) => a.distance - b.distance)[0];
      if (nearestCar && nearestCar.distance < 68) {
        this.drivingCar = nearestCar.vehicle;
        this.drivingCar.speed = 0;
        const carGrid = layout.gridAt(this.drivingCar.sprite.x, this.drivingCar.sprite.y);
        this.gridX = Phaser.Math.Clamp(carGrid.x, 0, layout.columns - 1);
        this.gridY = Phaser.Math.Clamp(carGrid.y, 0, layout.rows - 1);
        this.player.setVisible(false);
        hooks.vehicleChange(true);
        hooks.sfx("door");
        return;
      }

      // Mengobrol dengan NPC.
      const npc = this.npcs?.nearest(this.gridX, this.gridY, 1.4);
      if (npc) {
        hooks.sfx("ui");
        hooks.npcTalk(npc);
        this.npcs?.showBubble(npc.id, npc.line);
        hooks.missionEvent("talk");
        return;
      }

      // Duduk di bangku.
      const bench = layout.benches
        .map((b) => ({ b, distance: Math.hypot(b.x - this.gridX, b.y - this.gridY) }))
        .sort((a, b) => a.distance - b.distance)[0];
      if (bench && bench.distance < 1.35) {
        this.sittingBench = { x: bench.b.x, y: bench.b.y };
        this.gridX = bench.b.x; this.gridY = bench.b.y + 0.32;
        this.facing = "down";
        applyPoseTexture(this.player, this.appearanceHash, "sit", "down");
        hooks.sfx("ui");
        hooks.missionEvent("sit");
        return;
      }

      // Bertani.
      if (this.farmInteract()) return;

      // Bekerja di tempat kerja profesi.
      const workplaceKind = WORKPLACE_BY_PROFESSION[ctx.professionSlug ?? ""] ?? "lapangan";
      const workplace = this.nearestPoi([workplaceKind, "lapangan"], 2.4);
      if (workplace && ctx.hasJobs) {
        this.working = true;
        this.workClock = 0;
        hooks.sfx("work");
        return;
      }

      // Sapa pemain terdekat.
      let nearestPlayer: RemoteActor | null = null;
      let nearestDistance = Number.POSITIVE_INFINITY;
      for (const actor of this.remoteActors.values()) {
        const distance = Math.hypot(actor.sprite.x - playerPoint.x, actor.sprite.y - playerPoint.y);
        if (distance < nearestDistance) { nearestPlayer = actor; nearestDistance = distance; }
      }
      if (nearestPlayer && nearestDistance < 92 * 1.45) {
        hooks.sfx("ui");
        hooks.publishEmote("👋");
        this.showLocalBubble("👋");
        this.startWaveLike("wave");
        hooks.missionEvent("greet");
        return;
      }

      // Papan pengumuman.
      if (layout.boardTile && Math.hypot(layout.boardTile.x - this.gridX, layout.boardTile.y - this.gridY) < 1.6) {
        hooks.sfx("ui");
        this.openBoardPanel();
        return;
      }

      // Pilih petak terdekat.
      let nearest: Plot | undefined;
      let plotDistance = Number.POSITIVE_INFINITY;
      for (const plot of ctx.plots) {
        const tx = plot.grid_x - Math.min(...ctx.plots.map((p) => p.grid_x)) + (layout.columns - layout.plotColumns) / 2;
        const ty = plot.grid_y - Math.min(...ctx.plots.map((p) => p.grid_y)) + (layout.rows - layout.plotRows) / 2;
        const distance = Math.hypot(tx - this.gridX, ty - this.gridY);
        if (distance < plotDistance) { nearest = plot; plotDistance = distance; }
      }
      if (nearest && plotDistance < 1.45) {
        hooks.sfx("ui");
        hooks.selectPlot(nearest);
      }
    }

    private showLocalBubble(text: string) {
      const point = pointAt(this.gridX, this.gridY);
      this.localBubble?.destroy();
      this.localBubble = this.add.text(point.x, point.y - 66, text, {
        fontFamily: "Arial", fontSize: text.length > 4 ? "10px" : "22px",
        backgroundColor: "#fff9e9", padding: { x: 7, y: 4 },
        wordWrap: { width: 160 },
      }).setOrigin(0.5, 1).setDepth(point.y + 25);
      const bubble = this.localBubble;
      this.time.delayedCall(1800, () => {
        if (this.localBubble === bubble) { bubble.destroy(); this.localBubble = null; }
      });
    }

    showChatBubble(text: string) { this.showLocalBubble(text); }

    private showActorBubble(actor: RemoteActor, text: string) {
      actor.bubble?.destroy();
      actor.bubble = this.add.text(actor.sprite.x, actor.sprite.y - 66, text, {
        fontFamily: "Arial", fontSize: text.length > 4 ? "10px" : "22px",
        backgroundColor: "#fff9e9", padding: { x: 7, y: 4 }, wordWrap: { width: 160 },
      }).setOrigin(0.5, 1).setDepth(actor.sprite.y + 25);
      const bubble = actor.bubble;
      this.time.delayedCall(1800, () => {
        if (actor.bubble === bubble) { bubble.destroy(); actor.bubble = null; }
      });
    }

    // ---- Pemain remote ----

    private setRemotePlayers(players: RemotePlayer[]) {
      const active = new Set(players.map((player) => player.key));
      for (const [actorKey, actor] of this.remoteActors) {
        if (!active.has(actorKey)) {
          actor.sprite.destroy(); actor.label.destroy(); actor.bubble?.destroy();
          this.remoteActors.delete(actorKey);
        }
      }
      for (const player of players) {
        let actor = this.remoteActors.get(player.key);
        const x = Phaser.Math.Clamp(player.x, 0, 1) * (layout.columns - 1);
        const y = Phaser.Math.Clamp(player.y, 0, 1) * (layout.rows - 1);
        const point = pointAt(x, y);
        if (!actor) {
          const hash = player.appearance || "remote";
          if (player.appearance) {
            ensureCharacterTextures(Phaser, this, hash, appearanceFromHash(player.appearance));
          } else {
            ensureCharacterTextures(Phaser, this, hash, this.appearance);
          }
          const sprite = this.add.image(point.x, point.y, "").setOrigin(0.5, 0.86);
          applyStandTexture(sprite, hash, player.direction, 0);
          const label = this.add.text(point.x, point.y - 42, player.name, {
            fontFamily: "Arial", fontSize: "10px", color: "#fff9e9",
            backgroundColor: "#536d68", padding: { x: 6, y: 3 },
          }).setOrigin(0.5, 1);
          actor = {
            sprite, label, bubble: null, targetX: point.x, targetY: point.y,
            direction: player.direction, moving: player.moving, walkClock: 0,
            name: player.name, appearance: hash,
          };
          this.remoteActors.set(player.key, actor);
        }
        // Appearance bisa berubah saat pemain menyesuaikan karakter.
        if (player.appearance && player.appearance !== actor.appearance) {
          actor.appearance = player.appearance;
          ensureCharacterTextures(Phaser, this, player.appearance, appearanceFromHash(player.appearance));
        }
        actor.targetX = point.x; actor.targetY = point.y;
        actor.direction = player.direction; actor.moving = player.moving; actor.name = player.name;
        actor.label.setText(player.name);
      }
    }

    // ---- Loop utama ----

    update(_time: number, delta: number) {
      const now = Date.now();
      this.updateTimeOfDay(now);
      this.updateWeather(now, delta);
      this.updateTraffic(delta);
      this.updateFarm(now);
      this.npcs?.update(delta);

      const active = document.activeElement;
      const inputFocused = active instanceof HTMLElement && (active.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(active.tagName));

      // Animasi kerja profesi berjalan hingga durasi selesai.
      if (this.working) {
        this.workClock += delta;
        applyPoseTexture(this.player, this.appearanceHash, "work", this.facing, Math.floor(this.workClock / 380) % 2);
        if (this.workClock >= WORK_DURATION_MS) {
          this.working = false;
          hooks.work();
          hooks.missionEvent("work");
        }
        this.publish(now, false);
        return;
      }

      // Animasi lambaian singkat.
      if (this.waveClock > 0) {
        this.waveClock -= delta;
        applyPoseTexture(this.player, this.appearanceHash, "wave", this.facing, Math.floor(this.waveClock / 300) % 2);
        if (this.waveClock <= 0) applyStandTexture(this.player, this.appearanceHash, this.facing, 0);
        this.publish(now, false);
        return;
      }

      let dx = 0; let dy = 0;
      if (!inputFocused) {
        const touch = this.touchVector;
        dx = (Number(this.keys.D?.isDown || this.keys.RIGHT?.isDown) - Number(this.keys.A?.isDown || this.keys.LEFT?.isDown)) + touch.x;
        dy = (Number(this.keys.S?.isDown || this.keys.DOWN?.isDown) - Number(this.keys.W?.isDown || this.keys.UP?.isDown)) + touch.y;
      }
      const length = Math.hypot(dx, dy);
      if (length > 1) { dx /= length; dy /= length; }

      // Berdiri dari bangku saat mulai bergerak.
      if (this.sittingBench && length > 0.12) {
        this.sittingBench = null;
        hooks.sfx("ui");
      }
      if (this.sittingBench) {
        const point = pointAt(this.gridX, this.gridY);
        this.player.setPosition(point.x, point.y).setDepth(point.y + 15);
        this.nameTag.setPosition(point.x, point.y - 40).setDepth(point.y + 18);
        this.publish(now, false);
        return;
      }

      const running = Boolean(this.keys.SHIFT?.isDown) || this.touchRun;
      const movementSpeed = this.drivingCar ? CAR_SPEED : running ? RUN_SPEED : WALK_SPEED;
      const step = Math.min(delta / 1000, 0.05) * movementSpeed;
      const nextX = Phaser.Math.Clamp(this.gridX + dx * step, 0, layout.columns - 1);
      const nextY = Phaser.Math.Clamp(this.gridY + dy * step, 0, layout.rows - 1);
      const collides = (x: number, y: number) => {
        const tileX = Math.round(x); const tileY = Math.round(y);
        if (layout.isWaterBlocked(x, y)) return true;
        return Math.abs(x - tileX) < 0.38 && Math.abs(y - tileY) < 0.38 && layout.blockedTiles.has(key(tileX, tileY));
      };
      if (this.drivingCar) {
        const candidates: [number, number][] = [];
        candidates.push([nextX, nextY], [nextX, this.gridY], [this.gridX, nextY]);
        const usable = candidates
          // Sisakan ruang untuk badan mobil di dalam satu tile jalan.
          .filter(([x, y]) => !collides(x, y) && layout.distanceToRoad(x, y) < 16)
          .sort((a, b) => Math.hypot(a[0] - nextX, a[1] - nextY) - Math.hypot(b[0] - nextX, b[1] - nextY));
        if (usable[0]) { this.gridX = usable[0][0]; this.gridY = usable[0][1]; }
      } else {
        if (!collides(nextX, this.gridY)) this.gridX = nextX;
        if (!collides(this.gridX, nextY)) this.gridY = nextY;
      }

      const walking = length > 0.12;
      if (walking) {
        this.facing = directionFromDelta(dx, dy);
        this.walkClock += delta * (running && !this.drivingCar ? 1.5 : 1);
        this.stepAccumulator += step;
        if (this.stepAccumulator >= 0.5) {
          hooks.steps(this.stepAccumulator);
          this.stepAccumulator = 0;
        }
      } else {
        this.walkClock = 0;
      }

      const point = pointAt(this.gridX, this.gridY);
      const walkFrame = walking ? 1 + (Math.floor(this.walkClock / 170) % 2) : 0;

      // Ambience posisi.
      const riverCenterX = layout.riverCenterX(this.gridY);
      hooks.riverMix(1 - Math.min(1, Math.abs(this.gridX - riverCenterX) / 1.4));
      const pasar = layout.pois.find((p) => p.kind === "market");
      hooks.marketMix(pasar ? 1 - Math.min(1, Math.hypot(pasar.x - this.gridX, pasar.y - this.gridY) / 4) : 0);

      // Langkah kaki sesuai permukaan.
      if (walking && !this.drivingCar) {
        this.footstepClock += delta * (running ? 1.4 : 1);
        if (this.footstepClock >= 340) {
          this.footstepClock = 0;
          const tileKey = key(Math.round(this.gridX), Math.round(this.gridY));
          const surface = layout.roadTiles.has(tileKey) ? "road" : this.farm.has(tileKey) ? "soil" : "grass";
          hooks.sfx(`footstep-${surface}`);
        }
      } else this.footstepClock = 0;

      this.player.setPosition(point.x, point.y + (length > 0 ? Math.sin(_time / 75) * 2 : 0));
      if (!this.drivingCar) applyStandTexture(this.player, this.appearanceHash, this.facing, walkFrame);
      this.player.setDepth(point.y + 15);
      this.nameTag.setPosition(point.x, point.y - (this.drivingCar ? 28 : 48))
        .setDepth(this.drivingCar ? Math.max(point.y + 30, layout.worldHeight / 2 + 20) : point.y + 18);
      if (this.drivingCar) {
        this.drivingCar.sprite.setPosition(point.x, point.y).setDepth(point.y + 12);
        if (length > 0.12) this.drivingCar.sprite.setRotation(Math.atan2(dx + dy, dx - dy));
      }
      this.localBubble?.setPosition(point.x, point.y - 66).setDepth(point.y + 25);

      // Interpolasi pemain remote.
      for (const actor of this.remoteActors.values()) {
        const blend = Math.min(1, delta / 110);
        actor.sprite.x = Phaser.Math.Linear(actor.sprite.x, actor.targetX, blend);
        actor.sprite.y = Phaser.Math.Linear(actor.sprite.y, actor.targetY, blend);
        if (actor.moving) actor.walkClock += delta;
        else actor.walkClock = 0;
        const remoteFrame = actor.moving ? 1 + (Math.floor(actor.walkClock / 170) % 2) : 0;
        applyStandTexture(actor.sprite, actor.appearance, actor.direction, remoteFrame);
        actor.sprite.setDepth(actor.sprite.y + 15);
        actor.label.setPosition(actor.sprite.x, actor.sprite.y - 48).setDepth(actor.sprite.y + 18);
        actor.bubble?.setPosition(actor.sprite.x, actor.sprite.y - 66).setDepth(actor.sprite.y + 25);
      }

      this.publish(now, walking);
    }

    touchVector = { x: 0, y: 0 };
    touchRun = false;

    private publish(now: number, walking: boolean) {
      this.publishClock += 16;
      this.minimapClock += 16;
      if (this.minimapClock >= 250) {
        this.minimapClock = 0;
        hooks.minimap(
          this.gridX / Math.max(layout.columns - 1, 1),
          this.gridY / Math.max(layout.rows - 1, 1),
        );
      }
      const moved = !this.lastPublished
        || Math.abs(this.gridX / Math.max(layout.columns - 1, 1) - this.lastPublished.x) > 0.025
        || Math.abs(this.gridY / Math.max(layout.rows - 1, 1) - this.lastPublished.y) > 0.025
        || this.facing !== this.lastPublished.direction
        || walking !== this.lastPublished.moving;
      if (this.publishClock >= 140 && moved) {
        const position: LocalPosition = {
          x: this.gridX / Math.max(layout.columns - 1, 1),
          y: this.gridY / Math.max(layout.rows - 1, 1),
          direction: this.facing,
          moving: walking,
        };
        this.lastPublished = position;
        this.publishClock = 0;
        hooks.publishPosition(position);
      }
      void now;
    }
  }

  return WorldScene;
}
