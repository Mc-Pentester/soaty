import { describe, expect, it, vi } from "vitest";
import { readLimitedBody } from "./read-limited-body";

describe("readLimitedBody", () => {
  it("reads a body within the byte limit", async () => {
    const request = new Request("https://soaty.test", { method: "POST", body: '{"ok":true}' });
    await expect(readLimitedBody(request, 32)).resolves.toBe('{"ok":true}');
  });

  it("rejects a declared oversized body before reading it", async () => {
    const request = new Request("https://soaty.test", {
      method: "POST",
      headers: { "content-length": "9" },
      body: "small",
    });
    await expect(readLimitedBody(request, 8)).resolves.toBeNull();
  });

  it("rejects a chunked body without Content-Length when streamed bytes exceed the limit", async () => {
    const cancel = vi.fn();
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new TextEncoder().encode("123456"));
        controller.enqueue(new TextEncoder().encode("789"));
      },
      cancel,
    });
    const request = new Request("https://soaty.test", { method: "POST", body: stream, duplex: "half" } as RequestInit);
    expect(request.headers.has("content-length")).toBe(false);
    await expect(readLimitedBody(request, 8)).resolves.toBeNull();
    expect(cancel).toHaveBeenCalled();
  });

  it("accepts a streamed body exactly at the byte limit", async () => {
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new TextEncoder().encode("1234"));
        controller.enqueue(new TextEncoder().encode("5678"));
        controller.close();
      },
    });
    const request = new Request("https://soaty.test", { method: "POST", body: stream, duplex: "half" } as RequestInit);
    await expect(readLimitedBody(request, 8)).resolves.toBe("12345678");
  });
});
