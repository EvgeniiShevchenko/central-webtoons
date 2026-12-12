// Runs before build, generate and static content export. No network or deployment.
import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
await import("./sync-webtoon-catalog.mjs");
const { catalog } = await import("../shared/content/catalog.ts");
import { imagesFor } from "../shared/content/images.ts";

const root = fileURLToPath(new URL("../", import.meta.url));
const recipe = JSON.parse(await readFile(join(root, "shared/content/image-recipes.json"), "utf8"));
const publisher = "https://central-webtoons.pages.dev";
if (recipe.schemaVersion !== 1 || recipe.origin !== publisher || recipe.module !== "webtoon" || !Array.isArray(recipe.items))
  throw new Error("Invalid Webtoon publisher recipe");

type Direction = { id: string; master: string; alt: string; [key: string]: unknown };
const directions = new Map<string, Direction>();
for (const row of recipe.items as Direction[]) {
  if (directions.has(row.id)) throw new Error("Duplicate image recipe: " + row.id);
  directions.set(row.id, row);
}
const items = [];
for (const row of [...catalog.series, ...catalog.episodes]) {
  // A new chapter automatically inherits its series' approved framing unless its own
  // direction is present. Never prepare a draft just because a recipe exists.
  const direction = directions.get(row.id) ?? ("seriesId" in row ? directions.get(row.seriesId) : undefined);
  if (!direction) throw new Error("Add approved desktop/mobile art direction for published series " + row.id);
  if (direction.master !== new URL(row.coverUrl).pathname.slice(1)) throw new Error("Master differs from published series cover: " + row.id);
  items.push({ ...direction, id: row.id });
}
const scratch = await mkdtemp(join(tmpdir(), "webtoon-published-images-"));
try {
  const filtered = join(scratch, "recipe.json");
  const manifest = join(root, "shared/content/content-images.json");
  await writeFile(filtered, JSON.stringify({ ...recipe, items }));
  const publicRoot = join(root, "public");
  execFileSync(process.env.CONTENT_IMAGES_PYTHON || "python3", [
    join(root, "scripts/generate-content-images.py"), "--recipe", filtered,
    "--source-root", publicRoot, "--public-root", publicRoot, "--manifest", manifest,
  ], { stdio: "inherit" });
  const generated = JSON.parse(await readFile(manifest, "utf8"));
  if (Object.keys(generated.items).length !== items.length || !items.every(({id}) => imagesFor(generated, id)))
    throw new Error("Generated manifest doesn't match published Webtoon catalog");
} finally {
  await rm(scratch, { recursive: true, force: true });
}
