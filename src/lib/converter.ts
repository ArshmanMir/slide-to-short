// Browser-only: load with a dynamic import from an event handler, never during server rendering.
import { FFmpeg } from "@ffmpeg/ffmpeg";
import { toBlobURL } from "@ffmpeg/util";
import workerURL from "@ffmpeg/ffmpeg/worker?worker&url";

import { FRAMES_PER_SLIDE, buildFfmpegArgs } from "./ffmpeg-args";

const CORE_BASE = "https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.10/dist/esm";

let instance: FFmpeg | null = null;

async function getFfmpeg(): Promise<FFmpeg> {
  if (instance?.loaded) return instance;
  const ffmpeg = new FFmpeg();
  const [coreURL, wasmURL] = await Promise.all([
    toBlobURL(`${CORE_BASE}/ffmpeg-core.js`, "text/javascript"),
    toBlobURL(`${CORE_BASE}/ffmpeg-core.wasm`, "application/wasm"),
  ]);
  await ffmpeg.load({ coreURL, wasmURL, classWorkerURL: new URL(workerURL, window.location.href).href });
  instance = ffmpeg;
  return ffmpeg;
}

async function fetchMedia(url: string): Promise<{ bytes: Uint8Array; type: string }> {
  const response = await fetch(`/api/media?u=${encodeURIComponent(url)}`);
  if (!response.ok) throw new Error(`Could not download a file from TikTok (${await response.text()})`);
  return {
    bytes: new Uint8Array(await response.arrayBuffer()),
    type: response.headers.get("content-type") ?? "",
  };
}

/** JPEG and PNG go to FFmpeg untouched; anything else (WebP, HEIC, AVIF) is re-saved as PNG at full size. */
async function toFfmpegImage(bytes: Uint8Array, type: string): Promise<{ bytes: Uint8Array; ext: string }> {
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return { bytes, ext: "jpg" };
  if (bytes[0] === 0x89 && bytes[1] === 0x50) return { bytes, ext: "png" };
  const bitmap = await createImageBitmap(new Blob([bytes as BlobPart], { type }));
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This browser cannot read one of the photos");
  ctx.drawImage(bitmap, 0, 0);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("This browser cannot read one of the photos");
  return { bytes: new Uint8Array(await blob.arrayBuffer()), ext: "png" };
}

export type ConvertInput = { images: string[]; audio: string | null };
export type ConvertCallbacks = {
  onDownloaded: (done: number, total: number) => void;
  onConverting: (fraction: number) => void;
};

export async function convertSlideshow(input: ConvertInput, cb: ConvertCallbacks): Promise<Blob> {
  const total = input.images.length + (input.audio ? 1 : 0);
  let done = 0;
  cb.onDownloaded(0, total);
  const tick = () => cb.onDownloaded(++done, total);

  // Photos keep their original order: results are stored by index, 4 downloads at a time.
  const photos: { bytes: Uint8Array; ext: string }[] = [];
  let next = 0;
  const worker = async () => {
    while (next < input.images.length) {
      const index = next++;
      const url = input.images[index];
      if (!url) continue;
      const file = await fetchMedia(url);
      photos[index] = await toFfmpegImage(file.bytes, file.type);
      tick();
    }
  };
  const audioPromise = input.audio ? fetchMedia(input.audio).then((f) => (tick(), f)) : null;
  const [ffmpeg, audio] = await Promise.all([
    getFfmpeg(),
    audioPromise,
    ...Array.from({ length: 4 }, worker),
  ]);

  const imageNames = photos.map((p, i) => `img${String(i).padStart(3, "0")}.${p.ext}`);
  const audioName = audio ? "audio.m4a" : null;
  const outputName = "out.mp4";
  const totalFrames = photos.length * FRAMES_PER_SLIDE;
  const logs: string[] = [];
  const onLog = ({ message }: { message: string }) => {
    logs.push(message);
    if (logs.length > 40) logs.shift();
    const match = /frame=\s*(\d+)/.exec(message);
    if (match?.[1]) cb.onConverting(Math.min(1, Number(match[1]) / totalFrames));
  };

  cb.onConverting(0);
  ffmpeg.on("log", onLog);
  try {
    for (const [i, photo] of photos.entries()) {
      const name = imageNames[i];
      if (name) await ffmpeg.writeFile(name, photo.bytes);
    }
    if (audio && audioName) await ffmpeg.writeFile(audioName, audio.bytes);
    const code = await ffmpeg.exec(buildFfmpegArgs(imageNames, audioName, outputName));
    if (code !== 0) {
      console.error("FFmpeg failed", logs.join("\n"));
      throw new Error(`FFmpeg could not build the video (${logs.at(-1) ?? `exit code ${code}`})`);
    }
    const data = await ffmpeg.readFile(outputName);
    if (typeof data === "string") throw new Error("FFmpeg returned no video");
    return new Blob([data as BlobPart], { type: "video/mp4" });
  } finally {
    ffmpeg.off("log", onLog);
    // Source files and the finished file are removed from FFmpeg's memory straight away.
    for (const name of [...imageNames, audioName, outputName]) {
      if (name) await ffmpeg.deleteFile(name).catch(() => undefined);
    }
  }
}
