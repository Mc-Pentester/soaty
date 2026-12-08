import { describe, expect, it } from "vitest";
import { InvalidJsonBodyError, parseJsonBody } from "./request-json";

describe("parseJsonBody", () => {
  it("returns parsed JSON payloads", async () => {
    const request = new Request("https://soaty.test/api/internal/users", { method: "POST", body: JSON.stringify({ name: "Membre SOATY" }), headers: { "content-type": "application/json" } });
    await expect(parseJsonBody(request)).resolves.toEqual({ name: "Membre SOATY" });
  });
  it("raises a typed error for malformed JSON", async () => {
    const request = new Request("https://soaty.test/api/internal/users", { method: "POST", body: "{invalid-json", headers: { "content-type": "application/json" } });
    await expect(parseJsonBody(request)).rejects.toBeInstanceOf(InvalidJsonBodyError);
  });
});
