import { fileURLToPath } from "node:url";
import { setup, url } from "@nuxt/test-utils/e2e";
import { describe, expect, it } from "vitest";
import qrConfig from "../app/data/config/qr.json";
import { isValidQrDestination } from "../server/utils/isValidQrDestination";

describe("QR destination validation", () => {
  it("accepts the configured internal destination", () => {
    expect(isValidQrDestination(qrConfig.destination)).toBe(true);
  });

  it.each([
    ["empty destination", ""],
    ["blank destination", " "],
    ["non-string destination", null],
    ["external URL", "https://google.com"],
    ["protocol-relative URL", "//google.com"],
    ["relative path", "webtoons/test"],
    ["direct self redirect", "/qr"],
    ["self redirect with a trailing slash", "/qr/"],
    ["normalized self redirect", "/webtoons/../qr"],
  ])("rejects %s", (_case, destination) => {
    expect(isValidQrDestination(destination)).toBe(false);
  });
});

describe("GET /qr", async () => {
  await setup({
    rootDir: fileURLToPath(new URL("..", import.meta.url)),
    browser: false,
  });

  it("returns the configured temporary redirect without caching", async () => {
    const response = await fetch(url("/qr"), {
      redirect: "manual",
    });

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe(qrConfig.destination);
    expect(response.headers.get("cache-control")).toBe(
      "no-store, max-age=0"
    );
  });
});
