// Adds unpublished/published test metadata only inside a throwaway producer copy.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cp, mkdtemp, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
const src = fileURLToPath(new URL("../", import.meta.url));
const root = await mkdtemp(join(tmpdir(), "webtoon-image-export-"));
const load = async f => JSON.parse(await readFile(join(root, f), "utf8"));
const save = (f, data) => writeFile(join(root, f), JSON.stringify(data));
try {
  const slug = "prygody-kota-sheldona";
  for (const name of ["app/data/content", "shared/content", "scripts", "package.json",
    `public/images/webtoons/${slug}/banner.webp`]) {
    await mkdir(dirname(join(root, name)), {recursive:true});
    await cp(join(src,name),join(root,name),{recursive:true});
  }
  const pages = join(root,"public/images/webtoons",slug,"chapters");
  await mkdir(pages,{recursive:true});
  await cp(join(src,"public/images/webtoons",slug,"chapters","3.jpg"),join(pages,"104.jpg"));
  const input = `app/data/content/webtoons/${slug}.json`;
  const series = await load(input);
  for (const name of await readdir(join(root, "app/data/content/webtoons"))) {
    if (name !== slug + ".json") await rm(join(root, "app/data/content/webtoons", name));
  }
  series.chapters = [];
  const date = "2026-07-01";
  series.chapters.push({id:104, title:"Isolated release", publicationStatus:"published", image:`/images/webtoons/${slug}/chapters/104.jpg`, publishedAt:date},
    {id:105, title:"Unpublished", image:`/images/webtoons/${slug}/chapters/105.jpg`, publishedAt:date});
  await save(input, series);
  await save("shared/content/content-images.json",{schemaVersion:1,items:{}});
  // Editorial preparation is explicit; ordinary feed export stays Node-only.
  execFileSync("npm",["run","content:images"],{cwd:root,stdio:"inherit",timeout:180000});
  execFileSync("npm",["run","export:content"],{cwd:root,stdio:"inherit",timeout:180000});
  const manifest = await load("shared/content/content-images.json");
  assert.deepEqual(Object.keys(manifest.items).sort(),[slug,slug+"-104"]);
  const latest = await load(".content-export/content-api/v1/episodes/latest.json");
  assert.equal(latest.items.length,1);
  assert.equal(latest.items[0].id,slug+"-104");
  assert.deepEqual(latest.items[0].images,manifest.items[slug+"-104"]);
  const shapes = {small:[128,171],mid:[512,683],big:[1024,1365],"banner-desktop":[1920,480],"banner-mobile":[768,960]};
  const base = `public/images/content-assets/webtoon/${slug}-104/`;
  for (const name of Object.keys(shapes)) {
    const b = await readFile(join(root,base+name+".webp"));
    assert.equal(b.toString("ascii",0,4),"RIFF");
    assert.equal(b.toString("ascii",8,12),"WEBP");
    const item = name.startsWith("banner-") ? latest.items[0].images.banner[name.split("-")[1]] : latest.items[0].images[name];
    assert.deepEqual([item.width,item.height],shapes[name]);
  }
  const { default: handler }=await import(pathToFileURL(join(root,".content-export/content-api/_worker.js")).href);
  const reply=await handler.fetch(new Request("https://example.invalid/v1/episodes/latest"),{});
  assert.deepEqual((await reply.json()).items,latest.items);
  console.log("PASS Fresh chapter: 5 generated WebP + API feed + worker, inherited art direction; draft excluded.");
} finally { await rm(root,{recursive:true,force:true}); }
