export interface ImageAsset {
  url: string;
  width: number;
  height: number;
  alt: string;
  /** Fraction of intrinsic width/height, measured from top left. */
  focalPoint?: { x: number; y: number };
}

export interface ContentImages {
  small: ImageAsset;
  mid: ImageAsset;
  big: ImageAsset;
  banner: { desktop: ImageAsset; mobile: ImageAsset };
}

interface Publication {
  images?: ContentImages;
  id: string;
  title: string;
  coverUrl: string;
  bannerUrl: string;
  thumbnailUrl: string;
  readingUrl: string;
  publishedAt: string | null;
  publicationStatus: "published";
}

export interface Series extends Publication {
  slug: string;
  description: string;
  genres: string[];
  episodeCount: number;
  ageRating: string;
}

export interface Episode extends Publication {
  seriesId: string;
  number: number;
}

export interface ListPayload<T> {
  schemaVersion: 1;
  items: T[];
  pagination: { page: number; pageSize: number; total: number };
}

export interface DetailPayload<T> {
  schemaVersion: 1;
  item: T;
}

export interface EpisodePage {
  id: string;
  episodeId: string;
  number: number;
  title: string;
  imageUrl: string;
  publishedAt: string | null;
  publicationStatus: "published";
}

export interface Category {
  id: string;
  title: string;
  seriesCount: number;
  publishedAt: string | null;
  publicationStatus: "published";
}
