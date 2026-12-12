import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { webtoons } from "../app/data/content/webtoons.ts";
import { buildCatalog, catalog } from "../shared/content/catalog.ts";
import { readContent } from "../shared/content/api.ts";
import contract from "../docs/content-api-v1.json" with { type: "json" };

const list = (path: string, query = "") => {
  const result = readContent(path, new URLSearchParams(query));
  if (!("items" in result)) throw new Error("Expected a list");
  return result;
};
const sheldon = "prygody-kota-sheldona";
const chapter = sheldon + "-3";

describe("publication evidence", () => {
  it("excludes chapters without a public state or canonical asset path", () => {
    const sources = structuredClone(webtoons);
    const series = sources.find(row => row.slug === sheldon)!;
    series.chapters.push({ id: 99, image: `/images/webtoons/${sheldon}/chapters/99.jpg`, title: "Draft", publishedAt: null, publicationStatus: "draft" });
    series.chapters[0]!.image = "//other.invalid/private.jpg";
    const built = buildCatalog(sources);
    expect(built.episodes.map(e => e.id)).not.toContain(sheldon + "-99");
    expect(built.episodes.map(e => e.id)).not.toContain(sheldon + "-1");
    expect(built.series.find(s => s.id === sheldon)?.episodeCount).toBe(2);
    expect(built.pages).toHaveLength(5);
    expect(buildCatalog([])).toEqual({ series: [], episodes: [], pages: [] });
  });

  it("publishes only matching local assets and retains the original age ratings", () => {
    expect(catalog.episodes).toHaveLength(6);
    expect(catalog.series).toHaveLength(3);
    expect(catalog.series.filter(s => s.ageRating === "16+").map(s => s.slug).sort())
      .toEqual(["anton-vaibkoder", "otruynyy-svit"]);
    for (const item of [...catalog.series, ...catalog.episodes, ...catalog.pages]) {
      expect(typeof item.id).toBe("string");
      expect(item.publicationStatus).toBe("published");
      for (const [key, value] of Object.entries(item)) {
        if (!key.endsWith("Url")) continue;
        const url = new URL(value);
        expect(url.origin).toBe("https://central-webtoons.pages.dev");
        if (key !== "readingUrl") expect(existsSync(new URL("../public" + url.pathname, import.meta.url))).toBe(true);
      }
    }
  });
});

describe("Content API v1", () => {
  it("returns only fields in the owner contract", () => {
    for (const [shape, records] of [
      [contract.components.schemas.Series, catalog.series],
      [contract.components.schemas.Episode, catalog.episodes],
      [contract.components.schemas.EpisodePage, catalog.pages],
      [contract.components.schemas.Category, list("/v1/categories").items],
    ] as const) {
      for (const record of records) {
        for (const key of shape.required) expect(record).toHaveProperty(key);
        for (const key of Object.keys(record)) expect(shape.properties).toHaveProperty(key);
      }
    }
  });

  it("joins the seven routes and latest-release alias by their public IDs", () => {
    expect(list("/v1/series").pagination).toEqual({ page: 1, pageSize: 20, total: 3 });
    const item = catalog.series.find(s => s.id === sheldon)!;
    expect(readContent("/v1/series/" + sheldon)).toEqual({ schemaVersion: 1, item });
    expect(list(`/v1/series/${sheldon}/episodes`).items).toHaveLength(item.episodeCount);
    const first = list("/v1/episodes/latest").items[0]!;
    expect(first.id).toBe(chapter);
    expect(readContent("/v1/episodes/" + first.id)).toEqual({ schemaVersion: 1, item: first });
    expect(list(`/v1/episodes/${chapter}/pages`).items[0]).toMatchObject({
      episodeId: chapter, number: 1,
      imageUrl: `https://central-webtoons.pages.dev/images/webtoons/${sheldon}/chapters/3.jpg`,
    });
    expect(list("/v1/categories").items.find(x => x.title === "Комедія")).toMatchObject({ seriesCount: 2 });
    expect(list("/v1/releases/latest")).toEqual(list("/v1/episodes/latest"));
  });

  it("serves the published second Anton chapter in the series, detail and pages", () => {
    const seriesId = "anton-vaibkoder";
    const id = seriesId + "-2";
    const reader = `https://central-webtoons.pages.dev/webtoons/${seriesId}/chapter/2`;
    expect(readContent(`/v1/series/${seriesId}`)).toMatchObject({
      item: { episodeCount: 2, ageRating: "16+" },
    });
    expect(list(`/v1/series/${seriesId}/episodes`).items.map(row => row.id))
      .toEqual([seriesId + "-1", id]);
    expect(readContent(`/v1/episodes/${id}`)).toMatchObject({
      item: { id, seriesId, number: 2, readingUrl: reader, publishedAt: null, publicationStatus: "published" },
    });
    expect(list(`/v1/episodes/${id}/pages`).items).toMatchObject([
      { episodeId: id, number: 1, imageUrl: `https://central-webtoons.pages.dev/images/webtoons/${seriesId}/chapters/2.jpg` },
    ]);
  });

  it("sorts before slicing, puts undated episodes last, and retains the total on empty pages", () => {
    const path = "/v1/episodes/latest";
    const all = list(path).items;
    expect(all.slice(-2).map(({ id, publishedAt }) => ({ id, publishedAt }))).toEqual([
      { id: "anton-vaibkoder-1", publishedAt: null },
      { id: "anton-vaibkoder-2", publishedAt: null },
    ]);
    expect(list(path, "page=2&pageSize=2")).toEqual({
      schemaVersion: 1, items: all.slice(2, 4), pagination: { page: 2, pageSize: 2, total: 6 },
    });
    expect(list(path, "page=4&pageSize=2")).toEqual({
      schemaVersion: 1, items: [], pagination: { page: 4, pageSize: 2, total: 6 },
    });
    const sorted = [...all].sort((a, b) => a.title.localeCompare(b.title, "uk", { numeric: true }));
    expect(list(path, "sort=title").items).toEqual(sorted);
  });

  it.each(["page=0", "pageSize=101", "page=-1", "page=1.5", "pageSize=", "sort=random", "page=1&page=2"])(
    "rejects an invalid query (%s)", query => {
      expect(() => list("/v1/series", query)).toThrow(expect.objectContaining({ status: 400 }));
    }
  );
  it.each(["/v1/series/hidden/episodes", "/v1/episodes/secret/pages", "/v1/episodes/1", "/v1/config"])(
    "returns 404 for %s", path => {
      expect(() => readContent(path)).toThrow(expect.objectContaining({ status: 404 }));
    }
  );
});
