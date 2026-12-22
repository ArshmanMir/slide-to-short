export const SLIDE_SECONDS = 2.5;
export const FPS = 30;
export const WIDTH = 1080;
export const HEIGHT = 1920;
export const FRAMES_PER_SLIDE = SLIDE_SECONDS * FPS; // 75

export function totalSeconds(slideCount: number): number {
  return slideCount * SLIDE_SECONDS;
}

/**
 * FFmpeg arguments for one slideshow: every photo is fitted inside 1080x1920 without
 * cropping or stretching (black fills the rest) and held for exactly 2.5 s at 30 fps.
 * The sound starts at 0, loops when shorter than the video and is cut when longer.
 */
export function buildFfmpegArgs(
  imageNames: string[],
  audioName: string | null,
  outputName: string,
): string[] {
  if (imageNames.length === 0) throw new Error("No photos to convert");
  const args: string[] = [];
  for (const name of imageNames) {
    args.push("-framerate", String(FPS), "-i", name);
  }
  if (audioName) {
    args.push("-stream_loop", "-1", "-i", audioName);
  } else {
    args.push("-f", "lavfi", "-i", "anullsrc=channel_layout=stereo:sample_rate=44100");
  }

  const fit =
    `scale=${WIDTH}:${HEIGHT}:force_original_aspect_ratio=decrease,` +
    `pad=${WIDTH}:${HEIGHT}:(ow-iw)/2:(oh-ih)/2:color=black,setsar=1,format=yuv420p,` +
    `loop=loop=${FRAMES_PER_SLIDE - 1}:size=1:start=0`;
  const chains = imageNames.map((_, i) => `[${i}:v]${fit}[v${i}]`);
  const labels = imageNames.map((_, i) => `[v${i}]`).join("");
  chains.push(`${labels}concat=n=${imageNames.length}:v=1:a=0[v]`);

  args.push(
    "-filter_complex",
    chains.join(";"),
    "-map",
    "[v]",
    "-map",
    `${imageNames.length}:a:0`,
    "-c:v",
    "libx264",
    "-preset",
    "veryfast",
    "-crf",
    "20",
    "-pix_fmt",
    "yuv420p",
    "-r",
    String(FPS),
    "-c:a",
    "aac",
    "-b:a",
    "160k",
    "-ar",
    "44100",
    "-ac",
    "2",
    "-t",
    String(totalSeconds(imageNames.length)),
    "-movflags",
    "+faststart",
    outputName,
  );
  return args;
}
