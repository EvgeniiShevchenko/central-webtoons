import type { Series, Episode, EpisodePage, Category, ListPayload, DetailPayload } from "./types.ts";

type Item = Series | Episode | EpisodePage | Category;
type Resource = { items: Item[] } | { item: Item };

// The same set of public resources backs HTTP lookup and static export.
export function publicResources(catalog: { series: Series[]; episodes: Episode[]; pages: EpisodePage[] }): Map<string, Resource> {
  const resources = new Map<string, Resource>([
    ["/v1/series", { items: catalog.series }],
    ["/v1/releases/latest", { items: catalog.episodes }],
    ["/v1/episodes/latest", { items: catalog.episodes }],
  ]);
  const categories = new Map<string, Category>();
  for (const item of catalog.series) {
    for (const genre of new Set(item.genres)) {
      const category = categories.get(genre) ?? {
        id: genre, title: genre, seriesCount: 0, publishedAt: null, publicationStatus: "published",
      };
      category.seriesCount++;
      if (item.publishedAt && (!category.publishedAt || item.publishedAt < category.publishedAt)) {
        category.publishedAt = item.publishedAt;
      }
      categories.set(genre, category);
    }
    resources.set(`/v1/series/${item.id}`, { item });
    resources.set(`/v1/series/${item.id}/episodes`, {
      items: catalog.episodes.filter(episode => episode.seriesId === item.id),
    });
  }
  for (const item of catalog.episodes) {
    resources.set(`/v1/episodes/${item.id}`, { item });
    resources.set(`/v1/episodes/${item.id}/pages`, {
      items: catalog.pages.filter(page => page.episodeId === item.id),
    });
  }
  resources.set("/v1/categories", { items: [...categories.values()] });
  return resources;
}

const titles = new Intl.Collator("uk", { numeric: true });

export class ContentError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function positiveInteger(query: URLSearchParams, key: string, fallback: number, max = Number.MAX_SAFE_INTEGER) {
  const raw = query.get(key);
  if (raw === null) return fallback;
  const value = Number(raw);
  if (!/^[1-9]\d*$/.test(raw) || !Number.isSafeInteger(value) || value > max) {
    throw new ContentError(400, `Invalid ${key}`);
  }
  return value;
}

function byLatest(a: Item, b: Item) {
  if (a.publishedAt === b.publishedAt) return 0;
  if (a.publishedAt === null) return 1;
  if (b.publishedAt === null) return -1;
  return Date.parse(b.publishedAt) - Date.parse(a.publishedAt);
}

export function readResource(resources: Map<string, Resource>, path: string, query = new URLSearchParams()): ListPayload<Item> | DetailPayload<Item> {
  const resource = resources.get(path.replace(/\/$/, ""));
  if (!resource) throw new ContentError(404, "Content not found");
  if ("item" in resource) return { schemaVersion: 1, item: resource.item };

  for (const key of ["page", "pageSize", "sort"]) {
    if (query.getAll(key).length > 1) throw new ContentError(400, `Repeated ${key}`);
  }
  const page = positiveInteger(query, "page", 1);
  const pageSize = positiveInteger(query, "pageSize", 20, 100);
  const sort = query.get("sort") ?? "latest";
  if (sort !== "latest" && sort !== "title") throw new ContentError(400, "Invalid sort");
  const sorted = [...resource.items].sort((a, b) =>
    (sort === "latest" ? byLatest(a, b) : 0) || titles.compare(a.title, b.title) || titles.compare(a.id, b.id)
  );
  const start = (page - 1) * pageSize;
  return {
    schemaVersion: 1, items: sorted.slice(start, start + pageSize),
    pagination: { page, pageSize, total: sorted.length },
  };
}
