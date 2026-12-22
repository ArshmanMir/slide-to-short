export type Slideshow = {
  id: string;
  title: string;
  author: string;
  images: string[];
  audio: string | null;
};

export type ResolveResult = { ok: true; slideshow: Slideshow } | { ok: false; error: string };

const TIKWM_ENDPOINT = "https://www.tikwm.com/api/";

type TikwmResponse = {
  code?: number;
  msg?: string;
  data?: {
    id?: string;
    title?: string;
    images?: unknown;
    music?: string;
    music_info?: { play?: string };
    author?: { unique_id?: string };
  };
};

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Looks a TikTok post up through the TikWM API and returns its photos (in order) and sound. */
export async function resolveSlideshow(url: string): Promise<ResolveResult> {
  for (let attempt = 0; attempt < 3; attempt++) {
    let json: TikwmResponse;
    try {
      const response = await fetch(TIKWM_ENDPOINT, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          "User-Agent": "Mozilla/5.0 (compatible; SlideshowConverter/1.0)",
          Accept: "application/json",
        },
        body: new URLSearchParams({ url, hd: "1" }).toString(),
      });
      const text = await response.text();
      if (!response.ok) {
        console.error(`TikWM request failed [${response.status}]: ${text.slice(0, 300)}`);
        return { ok: false, error: `The TikTok lookup service answered with an error (${response.status}). Try again in a minute.` };
      }
      json = JSON.parse(text) as TikwmResponse;
    } catch (error) {
      console.error("TikWM request error", error);
      return { ok: false, error: "The TikTok lookup service could not be reached. Try again in a minute." };
    }

    if (json.code !== 0 || !json.data) {
      const msg = json.msg ?? "Unknown error";
      if (/limit/i.test(msg) && attempt < 2) {
        await sleep(1300);
        continue;
      }
      if (/limit/i.test(msg)) {
        return { ok: false, error: "The free TikTok lookup service is busy (1 request per second). Try this link again." };
      }
      if (/pars/i.test(msg)) {
        return { ok: false, error: "TikTok post not found. It may be private, deleted or the link is wrong." };
      }
      return { ok: false, error: `TikTok lookup failed: ${msg}` };
    }

    const images = Array.isArray(json.data.images)
      ? json.data.images.filter((u): u is string => typeof u === "string" && u.startsWith("https://"))
      : [];
    if (images.length === 0) {
      return { ok: false, error: "This link is a regular video, not a photo slideshow." };
    }
    const audio = json.data.music_info?.play || json.data.music || null;
    return {
      ok: true,
      slideshow: {
        id: json.data.id ?? "",
        title: json.data.title ?? "",
        author: json.data.author?.unique_id ?? "",
        images,
        audio: audio && audio.startsWith("https://") ? audio : null,
      },
    };
  }
  return { ok: false, error: "The TikTok lookup service is busy. Try this link again." };
}
