import { execFileSync } from "node:child_process";
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { expect, it } from "vitest";

it("discovers a new series, writes deterministic public metadata and fails closed on draft media", async () => {
  const root = await mkdtemp(join(tmpdir(), "webtoon-catalog-sync-"));
  const write = async (name: string, value: string) => {
    await mkdir(dirname(join(root, name)), { recursive: true });
    await writeFile(join(root, name), value);
  };
  const lecture = "app/data/content/webtoons/test-series.json";
  const publicBase = "public/images/webtoons/test-series";
  const module = join(root, "app/data/content/webtoons.generated.ts");
  const script = join(root, "scripts/sync-webtoon-catalog.mjs");
  const sync = () => execFileSync(process.execPath, [script], { stdio: "pipe" });
  try {
    await mkdir(dirname(script), { recursive: true });
    await cp(new URL("../scripts/sync-webtoon-catalog.mjs", import.meta.url), script);
    const chapters = [
      { id: 1, title: "Published", publicationStatus: "published", image: "/images/webtoons/test-series/chapters/1.jpg", privateNote: "do not ship" },
      { id: 2, title: "Draft only", image: "/images/webtoons/test-series/chapters/2.jpg" },
      { id: 3, title: "Scheduled", image: "/images/webtoons/test-series/chapters/3.jpg", publicationStatus: "published", publishedAt: "2999-01-01" },
    ];
    const cover = "/images/webtoons/test-series/banner.webp";
    const series = { slug: "test-series", title: "New series", description: "Description", author: "Author", status: "ongoing",
      ageRating: "16+", genres: ["Test"], stats: { views: 0, likes: 0 }, cover, banner: cover, chapters };
    await write(lecture, JSON.stringify(series));
    await write(publicBase + "/banner.webp", "fixture cover");
    await write(publicBase + "/chapters/1.jpg", "fixture image");
    sync();
    const first = await readFile(module, "utf8");
    expect(first).toContain("New series");
    expect(first).toContain("Published");
    expect(first).not.toMatch(/Draft only|Scheduled|do not ship/);
    sync();
    expect(await readFile(module, "utf8")).toBe(first);
    await write(publicBase + "/chapters/2.jpg", "should never be published");
    expect(sync).toThrow(/unpublished chapter is in the public directory/);
    await rm(join(root, publicBase, "chapters/2.jpg"));
    await rm(join(root, publicBase, "chapters/1.jpg"));
    expect(sync).toThrow(/missing title or canonical public JPEG/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
