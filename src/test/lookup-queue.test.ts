import { afterEach, describe, expect, it, vi } from "vitest";
import { queuedLookup } from "../lib/lookup-queue";

const reply = (body: unknown) => new Response(JSON.stringify(body));
const limited = { code: -1, msg: "Free Api Limit: 1 request/second." };
const found = { code: 0, data: { id: "1", images: ["https://a.tiktokcdn.com/1.jpg"] } };
const noWait = async () => {};

afterEach(() => vi.unstubAllGlobals());

describe("queuedLookup", () => {
  it("retries while the service is busy", async () => {
    const fetch = vi.fn().mockResolvedValueOnce(reply(limited)).mockResolvedValueOnce(reply(found));
    vi.stubGlobal("fetch", fetch);
    const onWaiting = vi.fn();
    const result = await queuedLookup("u", vi.fn(), onWaiting, noWait);
    expect(result.ok).toBe(true);
    expect(onWaiting).toHaveBeenCalledTimes(1);
  });

  it("gives up after six tries", async () => {
    const fetch = vi.fn().mockImplementation(async () => reply(limited));
    vi.stubGlobal("fetch", fetch);
    const result = await queuedLookup("u", vi.fn(), vi.fn(), noWait);
    expect(result.ok).toBe(false);
    expect(fetch).toHaveBeenCalledTimes(6);
  });

  it("uses the server when the browser is blocked", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("blocked")));
    const viaServer = vi.fn().mockResolvedValue({ ok: false, error: "x" });
    await queuedLookup("u", viaServer, vi.fn(), noWait);
    expect(viaServer).toHaveBeenCalledTimes(1);
  });
});
