import { webtoons } from "@/data/content/webtoons";
import coverManifest from "#shared/content/content-images.json";

function getCover(slug: string, variant: "mid" | "big") {
  const id = slug as keyof typeof coverManifest.items;
  if (!Object.hasOwn(coverManifest.items, id)) return;
  const asset = coverManifest.items[id][variant];
  return { ...asset, url: new URL(asset.url).pathname };
}

export function useWebtoons() {
  function getWebtoons() {
    return webtoons;
  }

  function getWebtoon(slug: string) {
    return webtoons.find((webtoon) => webtoon.slug === slug) ?? null;
  }

  function getChapter(webtoonSlug: string, chapterId: number) {
    const webtoon = getWebtoon(webtoonSlug);

    if (!webtoon) {
      return null;
    }

    return webtoon.chapters.find((chapter) => chapter.id === chapterId) ?? null;
  }

  return {
    getWebtoons,
    getWebtoon,
    getChapter,
    getCover,
  };
}
