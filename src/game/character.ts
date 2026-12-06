// Generator tekstur karakter prosedural: 8 arah (kiri = cermin kanan),
// animasi idle/jalan (3 frame), pose duduk, melambai, dan bekerja.
// Phaser diberikan sebagai parameter agar modul aman diimpor saat SSR.

import type * as PhaserNS from "phaser";
import {
  Appearance, HAIR_COLORS, OUTFIT_COLORS, SHOE_COLORS, SKIN_TONES, sanitizeAppearance,
} from "./appearance";
import { Direction, resolveTextureDirection } from "./types";

export const TEXTURE_W = 44;
export const TEXTURE_H = 64;

const GENERATED_DIRS: Direction[] = ["down", "down-right", "right", "up-right", "up"];
const POSE_BASES = ["down", "right", "up"] as const;
type PoseBase = (typeof POSE_BASES)[number];

export const texKey = (hash: string, dir: Direction, frame: number) => `c-${hash}-${dir}-${frame}`;
export const poseKey = (hash: string, pose: "sit" | "wave" | "work", base: PoseBase, frame = 0) =>
  `c-${hash}-${pose}-${base}-${frame}`;

function shade(color: number, factor: number): number {
  const r = Math.min(255, Math.max(0, Math.round(((color >> 16) & 255) * factor)));
  const g = Math.min(255, Math.max(0, Math.round(((color >> 8) & 255) * factor)));
  const b = Math.min(255, Math.max(0, Math.round((color & 255) * factor)));
  return (r << 16) | (g << 8) | b;
}

interface FigureOptions {
  dir: Direction;
  frame: number;          // 0 idle, 1/2 langkah
  pose: "stand" | "sit" | "wave" | "work";
  poseFrame: number;      // variasi frame pose
  look: Appearance;
}

