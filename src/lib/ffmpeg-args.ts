export const SLIDE_SECONDS = 2.5;
export const FPS = 30;
export const WIDTH = 1080;
export const HEIGHT = 1920;
export const FRAMES_PER_SLIDE = SLIDE_SECONDS * FPS; // 75
export const SLIDE_TRANSITION_SECONDS = 0.3;
const TRANSITION_FRAMES = Math.round(SLIDE_TRANSITION_SECONDS * FPS); // 9

export function totalSeconds(slideCount: number): number {
  return slideCount * SLIDE_SECONDS;
}

/**
 * FFmpeg arguments for one slideshow: every photo is fitted inside 1080x1920 without
 * cropping or stretching (black fills the rest) and gets 2.5 s at 30 fps. Each new photo
 * slides in from the right, like a swipe, during the first 0.3 s of its turn.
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
    `pad=${WIDTH}:${HEIGHT}:(ow-iw)/2:(oh-ih)/2:color=black,setsar=1,format=yuv420p`;
  const count = imageNames.length;
  // Every photo but the last lasts a little longer, so it is still there while the next slides in.
  const chains = imageNames.map((_, i) => {
    const frames = FRAMES_PER_SLIDE + (i < count - 1 ? TRANSITION_FRAMES : 0);
    const label = count === 1 ? "v" : `v${i}`;
    return `[${i}:v]${fit},loop=loop=${frames - 1}:size=1:start=0,setpts=N/(${FPS}*TB),fps=${FPS}[${label}]`;
  });
  let previous = "v0";
  for (let i = 1; i < count; i++) {
    const label = i === count - 1 ? "v" : `x${i}`;
    chains.push(
      `[${previous}][v${i}]xfade=transition=slideleft:duration=${SLIDE_TRANSITION_SECONDS}:offset=${i * SLIDE_SECONDS}[${label}]`,
    );
    previous = label;
  }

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
