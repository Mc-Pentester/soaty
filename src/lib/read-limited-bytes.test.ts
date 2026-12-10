import { describe, expect, it, vi } from "vitest";
import { readLimitedBytes } from "./read-limited-bytes";

describe("readLimitedBytes", () => {
  it("reads binary bytes within the limit", async () => {
    const request = new Request("https://soaty.test", { method: "POST", body: new Uint8Array([0, 255, 1]) });
    await expect(readLimitedBytes(request, 3)).resolves.toEqual(new Uint8Array([0, 255, 1]));
  });
  it("rejects declared and streamed oversized bodies", async () => {
    const declared = new Request("https://soaty.test", { method: "POST", headers: { "content-length": "9" }, body: "123456789" });
    await expect(readLimitedBytes(declared, 8)).resolves.toBeNull();
    const cancel = vi.fn();
    const stream = new ReadableStream<Uint8Array>({ start(controller) { controller.enqueue(new Uint8Array(5)); controller.enqueue(new Uint8Array(5)); }, cancel });
    const chunked = new Request("https://soaty.test", { method: "POST", body: stream, duplex: "half" } as RequestInit);
    await expect(readLimitedBytes(chunked, 8)).resolves.toBeNull();
    expect(cancel).toHaveBeenCalled();
  });
});