function drawFigure(g: PhaserNS.GameObjects.Graphics, { dir, frame, pose, poseFrame, look }: FigureOptions) {
  const skin = SKIN_TONES[look.skin];
  const hair = HAIR_COLORS[look.hairColor];
  const outfit = OUTFIT_COLORS[look.outfitColor];
  const outfitDark = shade(outfit, 0.78);
  const shoes = SHOE_COLORS[look.shoes];
  const cx = 22; // pusat tubuh horizontal

  // Profil kanan dipakai juga untuk diagonal; "up*" membelakangi kamera.
  const facingFront = dir === "down" || dir === "down-right";
  const facingBack = dir === "up" || dir === "up-right";
  const faceShift = dir === "down-right" ? 2 : dir === "right" ? 4 : dir === "up-right" ? -2 : 0;

  const stride = pose === "stand" ? (frame === 1 ? -2.4 : frame === 2 ? 2.4 : 0) : 0;
  const sitDrop = pose === "sit" ? 5 : 0;

  // Bayangan
  g.fillStyle(0x26332e, 0.16);
  g.fillEllipse(cx, 58, 24, 7);

  // Kaki & sepatu
  if (pose === "sit") {
    g.fillStyle(0x34443d, 1);
    g.fillRoundedRect(cx - 9, 42, 8, 9, 3);
    g.fillRoundedRect(cx + 1, 42, 8, 9, 3);
    g.fillStyle(shoes, 1);
    g.fillRoundedRect(cx - 10, 49, 10, 5, 2);
    g.fillRoundedRect(cx, 49, 10, 5, 2);
  } else {
    g.fillStyle(0x34443d, 1);
    g.fillRoundedRect(cx - 8 + stride, 36, 7, 14, 3);
    g.fillRoundedRect(cx + 1 - stride, 36, 7, 14, 3);
    g.fillStyle(shoes, 1);
    g.fillRoundedRect(cx - 9 + stride, 48, 9, 5, 2);
    g.fillRoundedRect(cx - stride, 48, 9, 5, 2);
  }

  // Lengan (di belakang torso untuk gaya 2.5D)
  const armSwing = pose === "stand" ? -stride : 0;
  const armY = 24 + sitDrop * 0.4;
  g.fillStyle(outfitDark, 1);
  if (pose === "wave") {
    // Lengan kanan terangkat, kiri diam.
    g.fillRoundedRect(cx - 13, armY + armSwing, 7, 13, 3);
    g.fillStyle(skin, 1);
    g.fillCircle(cx - 9.5, armY + 13 + armSwing, 3);
    g.fillStyle(outfitDark, 1);
    const lift = poseFrame === 1 ? 4 : 0;
    g.fillRoundedRect(cx + 7, armY - 12 - lift, 7, 14, 3);
    g.fillStyle(skin, 1);
    g.fillCircle(cx + 10.5, armY - 13 - lift, 3.2);
  } else if (pose === "work") {
    // Kedua lengan ke depan, bergantian turun (mencangkul/menanam/memalu).
    const dip = poseFrame === 1 ? 4 : 0;
    g.fillRoundedRect(cx - 12, armY + 2 + dip, 7, 12, 3);
    g.fillRoundedRect(cx + 5, armY + 6 - dip, 7, 12, 3);
    g.fillStyle(skin, 1);
    g.fillCircle(cx - 8.5, armY + 14 + dip, 3);
    g.fillCircle(cx + 8.5, armY + 18 - dip, 3);
  } else {
    g.fillRoundedRect(cx - 13, armY + armSwing, 7, 13, 3);
    g.fillRoundedRect(cx + 6, armY - armSwing, 7, 13, 3);
    g.fillStyle(skin, 1);
    g.fillCircle(cx - 9.5, armY + 13 + armSwing, 3);
    g.fillCircle(cx + 9.5, armY + 13 - armSwing, 3);
  }

  // Torso
  g.fillStyle(outfit, 1);
  g.fillRoundedRect(cx - 10, 21 + sitDrop * 0.4, 20, 19, 6);
  if (look.outfitStyle === 0) {
    // Tunik warga: sabuk emas + ujung bawah melebar.
    g.fillStyle(0xd6ad55, 1);
    g.fillRoundedRect(cx - 10, 33 + sitDrop * 0.4, 20, 3.4, 1.6);
    g.fillStyle(outfitDark, 1);
    g.fillTriangle(cx - 10, 40 + sitDrop * 0.4, cx + 10, 40 + sitDrop * 0.4, cx, 44 + sitDrop * 0.4);
  } else {
    // Kemeja kerja: garis kancing dan kerah.
    g.fillStyle(shade(outfit, 1.22), 1);
    g.fillRoundedRect(cx - 1.2, 22 + sitDrop * 0.4, 2.4, 17, 1);
    g.fillStyle(0xf4f0e5, 1);
    g.fillTriangle(cx - 5, 21.5 + sitDrop * 0.4, cx, 26 + sitDrop * 0.4, cx + 5, 21.5 + sitDrop * 0.4);
  }

  // Syal menutupi leher.
  if (look.accessory === 3) {
    g.fillStyle(0xd6ad55, 1);
    g.fillRoundedRect(cx - 8, 18.5 + sitDrop * 0.4, 16, 5, 2.4);
    g.fillRoundedRect(cx + 2, 21 + sitDrop * 0.4, 5, 9, 2);
  }

  // Kepala
  const headY = 12 + sitDrop * 0.4;
  g.fillStyle(skin, 1);
  g.fillRoundedRect(cx - 9 + faceShift * 0.4, headY - 4, 18, 19, 7);

  // Rambut
  const hairTop = headY - 8;
  if (look.hairStyle === 0) {
    g.fillStyle(hair, 1);
    g.fillEllipse(cx + faceShift * 0.3, hairTop + 3, 21, 12);
    if (!facingBack) { g.fillTriangle(cx - 10, hairTop + 4, cx - 5, hairTop - 2, cx, hairTop + 6); }
  } else if (look.hairStyle === 1) {
    g.fillStyle(hair, 1);
    g.fillEllipse(cx + faceShift * 0.3, hairTop + 3, 21, 12);
    g.fillTriangle(cx - 10, hairTop + 4, cx + 2, hairTop - 3, cx + 9, hairTop + 7);
    g.fillRect(cx - 11, hairTop + 4, 4, 10);
  } else if (look.hairStyle === 2) {
    g.fillStyle(hair, 1);
    g.fillEllipse(cx + faceShift * 0.3, hairTop + 3, 22, 13);
    if (facingBack) g.fillRoundedRect(cx - 10, hairTop + 4, 20, 22, 6);
    else { g.fillRoundedRect(cx - 12, hairTop + 4, 4.5, 16, 2); g.fillRoundedRect(cx + 7.5, hairTop + 4, 4.5, 16, 2); }
  } else {
    g.fillStyle(hair, 1);
    g.fillEllipse(cx + faceShift * 0.3, hairTop + 4, 20, 11);
    g.fillCircle(cx, hairTop - 2.5, 4.4);
    g.fillStyle(0xd6ad55, 1);
    g.fillCircle(cx, hairTop - 2.5, 1.4);
  }

  // Wajah
  const eyeColor = 0x35291f;
  if (facingFront) {
    g.fillStyle(eyeColor, 1);
    g.fillCircle(cx - 4 + faceShift, headY + 5, 1.5);
    g.fillCircle(cx + 4 + faceShift, headY + 5, 1.5);
    g.fillStyle(shade(skin, 0.86), 1);
    g.fillRoundedRect(cx - 1.6 + faceShift, headY + 9, 3.2, 1.6, 0.8);
  } else if (dir === "right") {
    g.fillStyle(eyeColor, 1);
    g.fillCircle(cx + 5.5, headY + 5, 1.5);
    g.fillStyle(shade(skin, 0.86), 1);
    g.fillTriangle(cx + 8, headY + 6, cx + 10.4, headY + 8, cx + 8, headY + 9.4);
  }
  if (facingBack) {
    // Tengkuk: garis rambut belakang.
    g.fillStyle(hair, 1);
    g.fillRoundedRect(cx - 8 + faceShift * 0.3, headY + 1, 16, 6, 3);
  }

  // Kacamata
  if (look.accessory === 2 && !facingBack) {
    g.lineStyle(1.4, 0x26332e, 1);
    if (dir === "right") {
      g.strokeCircle(cx + 5.5, headY + 5, 3);
      g.lineBetween(cx + 2.5, headY + 5, cx - 6, headY + 4);
    } else {
      g.strokeCircle(cx - 4 + faceShift, headY + 5, 3);
      g.strokeCircle(cx + 4 + faceShift, headY + 5, 3);
      g.lineBetween(cx - 1 + faceShift, headY + 5, cx + 1 + faceShift, headY + 5);
    }
  }

  // Topi
  if (look.accessory === 1) {
    g.fillStyle(0x174c36, 1);
    g.fillEllipse(cx + faceShift * 0.3, hairTop + 2, 22, 11);
    g.fillStyle(0xd6ad55, 1);
    g.fillRoundedRect(cx - 9 + faceShift * 0.3, hairTop + 1, 18, 2.4, 1.2);
    if (!facingBack) g.fillRoundedRect(cx - 2 + faceShift, hairTop + 4, 14, 3, 1.5);
    else g.fillRoundedRect(cx - 12 + faceShift * 0.3, hairTop + 4, 24, 3, 1.5);
  }
}

