import manifest from "./content-images.json" with { type: "json" };
import { imagesFor } from "./images.ts";
import { publicResources } from "./resources.ts";
import { webtoons } from "../../app/data/content/webtoons.ts";
import type { Episode, EpisodePage, Series } from "./types.ts";

const origin = "https://central-webtoons.pages.dev";

type SourceSeries = Omit<(typeof webtoons)[number], "chapters"> & {
  chapters: { id: number; title: string; image: string; publishedAt?: string | null; publicationStatus?: string }[];
};

export function buildCatalog(sources: SourceSeries[], imageManifest: unknown = manifest) {
  const series: Series[] = [];
  const episodes: Episode[] = [];
  const pages: EpisodePage[] = [];

  for (const source of sources) {
    const { slug, title, description, genres, ageRating } = source;
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) continue;
    const imageDir = `/images/webtoons/${slug}`;
    // The sync step validates the local canonical artwork and strips non-public chapters.
    if (source.cover !== `${imageDir}/banner.webp` || source.banner !== source.cover) continue;

    const seriesUrl = `${origin}/webtoons/${slug}`;
    const coverUrl = origin + source.cover;
    const seriesImages = imagesFor(imageManifest, slug);
    const artwork = { ...(seriesImages ? { images: seriesImages } : {}), coverUrl, bannerUrl: coverUrl, thumbnailUrl: coverUrl };
    const publicEpisodes: Episode[] = [];

    for (const chapter of source.chapters) {
      if (!Number.isSafeInteger(chapter.id) || chapter.id < 1) continue;
      const readingUrl = `${seriesUrl}/chapter/${chapter.id}`;
      if (chapter.publicationStatus !== "published") continue;
      const publishedAt = chapter.publishedAt ?? null;
      if (chapter.image !== `${imageDir}/chapters/${chapter.id}.jpg`) continue;

      const episodeId = `${slug}-${chapter.id}`;
      const episodeImages = imagesFor(imageManifest, episodeId);
      publicEpisodes.push({
        id: episodeId, seriesId: slug, number: chapter.id, title: chapter.title,
        ...artwork, ...(episodeImages ? { images: episodeImages } : {}), readingUrl, publishedAt, publicationStatus: "published",
      });
      pages.push({
        id: `${episodeId}-1`, episodeId, number: 1, title: chapter.title,
        imageUrl: origin + chapter.image, publishedAt, publicationStatus: "published",
      });
    }

    if (!publicEpisodes.length) continue;
    const knownDates = publicEpisodes.flatMap(e => e.publishedAt ? [e.publishedAt] : []).sort();
    series.push({
      id: slug, slug, title, description, ...artwork, genres, ageRating,
      episodeCount: publicEpisodes.length, readingUrl: seriesUrl,
      publishedAt: knownDates[0] ?? null, publicationStatus: "published",
    });
    episodes.push(...publicEpisodes);
  }

  return { series, episodes, pages };
}

export const catalog = buildCatalog(webtoons);
export const resources = publicResources(catalog);
