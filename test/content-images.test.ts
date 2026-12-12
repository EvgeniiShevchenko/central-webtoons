import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import manifest from "../shared/content/content-images.json" with {type:"json"};
import { imagesFor } from "../shared/content/images.ts";
import { catalog } from "../shared/content/catalog.ts";
const id="prygody-kota-sheldona-3";
describe("optional image variants",()=>{
  it("hydrates every published release without replacing original URLs",()=>{
    for(const row of [...catalog.series,...catalog.episodes]) {
      expect(row.images).toBeDefined();
      const series = "seriesId" in row ? row.seriesId : row.id;
      const shape = series === "anton-vaibkoder" ? [128, 120, 512, 479, 1024,957]
        : series === "otruynyy-svit" ? [108,192,432,768,864,1536] : [128,171,512,683,1024,1365];
      for (const [index, name] of (["small","mid","big"] as const).entries()) {
        const asset = row.images![name];
        expect([asset.width, asset.height]).toEqual(shape.slice(index * 2, index * 2 + 2));
        expect(existsSync(new URL("../public" + new URL(asset.url).pathname, import.meta.url))).toBe(true);
      }
      expect(row.coverUrl).toContain("/images/webtoons/");
      expect(row.images?.banner.desktop.url).not.toBe(row.images?.banner.mobile.url);
    }
    expect(catalog.episodes.find(e=>e.id===id)?.images?.banner.mobile.url).toContain("/"+id+"/");
  });
  it.each(["foreign URL","bad focal point","missing variant","unknown version"])("refuses %s",condition=>{
    const raw=structuredClone(manifest);
    const input=raw.items[id];
    if(condition==="foreign URL") input.small.url="https://other.invalid/small.webp";
    if(condition==="bad focal point") input.banner.desktop.focalPoint.x=1.5;
    if(condition==="missing variant") Reflect.deleteProperty(input,"mid");
    if(condition==="unknown version") raw.schemaVersion=2;
    expect(imagesFor(raw,id)).toBeUndefined();
  });
});
