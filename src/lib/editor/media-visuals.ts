import { useEffect, useState } from "react";

import { mediaUrl } from "./media";
import { allClips } from "./project";
import { getMedia } from "./storage";
import type { Project } from "./types";

const TILE_HEIGHT = 48;
const TILES = 8;
const PEAK_BUCKETS = 240;

const stripCache = new Map<string, string>();
const peaksCache = new Map<string, number[]>();
const inFlight = new Set<string>();
const listeners = new Set<() => void>();
const queue: (() => Promise<void>)[] = [];
let running = false;

function notify(): void {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

async function runQueue(): Promise<void> {
  if (running) return;
  running = true;
  while (queue.length > 0) {
    const job = queue.shift();
    if (job) {
      try {
        await job();
      } catch {
        // uma mídia problemática não trava a fila das outras
      }
    }
    notify();
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
  running = false;
}

function enqueue(job: () => Promise<void>): void {
  queue.push(job);
  void runQueue();
}

function seekVideo(video: HTMLVideoElement, time: number): Promise<void> {
  return new Promise((resolve) => {
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      video.removeEventListener("seeked", done);
      resolve();
    };
    video.addEventListener("seeked", done);
    window.setTimeout(done, 400);
    try {
      video.currentTime = time;
    } catch {
      done();
    }
  });
}

/** Tira de miniaturas: uma imagem por clipe de vídeo, montada fora da thread de edição. */
async function buildStrip(url: string): Promise<string | null> {
  const video = document.createElement("video");
  video.src = url;
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";
  await new Promise<void>((resolve, reject) => {
    video.onloadeddata = () => resolve();
    video.onerror = () => reject(new Error("vídeo sem metadados"));
    window.setTimeout(() => resolve(), 2000);
  });
  const duration = Number.isFinite(video.duration) ? video.duration : 0;
  const aspect = video.videoWidth > 0 ? video.videoWidth / video.videoHeight : 16 / 9;
  const tileWidth = Math.max(16, Math.round(TILE_HEIGHT * aspect));
  const canvas = document.createElement("canvas");
  canvas.width = tileWidth * TILES;
  canvas.height = TILE_HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  for (let index = 0; index < TILES; index += 1) {
    const at = duration > 0 ? (duration * (index + 0.5)) / TILES : 0;
    await seekVideo(video, at);
    if (video.videoWidth > 0) {
      ctx.drawImage(video, index * tileWidth, 0, tileWidth, TILE_HEIGHT);
    }
  }
  video.removeAttribute("src");
  video.load();
  return canvas.toDataURL("image/jpeg", 0.6);
}

/** Picos de amplitude para desenhar a forma de onda do áudio. */
async function buildPeaks(mediaId: string): Promise<number[] | null> {
  const blob = await getMedia(mediaId);
  if (!blob) return null;
  const AudioCtor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtor) return null;
  const context = new AudioCtor();
  try {
    const buffer = await context.decodeAudioData(await blob.arrayBuffer());
    const channel = buffer.getChannelData(0);
    const size = Math.max(1, Math.floor(channel.length / PEAK_BUCKETS));
    const peaks: number[] = [];
    for (let bucket = 0; bucket < PEAK_BUCKETS; bucket += 1) {
      let max = 0;
      for (let index = 0; index < size; index += 1) {
        const value = Math.abs(channel[bucket * size + index] ?? 0);
        if (value > max) max = value;
      }
      peaks.push(Math.round(Math.min(1, max) * 100) / 100);
    }
    return peaks;
  } finally {
    void context.close();
  }
}

export function clipStrip(mediaId: string): string | undefined {
  return stripCache.get(mediaId);
}

export function clipPeaks(mediaId: string): number[] | undefined {
  return peaksCache.get(mediaId);
}

function requestStrip(mediaId: string): void {
  if (stripCache.has(mediaId) || inFlight.has(`s:${mediaId}`)) return;
  const url = mediaUrl(mediaId);
  if (!url) return;
  inFlight.add(`s:${mediaId}`);
  enqueue(async () => {
    try {
      const strip = await buildStrip(url);
      if (strip) stripCache.set(mediaId, strip);
    } finally {
      inFlight.delete(`s:${mediaId}`);
    }
  });
}

function requestPeaks(mediaId: string): void {
  if (peaksCache.has(mediaId) || inFlight.has(`p:${mediaId}`)) return;
  inFlight.add(`p:${mediaId}`);
  enqueue(async () => {
    try {
      const peaks = await buildPeaks(mediaId);
      if (peaks) peaksCache.set(mediaId, peaks);
    } finally {
      inFlight.delete(`p:${mediaId}`);
    }
  });
}

/** Gera miniaturas e formas de onda em segundo plano; devolve a versão para re-renderizar. */
export function useMediaVisuals(project: Project | null): number {
  const [version, setVersion] = useState(0);

  useEffect(() => subscribe(() => setVersion((value) => value + 1)), []);

  useEffect(() => {
    if (!project) return;
    for (const clip of allClips(project)) {
      if (!clip.mediaId) continue;
      if (clip.kind === "video") requestStrip(clip.mediaId);
      if (clip.kind === "audio") requestPeaks(clip.mediaId);
    }
  }, [project, version]);

  return version;
}
