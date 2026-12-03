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

// The home page shows only the current week's edition. Each Monday a new
// edition replaces it, while previous editions remain in the archive.
export const HOMEPAGE_NEWS_LIMIT = 20;
export const homepageNewsArticles = latestEditionArticles.slice(0, HOMEPAGE_NEWS_LIMIT);
