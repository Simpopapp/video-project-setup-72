import { formatTimestamp, parseTimestamp } from "./time";
import type { Project } from "./types";

export interface Cue {
  start: number;
  duration: number;
  text: string;
}

export function cuesFromProject(project: Project): Cue[] {
  const track =
    project.tracks.find(
      (item) => item.kind === "text" && item.name.toLowerCase().includes("legenda"),
    ) ?? project.tracks.find((item) => item.kind === "text");
  if (!track) return [];
  return track.clips
    .filter((clip) => clip.kind === "text" && clip.text)
    .map((clip) => ({
      start: clip.start,
      duration: clip.duration,
      text: clip.text?.content ?? "",
    }))
    .sort((a, b) => a.start - b.start);
}

export function toSrt(cues: Cue[]): string {
  return cues
    .map((cue, index) => {
      const from = formatTimestamp(cue.start, "srt");
      const to = formatTimestamp(cue.start + cue.duration, "srt");
      return `${index + 1}\n${from} --> ${to}\n${cue.text.trim()}\n`;
    })
    .join("\n");
}

export function toVtt(cues: Cue[]): string {
  const body = cues
    .map((cue) => {
      const from = formatTimestamp(cue.start, "vtt");
      const to = formatTimestamp(cue.start + cue.duration, "vtt");
      return `${from} --> ${to}\n${cue.text.trim()}\n`;
    })
    .join("\n");
  return `WEBVTT\n\n${body}`;
}

export function toTxt(cues: Cue[]): string {
  return cues
    .map((cue) => cue.text.trim())
    .filter(Boolean)
    .join("\n");
}

/** TXT não carrega tempo: cada linha vira um bloco sequencial de 2,2 s. */
export function parseTxt(input: string): Cue[] {
  const lines = input
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  let cursor = 0;
  return lines.map((text) => {
    const cue = { start: cursor, duration: 2.2, text };
    cursor += 2.2;
    return cue;
  });
}

export function parseSubtitleFile(name: string, input: string): Cue[] {
  const cues = parseSubtitles(input);
  if (cues.length > 0) return cues;
  if (/\.txt$/i.test(name) || !input.includes("-->")) return parseTxt(input);
  return cues;
}

function stripTags(input: string): string {
  return input
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .trim();
}

export function parseSubtitles(input: string): Cue[] {
  const normalized = input.replace(/\r\n/g, "\n").replace(/\r/g, "\n").trim();
  const blocks = normalized.split(/\n{2,}/);
  const cues: Cue[] = [];
  for (const block of blocks) {
    const lines = block.split("\n").filter((line) => line.trim().length > 0);
    if (lines.length === 0) continue;
    const timeLineIndex = lines.findIndex((line) => line.includes("-->"));
    if (timeLineIndex === -1) continue;
    const timeLine = lines[timeLineIndex] ?? "";
    const [rawFrom, rawTo] = timeLine.split("-->");
    if (!rawFrom || !rawTo) continue;
    const start = parseTimestamp(rawFrom);
    const end = parseTimestamp(rawTo.trim().split(/\s+/)[0] ?? rawTo);
    const text = stripTags(lines.slice(timeLineIndex + 1).join(" "));
    if (!text) continue;
    cues.push({ start, duration: Math.max(0.3, end - start), text });
  }
  return cues.sort((a, b) => a.start - b.start);
}
