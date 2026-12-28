import { afterEach, describe, expect, it, vi } from "vitest";
import { setToken, getToken } from "./auth";
import { testAnswer } from "./playgroundApi";

afterEach(() => {
  vi.unstubAllGlobals();
  sessionStorage.clear();
});
describe("playground API", () => {
  it("authenticates and sends just the question", async () => {
    setToken("preview-token");
    const fetch = vi.fn(async () => new Response(JSON.stringify({reply:"Hello", kind:"normal", inquiry_topic:null, latency_ms:5, sources:[]})));
    vi.stubGlobal("fetch", fetch);
    expect((await testAnswer("Hello?")).reply).toBe("Hello");
    expect(fetch).toHaveBeenCalledWith("/admin/playground", {
      method:"POST", headers:{"Content-Type":"application/json", Authorization:"Bearer preview-token"}, body:JSON.stringify({question:"Hello?"})
    });
  });
  it("shows the server error for a rate limit", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({detail:"too many requests"}), {status:429})));
    await expect(testAnswer("Hello?")).rejects.toMatchObject({message:"too many requests", status:429});
  });
  it("clears an expired admin token", async () => {
    setToken("expired");
    vi.stubGlobal("fetch", vi.fn(async () => new Response("", {status:401})));
    await expect(testAnswer("Hello?")).rejects.toMatchObject({status:401});
    expect(getToken()).toBeNull();
  });
});
