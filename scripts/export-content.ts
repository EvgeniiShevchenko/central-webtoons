import { mkdir, mkdtemp, readFile, rename, rm, writeFile } from "node:fs/promises";
import { stripTypeScriptTypes } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
await import("./sync-webtoon-catalog.mjs");
const { catalog } = await import("../shared/content/catalog.ts");
import { readContent, resources } from "../shared/content/api.ts";

// This directory belongs to the exporter. Replace it as a unit so withdrawn pages disappear.
const root = fileURLToPath(new URL("../.content-export/", import.meta.url));
const destination = join(root, "content-api");
await mkdir(root, { recursive: true });
const stage = await mkdtemp(join(root, ".content-api-"));
const output = join(stage, "new");
const previous = join(stage, "previous");
let previousNeedsRestore = false;
try {
  for (const path of resources.keys()) {
    const file = join(output, path + ".json");
    await mkdir(dirname(file), { recursive: true });
    const payload = readContent(path);
    await writeFile(file, JSON.stringify(payload) + "\n");
    if ("items" in payload) {
      const { pageSize, total } = payload.pagination;
      for (let page = 2; page <= Math.ceil(total / pageSize); page++) {
        const query = new URLSearchParams({ page: String(page) });
        await writeFile(file.replace(/\.json$/, `.page-${page}.json`), JSON.stringify(readContent(path, query)) + "\n");
      }
    }
  }

  // Cloudflare Pages can run the very same query logic on extensionless routes.
  const api = await readFile(new URL("../shared/content/resources.ts", import.meta.url), "utf8");
  const handler = await readFile(new URL("./content-worker.js", import.meta.url), "utf8");
  const worker = [
    stripTypeScriptTypes(api),
    `const resources = publicResources(${JSON.stringify(catalog)});`,
    handler,
  ].join("\n");
  await writeFile(join(output, "_worker.js"), worker);
  try {
    await rename(destination, previous);
    previousNeedsRestore = true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
  try {
    await rename(output, destination);
    previousNeedsRestore = false;
  } catch (error) {
    if (previousNeedsRestore) {
      await rename(previous, destination);
      previousNeedsRestore = false;
    }
    throw error;
  }
} finally {
  if (!previousNeedsRestore) await rm(stage, { recursive: true, force: true });
}
console.log(`Exported ${resources.size} JSON snapshots to .content-export/content-api`);
