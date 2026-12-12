import type { ContentImages, ImageAsset } from "./types.ts";

const publisher = "https://central-webtoons.pages.dev";
const record = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const fraction = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n) && n >= 0 && n <= 1;

function asset(raw: unknown, id: string, name: string): ImageAsset | undefined {
  if (!record(raw) || raw.url !== `${publisher}/images/content-assets/webtoon/${id}/${name}.webp`
    || typeof raw.alt !== "string" || !raw.alt.trim() || typeof raw.width !== "number" || typeof raw.height !== "number"
    || !Number.isSafeInteger(raw.width) || !Number.isSafeInteger(raw.height) || raw.width <= 0 || raw.height <= 0) return;
  const point = raw.focalPoint;
  if (point !== undefined && (!record(point) || !fraction(point.x) || !fraction(point.y))) return;
  return { url: raw.url as string, width: raw.width, height: raw.height, alt: raw.alt,
    ...(record(point) ? { focalPoint: { x: point.x as number, y: point.y as number } } : {}) };
}

// A malformed or partial optional extension must not break the original v1 API.
export function imagesFor(manifest: unknown, id: string): ContentImages | undefined {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id) || !record(manifest) || manifest.schemaVersion !== 1 || !record(manifest.items)
    || !Object.hasOwn(manifest.items, id)) return;
  const v = manifest.items[id];
  if (!record(v) || !record(v.banner)) return;
  const small = asset(v.small, id, "small"), mid = asset(v.mid, id, "mid"), big = asset(v.big, id, "big");
  const desktop = asset(v.banner.desktop, id, "banner-desktop"), mobile = asset(v.banner.mobile, id, "banner-mobile");
  if (!small || !mid || !big || !desktop || !mobile) return;
  return { small, mid, big, banner: { desktop, mobile } };
}