/** Bangkitkan seluruh tekstur untuk satu appearance bila belum ada di cache scene. */
export function ensureCharacterTextures(
  Phaser: typeof PhaserNS,
  scene: PhaserNS.Scene,
  hash: string,
  appearanceInput: Appearance,
) {
  if (scene.textures.exists(texKey(hash, "down", 0))) return;
  const look = sanitizeAppearance(appearanceInput);

  const bake = (key: string, options: FigureOptions) => {
    const g = scene.make.graphics({ x: 0, y: 0 }, false);
    drawFigure(g, options);
    g.generateTexture(key, TEXTURE_W, TEXTURE_H);
    g.destroy();
  };

  for (const dir of GENERATED_DIRS) {
    for (let frame = 0; frame < 3; frame++) {
      bake(texKey(hash, dir, frame), { dir, frame, pose: "stand", poseFrame: 0, look });
    }
  }
  for (const base of POSE_BASES) {
    bake(poseKey(hash, "sit", base), { dir: base, frame: 0, pose: "sit", poseFrame: 0, look });
    for (let f = 0; f < 2; f++) {
      bake(poseKey(hash, "wave", base, f), { dir: base, frame: 0, pose: "wave", poseFrame: f, look });
      bake(poseKey(hash, "work", base, f), { dir: base, frame: 0, pose: "work", poseFrame: f, look });
    }
  }
  void Phaser; // tekstur dibuat lewat scene; parameter menjaga konsistensi pemanggil
}

/** Terapkan tekstur jalan/idle ke sprite termasuk pencerminan arah kiri. */
export function applyStandTexture(
  sprite: PhaserNS.GameObjects.Image,
  hash: string,
  direction: Direction,
  frame: number,
) {
  const { base, flip } = resolveTextureDirection(direction);
  sprite.setTexture(texKey(hash, base, frame));
  sprite.setFlipX(flip);
}

/** Terapkan tekstur pose (sit/wave/work) ke sprite termasuk pencerminan. */
export function applyPoseTexture(
  sprite: PhaserNS.GameObjects.Image,
  hash: string,
  pose: "sit" | "wave" | "work",
  direction: Direction,
  frame = 0,
) {
  const cardinal = direction === "down-left" || direction === "down-right" ? "down"
    : direction === "up-left" || direction === "up-right" ? "up"
    : direction === "left" ? "right" : direction;
  const flip = direction === "left";
  sprite.setTexture(poseKey(hash, pose, cardinal as PoseBase, frame));
  sprite.setFlipX(flip);
}
