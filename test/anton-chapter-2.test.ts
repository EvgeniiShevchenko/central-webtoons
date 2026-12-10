import { fileURLToPath } from "node:url";
import { setup, url } from "@nuxt/test-utils/e2e";
import { describe, expect, it } from "vitest";
import anton from "../app/data/content/webtoons/anton-vaibkoder.json";

const seriesRoute = "/webtoons/anton-vaibkoder";
const chapterRoute = `${seriesRoute}/chapter/2`;
const title = "Глава 2 — Каструля не відповідає";
const image = "/images/webtoons/anton-vaibkoder/chapters/2.jpg";

describe("Anton chapter 2", async () => {
  await setup({
    rootDir: fileURLToPath(new URL("..", import.meta.url)),
    browser: false,
  });

  it("lists both chapters in order and retains the series age rating", async () => {
    expect(anton.ageRating).toBe("16+");
    expect(anton.chapters.map(({ id }) => id)).toEqual([1, 2]);
    const response = await fetch(url(seriesRoute));
    const html = await response.text();
    expect(response.status).toBe(200);
    expect(html).toContain(`href="${seriesRoute}/chapter/1"`);
    expect(html).toContain(`href="${chapterRoute}"`);
    expect(html).toContain(title);
  });

  it("serves the chapter title and correctly identified JPEG from the real reader", async () => {
    const response = await fetch(url(chapterRoute));
    const html = await response.text();
    expect(response.status).toBe(200);
    expect(html).toContain(`src="${image}"`);
    expect(html).toContain(`alt="${title}"`);
    const asset = await fetch(url(image));
    expect(asset.status).toBe(200);
    expect(asset.headers.get("content-type")).toMatch(/^image\/jpeg(?:;|$)/);
    const bytes = new Uint8Array(await asset.arrayBuffer());
    expect(bytes.subarray(0, 3)).toEqual(new Uint8Array([0xff, 0xd8, 0xff]));
    expect(bytes.subarray(-2)).toEqual(new Uint8Array([0xff, 0xd9]));
  });

  it("returns 404 for a missing chapter rather than falling back to chapter 2", async () => {
    const response = await fetch(url(`${seriesRoute}/chapter/9999`));
    expect(response.status).toBe(404);
  });
});
