import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { isTikTokUrl } from "./links";
import { resolveSlideshow } from "./tiktok.server";

export const getSlideshow = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        url: z.string().max(500).refine(isTikTokUrl, "Only TikTok links are accepted"),
      })
      .parse(d),
  )
  .handler(async ({ data }) => resolveSlideshow(data.url));
