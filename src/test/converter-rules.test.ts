import { describe, expect, it } from "vitest";

import { buildFfmpegArgs, totalSeconds } from "@/lib/ffmpeg-args";
import { isTikTokUrl, parseLinks } from "@/lib/links";

describe("link rules", () => {
  it("accepts full and short TikTok links", () => {
    expect(isTikTokUrl("https://www.tiktok.com/@user/photo/7301234567890123456")).toBe(true);
    expect(isTikTokUrl("https://vm.tiktok.com/ZMabc123/")).toBe(true);
    expect(isTikTokUrl("https://vt.tiktok.com/ZSabc123/")).toBe(true);
  });

  it("rejects addresses that are not TikTok", () => {
    expect(isTikTokUrl("https://www.youtube.com/watch?v=1")).toBe(false);
    expect(isTikTokUrl("https://tiktok.com.evil.example/x")).toBe(false);
    expect(isTikTokUrl("https://nottiktok.com/x")).toBe(false);
    expect(parseLinks("https://vm.tiktok.com/a/\nhttps://example.com/b").invalid).toEqual([
      "https://example.com/b",
    ]);
  });

  it("allows 10 links and flags an 11th", () => {
    const lines = (n: number) =>
      Array.from({ length: n }, (_, i) => `https://vm.tiktok.com/code${i}/`).join("\n");
    expect(parseLinks(lines(10)).tooMany).toBe(false);
    expect(parseLinks(lines(11)).tooMany).toBe(true);
  });
});

describe("video rules", () => {
  const args = buildFfmpegArgs(["a.jpg", "b.jpg", "c.jpg"], "audio.m4a", "out.mp4");
  const value = (flag: string) => args[args.indexOf(flag) + 1];

  it("gives each photo 2.5 seconds at 30 fps", () => {
    expect(totalSeconds(3)).toBe(7.5);
    expect(value("-t")).toBe("7.5");
    expect(value("-r")).toBe("30");
    expect(value("-filter_complex")).toContain("loop=loop=83:size=1");
    expect(value("-filter_complex")).toContain("loop=loop=74:size=1");
  });

  it("slides each new photo in like a swipe", () => {
    const filter = value("-filter_complex") ?? "";
    expect(filter).toContain("xfade=transition=slideleft:duration=0.3:offset=2.5[x1]");
    expect(filter).toContain("xfade=transition=slideleft:duration=0.3:offset=5[v]");
  });

  it("makes 1080x1920 H.264 + AAC in yuv420p with black bars, no cropping", () => {
    const filter = value("-filter_complex") ?? "";
    expect(filter).toContain("scale=1080:1920:force_original_aspect_ratio=decrease");
    expect(filter).toContain("pad=1080:1920:(ow-iw)/2:(oh-ih)/2:color=black");
    expect(value("-c:v")).toBe("libx264");
    expect(value("-c:a")).toBe("aac");
    expect(value("-pix_fmt")).toBe("yuv420p");
  });

  it("loops the sound from the start and cuts it at the video length", () => {
    const audioAt = args.indexOf("audio.m4a");
    expect(args.slice(audioAt - 3, audioAt)).toEqual(["-stream_loop", "-1", "-i"]);
  });
});
