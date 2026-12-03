import rawArticles from "./news.json";

export type NewsCategory = "Enugu & Region" | "Nigeria" | "Africa" | "World";

export type NewsArticle = {
  slug: string;
  title: string;
  category: NewsCategory;
  publishedAt: string;
  byline: "OSDA News Correspondence";
  excerpt: string;
  image: string;
  imageAlt: string;
  imageCaption?: string;
  imageCredit?: string;
  imageLicense?: string;
  imageLicenseUrl?: string;
  imageSource?: string;
  body: string[];
};

export const NEWS_CATEGORIES: NewsCategory[] = ["Enugu & Region", "Nigeria", "Africa", "World"];

export const newsArticles = (rawArticles as NewsArticle[]).sort((a, b) =>
  b.publishedAt.localeCompare(a.publishedAt),
);
export const latestEditionDate = newsArticles[0]?.publishedAt ?? "";
export const latestEditionArticles = newsArticles.filter((article) => article.publishedAt === latestEditionDate);

// The home page presents only current reporting. Older stories stay in the
// archive instead of being presented as recent when an edition is delayed.
export const HOMEPAGE_NEWS_DAYS = 21;
const latestEditionTime = Date.parse(`${latestEditionDate}T12:00:00Z`);
const homepageNewsCutoff = Number.isNaN(latestEditionTime)
  ? ""
  : new Date(latestEditionTime - HOMEPAGE_NEWS_DAYS * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
export const recentNewsArticles = newsArticles
  .filter((article) => article.publishedAt > homepageNewsCutoff)
  .slice(0, 12);
export const homepageNewsArticles = recentNewsArticles.length ? recentNewsArticles : latestEditionArticles;
