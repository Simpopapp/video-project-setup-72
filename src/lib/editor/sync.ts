import { clipGainAt } from "./audio";
import { getVideo, pauseAllVideos } from "./media";
import { clamp } from "./time";
import type { Project } from "./types";

export function syncMedia(project: Project, time: number, playing: boolean, previewRate = 1): void {
  const active = new Set<string>();
  for (const track of project.tracks) {
    for (const clip of track.clips) {
      if (!clip.mediaId) continue;
      if (clip.kind !== "video" && clip.kind !== "audio") continue;
      const isActive = time >= clip.start && time < clip.start + clip.duration;
      if (!isActive) continue;
      const element = getVideo(clip.id, clip.mediaId);
      if (!element) continue;
      active.add(clip.id);
      const expected = clip.inPoint + (time - clip.start) * clip.speed;
      const limit = Math.max(0, (Number.isFinite(element.duration) ? element.duration : 0) - 0.05);
      const gain = clipGainAt(clip, time);
      element.volume = gain;
      element.muted = track.muted || clip.muted || gain === 0;

      if (clip.reversed) {
        if (!element.paused) element.pause();
        const target = clamp(expected, 0, limit);
        if (Math.abs(element.currentTime - target) > 0.04) {
          try {
            element.currentTime = target;
          } catch {
            // elemento ainda sem metadados
          }
        }
        continue;
      }

      if (Math.abs(element.currentTime - expected) > 0.24) {
        try {
          element.currentTime = clamp(expected, 0, limit);
        } catch {
          // elemento ainda sem metadados
        }
      }
      if (playing) {
        if (element.paused) {
          const promise = element.play();
          if (promise && typeof promise.catch === "function") promise.catch(() => undefined);
        }
        element.playbackRate = clamp(clip.speed * previewRate, 0.1, 16);
      } else if (!element.paused) {
        element.pause();
      }
    }
  }
  pauseAllVideos(active);
}
