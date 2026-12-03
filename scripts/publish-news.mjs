import { readFile, writeFile } from "node:fs/promises";

const NEWS_FILE = new URL("../src/data/news.json", import.meta.url);
const BYLINE = "OSDA News Correspondence";
const CATEGORIES = ["Enugu & Region", "Nigeria", "Africa", "World"];
const BROWSER_HEADERS = {
  "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
  accept: "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
  "accept-language": "en-GB,en;q=0.9",
};
const WEEKLY_STORY_LIMIT = 20;
const STORIES_PER_CATEGORY = 5;
const MIN_STORIES_PER_CATEGORY = 2;
const MIN_ARTICLE_CHARACTERS = 900;
const MAX_CANDIDATES_PER_CATEGORY = 12;
const SOURCE_NAMES = {
  "www.premiumtimesng.com": "Premium Times",
  "dailypost.ng": "Daily Post",
  "www.vanguardngr.com": "Vanguard",
  "guardian.ng": "The Guardian Nigeria",
  "www.channelstv.com": "Channels Television",
  "www.thecable.ng": "TheCable",
  "businessday.ng": "BusinessDay",
  "leadership.ng": "Leadership",
  "dailytrust.com": "Daily Trust",
  "punchng.com": "Punch",
  "www.thesun.ng": "The Sun",
  "nairametrics.com": "Nairametrics",
  "newtelegraphng.com": "New Telegraph",
  "www.africanews.com": "Africanews",
  "www.bbc.com": "BBC",
  "www.bbc.co.uk": "BBC",
  "www.aljazeera.com": "Al Jazeera",
  "apnews.com": "Associated Press",
  "www.reuters.com": "Reuters",
  "www.france24.com": "France 24",
};
const CATEGORY_SOURCES = {
  "Enugu & Region": [
    { type: "bing", query: "Enugu Nigeria", market: "en-NG" },
    { type: "bing", query: "Enugu State government", market: "en-NG" },
    { type: "feed", url: "https://www.premiumtimesng.com/feed", localOnly: true },
    { type: "feed", url: "https://www.vanguardngr.com/feed/", localOnly: true },
  ],
  Nigeria: [
    { type: "bing", query: "Nigeria news", market: "en-NG" },
    { type: "bing", query: "Nigeria politics economy", market: "en-NG" },
    { type: "feed", url: "https://www.channelstv.com/feed/" },
    { type: "feed", url: "https://www.premiumtimesng.com/feed" },
    { type: "feed", url: "https://www.vanguardngr.com/feed/" },
  ],
  Africa: [
    { type: "bing", query: "Kenya news", market: "en-GB" },
    { type: "bing", query: "South Africa news", market: "en-GB" },
    { type: "bing", query: "Ghana OR Senegal OR Egypt OR Ethiopia news", market: "en-GB" },
    { type: "bing", query: "Ethiopia OR Uganda OR Tanzania news", market: "en-GB" },
    { type: "bing", query: "African Union OR ECOWAS development", market: "en-GB" },
    { type: "bing", query: "site:africanews.com OR site:theafricareport.com OR site:allafrica.com", market: "en-GB" },
  ],
  World: [
    { type: "bing", query: "world latest news", market: "en-GB" },
    { type: "bing", query: "international news politics economy", market: "en-US" },
    { type: "feed", url: "https://feeds.bbci.co.uk/news/world/rss.xml" },
    { type: "feed", url: "https://www.aljazeera.com/xml/rss/all.xml" },
    { type: "feed", url: "https://www.france24.com/en/rss" },
  ],
};
const LOCAL_PATTERN = /\b(enugu|ezeagu|oghe|nsukka|nkanu|ninth mile|coal city)\b/i;
const NON_NEWS_PATTERN = /\b(live blog|live updates?|news bulletin|newspaper headlines?|news roundup|top \d+ news|where to read|what we know|explainer|opinion|editorial|review|quiz|podcast|watch:|video:|photos?:)\b/i;
const BAD_IMAGE_PATTERN = /(?:^|[/_-])(logo|favicon|sprite|placeholder|default|avatar|icon|blank|pixel)(?:[/_.-]|$)|\.svg(?:$|\?)/i;
const REJECTIONS = {};
let REPORTING_WINDOW = { start: "", end: "" };
function reject(category, reason) {
  REJECTIONS[category] ??= {};
  REJECTIONS[category][reason] = (REJECTIONS[category][reason] || 0) + 1;
  return null;
}

function decodeEntities(value = "") {
  return value
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&#x([\da-f]+);/gi, (_, code) => String.fromCodePoint(parseInt(code, 16)))
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&apos;|&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ");
}

function cleanMarkup(value = "") {
  return decodeEntities(value)
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function readTag(xml, tag) {
  const match = xml.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, "i"));
  return match ? cleanMarkup(match[1]) : "";
}

function readMeta(html, property) {
  const tags = html.match(/<meta\b[^>]*>/gi) ?? [];
  for (const tag of tags) {
    const attributes = Object.fromEntries(
      [...tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g)]
        .map((match) => [match[1].toLowerCase(), decodeEntities(match[2] ?? match[3] ?? match[4] ?? "")]),
    );
    if ((attributes.property ?? attributes.name)?.toLowerCase() === property) {
      return attributes.content ?? "";
    }
  }
  return "";
}

function readEnclosureImage(xml = "") {
  const enclosures = [...xml.matchAll(/<enclosure\b[^>]*>/gi)].map((match) => match[0]);
  for (const enclosure of enclosures) {
    if (/type="image\//i.test(enclosure)) {
      const url = enclosure.match(/url="([^"]+)"/i)?.[1] || enclosure.match(/url='([^']+)'/i)?.[1];
      if (url) return decodeEntities(url);
    }
  }
  const media = xml.match(/<media:content\b[^>]*url="([^"]+)"[^>]*>/i);
  return media ? decodeEntities(media[1]) : "";
}

function lagosDate(value = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Lagos",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(value);
  const values = Object.fromEntries(parts.map(({ type, value: part }) => [type, part]));
  return `${values.year}-${values.month}-${values.day}`;
}

function localDate() {
  return process.env.NEWS_EDITION_DATE?.trim() || lagosDate();
}

function previousWeekWindow(editionDate) {
  const edition = new Date(`${editionDate}T12:00:00Z`);
  const start = new Date(edition);
  start.setUTCDate(start.getUTCDate() - 7);
  const end = new Date(edition);
  end.setUTCDate(end.getUTCDate() - 1);
  return { start: start.toISOString().slice(0, 10), end: end.toISOString().slice(0, 10) };
}

function publishedDateInLagos(value) {
  if (!value) return "";
  const timestamp = Date.parse(value);
  if (Number.isNaN(timestamp)) return "";
  return lagosDate(new Date(timestamp));
}

function isWithinWindow(value, window) {
  const date = publishedDateInLagos(value);
  return Boolean(date) && date >= window.start && date <= window.end;
}

function readPublishedDate(html = "") {
  const metaDate = readMeta(html, "article:published_time")
    || readMeta(html, "datepublished")
    || readMeta(html, "publish-date")
    || readMeta(html, "date")
    || readMeta(html, "pubdate");
  if (metaDate) return metaDate;
  const jsonLd = html.match(/"datePublished"\s*:\s*"([^"]+)"/i)
    || html.match(/"dateCreated"\s*:\s*"([^"]+)"/i);
  if (jsonLd) return jsonLd[1];
  const time = html.match(/<time\b[^>]*datetime="([^"]+)"/i);
  return time ? time[1] : "";
}

function slugify(value) {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 72);
}

function extractArticleText(html = "") {
  const articleBody = html.match(/"articleBody"\s*:\s*"((?:\\.|[^"\\])*)"/i);
  if (articleBody) {
    try {
      return JSON.parse(`"${articleBody[1]}"`).replace(/\s+/g, " ").trim().slice(0, 6000);
    } catch {
      // Fall back to visible page text when structured data is not valid JSON.
    }
  }
  const blocks = [...html.matchAll(/<(?:p|div|section|article)\b[^>]*(?:class|data-component)="[^"]*(?:paragraph|text-block|article-body|story-body|entry-content|article__body|article-content)[^"]*"[^>]*>([\s\S]*?)<\/(?:p|div|section|article)>/gi)]
    .map((match) => cleanMarkup(match[1]))
    .filter((line) => line.length > 55);
  const text = blocks.length ? blocks.join(" ") : html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
    .replace(/<nav\b[^>]*>[\s\S]*?<\/nav>/gi, " ")
    .replace(/<footer\b[^>]*>[\s\S]*?<\/footer>/gi, " ")
    .replace(/<\/(?:p|h[1-6]|li|article|section|br)\s*>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .split("\n")
    .map((line) => cleanMarkup(line))
    .filter((line) => line.length > 55)
    .join(" ");
  return text.replace(/\s+/g, " ").trim().slice(0, 6000);
}

function friendlySource(url) {
  try {
    const hostname = new URL(url).hostname.toLowerCase();
    return SOURCE_NAMES[hostname] || hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

function isLikelyNewsStory(candidate) {
  const text = `${candidate.title} ${candidate.description || ""}`;
  if (NON_NEWS_PATTERN.test(text)) return false;
  try {
    const url = new URL(candidate.url);
    if (/\/(?:feed|rss|tag|tags|topic|topics|author|search|category|categories)(?:\/|$)/i.test(url.pathname)) return false;
    if (/^\/(?:news|world|africa|sport|sports|business)?\/?$/i.test(url.pathname)) return false;
  } catch {
    return false;
  }
  return true;
}

const TITLE_STOP_WORDS = new Set(["about","after","amid","and","are","as","at","be","been","before","but","by","for","from","has","have","how","in","into","is","it","its","news","of","on","or","over","says","than","that","the","their","this","to","was","were","what","when","where","which","who","why","will","with"]);

function titleTokens(value = "") {
  return new Set(
    value.toLowerCase()
      .normalize("NFKD")
      .replace(/[^a-z0-9]+/g, " ")
      .split(" ")
      .filter((word) => word.length > 2 && !TITLE_STOP_WORDS.has(word)),
  );
}

function titleMatches(candidateTitle, pageTitle) {
  const candidateTokens = titleTokens(candidateTitle);
  const pageTokens = titleTokens(pageTitle);
  if (!candidateTokens.size || !pageTokens.size) return false;
  let shared = 0;
  for (const token of candidateTokens) {
    if (pageTokens.has(token)) shared += 1;
  }
  return shared >= Math.max(1, Math.ceil(Math.min(candidateTokens.size, pageTokens.size) * 0.35));
}

function isUsableImageUrl(value) {
  if (!value?.startsWith("https://")) return false;
  try {
    const url = new URL(value);
    if (/(?:^|\.)googleusercontent\.com$|(?:^|\.)gstatic\.com$|(?:^|\.)google\.com$/i.test(url.hostname)) return false;
    return !BAD_IMAGE_PATTERN.test(url.pathname);
  } catch {
    return false;
  }
}

async function fetchWithRetry(url, options = {}, attempts = 2) {
  let lastError;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      const response = await fetch(url, {
        ...options,
        redirect: "follow",
        headers: { ...BROWSER_HEADERS, ...options.headers },
        signal: AbortSignal.timeout(options.timeout ?? 20000),
      });
      if (response.ok) return response;
      lastError = new Error(`Request returned ${response.status} for ${url}`);
      if (response.status === 403 || response.status === 404) break;
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError;
}

function readFeedItems(xml) {
  return [...xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)].map((match) => {
    const item = match[1];
    return {
      title: readTag(item, "title"),
      link: readTag(item, "link"),
      description: readTag(item, "description"),
      source: readTag(item, "source"),
      feedImage: readEnclosureImage(item),
      publishedAt: readTag(item, "pubDate") || readTag(item, "dc:date"),
    };
  });
}

async function collectSearchCandidates(source) {
  const feedUrl = new URL("https://www.bing.com/news/search");
  feedUrl.searchParams.set("q", source.query);
  feedUrl.searchParams.set("format", "rss");
  feedUrl.searchParams.set("mkt", source.market);
  let items = [];
  for (let attempt = 0; attempt < 2 && items.length === 0; attempt += 1) {
    const response = await fetchWithRetry(feedUrl.href);
    items = readFeedItems(await response.text());
    if (items.length === 0) {
      await new Promise((resolve) => setTimeout(resolve, 1500));
    }
  }
  return items.map((item) => {
    let directUrl = "";
    try {
      directUrl = new URL(item.link).searchParams.get("url") || "";
    } catch {
      directUrl = "";
    }
    return {
      ...item,
      url: directUrl,
      source: friendlySource(directUrl),
      description: item.description,
    };
  });
}

async function collectFeedCandidates(source, category) {
  const response = await fetchWithRetry(source.url);
  const items = readFeedItems(await response.text());
  return items
    .filter((item) => item.link && item.title)
    .filter((item) => !source.localOnly || LOCAL_PATTERN.test(`${item.title} ${item.description}`))
    .map((item) => ({
      ...item,
      url: item.link,
      source: item.source || friendlySource(source.url),
      category,
    }));
}

async function collectRawCandidates(category) {
  const collected = [];
  for (const source of CATEGORY_SOURCES[category]) {
    try {
      const items = source.type === "bing"
        ? await collectSearchCandidates(source)
        : await collectFeedCandidates(source, category);
      collected.push(...items);
    } catch (error) {
      console.warn(`Could not read ${source.type === "bing" ? source.query : source.url}: ${error.message}`);
    }
  }
  const seenTitles = new Set();
  const seenUrls = new Set();
  const filtered = collected.filter((candidate) => {
    if (!candidate.url?.startsWith("http") || !candidate.title) return false;
    if (candidate.publishedAt && !isWithinWindow(candidate.publishedAt, REPORTING_WINDOW)) return false;
    if (category === "Enugu & Region" && !LOCAL_PATTERN.test(`${candidate.title} ${candidate.description}`)) return false;
    if (!isLikelyNewsStory(candidate)) return false;
    const titleKey = candidate.title.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
    let urlKey = candidate.url;
    try {
      const url = new URL(candidate.url);
      urlKey = `${url.hostname}${url.pathname}`.replace(/\/$/, "");
    } catch {
      return false;
    }
    if (seenTitles.has(titleKey) || seenUrls.has(urlKey)) return false;
    seenTitles.add(titleKey);
    seenUrls.add(urlKey);
    return true;
  }).slice(0, 16);
  return filtered;
}

async function validatePhoto(imageUrl) {
  try {
    const response = await fetchWithRetry(imageUrl, { timeout: 30000 }, 1);
    const contentType = (response.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
    if (!["image/jpeg", "image/png", "image/webp"].includes(contentType)) return false;
    const bytes = Buffer.from(await response.arrayBuffer());
    return bytes.length >= 15000 && bytes.length <= 12_000_000;
  } catch {
    return false;
  }
}

async function enrichCandidate(candidate, category) {
  try {
    const candidateUrl = new URL(candidate.url);
    if (/(?:^|\.)msn\.com$/i.test(candidateUrl.hostname)) return reject(category, "blocked-host-msn");
    if (candidateUrl.protocol === "http:") candidateUrl.protocol = "https:";
    const response = await fetchWithRetry(candidateUrl.href, { timeout: 20000 });
    const html = await response.text();
    const sourceUrl = response.url || candidate.url;
    const pageTitle = readMeta(html, "og:title") || (html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "");
    if (!titleMatches(candidate.title, pageTitle)) return reject(category, "title-mismatch");
    const pagePublishedAt = readPublishedDate(html) || candidate.publishedAt;
    if (!pagePublishedAt || !isWithinWindow(pagePublishedAt, REPORTING_WINDOW)) return reject(category, "outside-reporting-week");
    if (/\/(?:feed|rss)(?:\/|$)/i.test(new URL(sourceUrl).pathname)) return reject(category, "feed-url");
    const articleText = extractArticleText(html);
    if (articleText.length < MIN_ARTICLE_CHARACTERS) return reject(category, `short-text-${articleText.length}`);
    const rawImage = readMeta(html, "og:image") || readMeta(html, "twitter:image") || candidate.feedImage;
    if (!rawImage) return reject(category, "no-og-image");
    let imageUrl;
    try {
      imageUrl = new URL(rawImage, sourceUrl).href;
    } catch {
      return reject(category, "bad-image-url");
    }
    if (!isUsableImageUrl(imageUrl)) return reject(category, "unusable-image-url");
    if (!(await validatePhoto(imageUrl))) return reject(category, "photo-download-failed");
    return {
      category,
      title: candidate.title,
      description: candidate.description || readMeta(html, "og:description"),
      source: candidate.source || friendlySource(sourceUrl),
      publishedAt: pagePublishedAt,
      sourceUrl,
      articleText: articleText.slice(0, 3500),
      imageUrl,
      imageAlt: readMeta(html, "og:image:alt") || readMeta(html, "twitter:image:alt"),
    };
  } catch (error) {
    return reject(category, `page-${(error?.cause?.code || error?.message || "error").toString().slice(0, 60)}`);
  }
}

async function mapWithConcurrency(items, limit, mapper) {
  const results = new Array(items.length);
  let index = 0;
  async function worker() {
    while (index < items.length) {
      const current = index;
      index += 1;
      results[current] = await mapper(items[current]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

async function getCandidates(category) {
  const raw = await collectRawCandidates(category);
  const seenSources = new Set();
  const seenPhotos = new Set();
  const verified = [];
  for (let start = 0; start < raw.length && verified.length < MAX_CANDIDATES_PER_CATEGORY; start += 5) {
    const batch = raw.slice(start, start + 5);
    const enriched = await mapWithConcurrency(batch, 5, (candidate) => enrichCandidate(candidate, category));
    for (const candidate of enriched) {
      if (!candidate) continue;
      if (seenSources.has(candidate.sourceUrl) || seenPhotos.has(candidate.imageUrl)) continue;
      seenSources.add(candidate.sourceUrl);
      seenPhotos.add(candidate.imageUrl);
      verified.push(candidate);
    }
  }
  return verified.slice(0, MAX_CANDIDATES_PER_CATEGORY);
}

function countWords(value) {
  return value.trim().split(/\s+/).filter(Boolean).length;
}

function validateCategoryArticles(value, category, date, candidates) {
  const expected = Math.min(STORIES_PER_CATEGORY, candidates[category].length);
  if (!value || !Array.isArray(value.articles) || value.articles.length !== expected) {
    throw new Error(`The news model must return exactly ${expected} complete stories for ${category}.`);
  }
  const seenPhotoUrls = new Set();
  return value.articles.map((article) => {
    if (article.category !== category) {
      throw new Error(`A generated story in the ${category} batch has the wrong category.`);
    }
    if (typeof article.title !== "string" || article.title.length < 15 || article.title.length > 120) {
      throw new Error("A generated headline is missing or outside the allowed length.");
    }
    if (typeof article.excerpt !== "string" || article.excerpt.length < 45 || article.excerpt.length > 260) {
      throw new Error(`The excerpt for “${article.title}” is invalid.`);
    }
    if (!Array.isArray(article.body) || article.body.length < 3 || article.body.length > 6) {
      throw new Error(`The full article for “${article.title}” needs 3–6 paragraphs.`);
    }
    const articleWords = countWords(article.body.join(" "));
    if (articleWords < 170 || articleWords > 430) {
      throw new Error(`The full article for “${article.title}” is ${articleWords} words; expected 170–430.`);
    }
    if (typeof article.sourceUrl !== "string" || typeof article.imageUrl !== "string") {
      throw new Error(`A verified source photo is missing for “${article.title}”.`);
    }
    const selectedSource = candidates[category].find(
      (candidate) => candidate.sourceUrl === article.sourceUrl && candidate.imageUrl === article.imageUrl,
    );
    if (!selectedSource) {
      throw new Error(`The source photo for “${article.title}” does not match a collected report.`);
    }
    if (seenPhotoUrls.has(selectedSource.imageUrl)) {
      throw new Error(`Each story in the ${category} batch must have its own source photo.`);
    }
    seenPhotoUrls.add(selectedSource.imageUrl);
    if (typeof article.imageAlt !== "string" || article.imageAlt.length < 20 || article.imageAlt.length > 220) {
      throw new Error(`Accessible photo text is missing for “${article.title}”.`);
    }
    const slug = `${date}-${slugify(article.title)}`;
    return {
      slug,
      title: article.title.trim(),
      category,
      publishedAt: date,
      byline: BYLINE,
      excerpt: article.excerpt.trim(),
      imageAlt: (selectedSource.imageAlt || article.imageAlt).trim(),
      imageCaption: (selectedSource.imageAlt || article.imageAlt).trim(),
      imageCredit: selectedSource.source || new URL(selectedSource.sourceUrl).hostname,
      imageSource: selectedSource.sourceUrl,
      imageUrl: selectedSource.imageUrl,
      body: article.body.map((paragraph) => paragraph.trim()),
    };
  });
}

async function generateCategoryArticles(category, candidates, date) {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    throw new Error("OPENAI_API_KEY is not configured. Add it as a GitHub Actions repository secret before enabling scheduled publishing.");
  }

  const model = process.env.OPENAI_MODEL || "gpt-4o-mini";
  const expected = Math.min(STORIES_PER_CATEGORY, candidates[category].length);
  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      authorization: `Bearer ${apiKey}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      model,
      temperature: 0.2,
      response_format: { type: "json_object" },
      max_tokens: 7000,
      messages: [
        {
          role: "system",
          content: [
            "You are preparing original OSDA News Correspondence articles for a Nigerian community association website.",
            "Write full, clear, neutral news articles using only facts supported by the supplied source material.",
            "Never invent details, quotations, dates, figures, motives, or responses. Attribute allegations and official claims clearly.",
            "Do not reproduce source wording. Do not include external links, source lists, or a different byline in the articles.",
            "If a candidate lacks enough reliable detail for a full article, choose another sufficiently supported candidate from the same category.",
            "Select current news reporting from the supplied reporting week, not evergreen explainers, opinion pieces, live blogs, or general topic pages.",
            `Return JSON only, with an articles array containing exactly ${expected} items, all in the ${category} category. Do not repeat the same event or source.`,
            "Each item must have: title (string), category (string), excerpt (one or two sentences), body (array of 3 to 5 substantial paragraphs), sourceUrl (exact sourceUrl from the selected candidate), imageUrl (exact imageUrl from that same candidate), and imageAlt (one concise accessible sentence based on the candidate image metadata).",
            "Each article body should be 190 to 300 words, not a short news brief. Make clear what is known, what is a claim, and what remains undecided.",
            "Use only the supplied candidate photo URLs. Select candidates with relevant editorial photographs; do not invent, alter, or generate an image. Never choose a graphic, logo, chart, or unrelated thumbnail. Do not include image source URLs in reader-facing article text.",
            "If a candidate photo's alt text is supplied, use that information for imageAlt. If it is absent, describe only what is supported by the candidate headline and source description; do not invent visible details. Be respectful with tragedies and children.",
          ].join(" "),
        },
        {
          role: "user",
          content: JSON.stringify({
            editionDate: date,
            reportingWeek: REPORTING_WINDOW,
            category,
            requiredStories: expected,
            candidates: candidates[category],
            outputInstructions: `Create ${expected} original full articles in the ${category} category for this weekly edition. Select candidates with relevant real photos, and return exact sourceUrl and imageUrl values. Keep source addresses out of the reader-facing story text.`,
          }),
        },
      ],
    }),
    signal: AbortSignal.timeout(120000),
  });
  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`News writing service returned ${response.status}: ${detail.slice(0, 600)}`);
  }
  const result = await response.json();
  const content = result.choices?.[0]?.message?.content;
  if (!content) throw new Error(`The news writing service returned no article content for ${category}.`);
  return validateCategoryArticles(JSON.parse(content), category, date, candidates);
}

async function downloadNewsPhoto(article) {
  const response = await fetchWithRetry(article.imageUrl, { timeout: 45000 }, 2);
  const contentType = (response.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
  const extensions = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
  const extension = extensions[contentType];
  if (!extension) {
    throw new Error(`Unsupported photo format “${contentType || "unknown"}” for “${article.title}”.`);
  }
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.length < 15000 || bytes.length > 12_000_000) {
    throw new Error(`Photo for “${article.title}” is unexpectedly small or large (${bytes.length} bytes).`);
  }

  const imageName = `${article.slug}.${extension}`;
  const imageFile = new URL(`../public/images/news/${imageName}`, import.meta.url);
  await writeFile(imageFile, bytes);
  const { imageUrl, ...publishedArticle } = article;
  return { ...publishedArticle, image: `/images/news/${imageName}` };
}

const date = localDate();
REPORTING_WINDOW = previousWeekWindow(date);
const existing = JSON.parse(await readFile(NEWS_FILE, "utf8"));
const existingEdition = existing.filter((article) => article.publishedAt === date);
if (process.env.NEWS_DRY_RUN !== "1" && existingEdition.length >= MIN_STORIES_PER_CATEGORY * CATEGORIES.length) {
  console.log(`An edition for ${date} already exists; no duplicate will be generated.`);
  process.exit(0);
}

console.log(`Collecting reporting from ${REPORTING_WINDOW.start} through ${REPORTING_WINDOW.end} for the ${date} weekly edition.`);
const candidates = {};
for (const category of CATEGORIES) {
  candidates[category] = await getCandidates(category);
}
for (const category of CATEGORIES) {
  console.log(`${category}: ${candidates[category].length} verified candidates with full text and photos.`);
  if (candidates[category].length < MIN_STORIES_PER_CATEGORY) {
    console.error(`Rejected candidates for ${category}: ${JSON.stringify(REJECTIONS[category] || {})}`);
    throw new Error(`Not enough reporting from the previous week for ${category}; refusing to publish an incomplete edition.`);
  }
}

if (process.env.NEWS_DRY_RUN === "1") {
  for (const category of CATEGORIES) {
    for (const candidate of candidates[category]) {
      console.log(`::notice title=VERIFIED ${category}::${candidate.source} | ${candidate.title} | published=${candidate.publishedAt} | text=${candidate.articleText.length} | ${candidate.sourceUrl} | ${candidate.imageUrl}`);
    }
  }
  console.log(`Dry run complete for ${date} (reporting ${REPORTING_WINDOW.start} to ${REPORTING_WINDOW.end}); no files changed.`);
  process.exit(0);
}

const articleDrafts = [];
for (const category of CATEGORIES) {
  const drafts = await generateCategoryArticles(category, candidates, date);
  articleDrafts.push(...drafts);
}
console.log("Downloading story-related photos from the selected reporting sources.");
const newArticles = await Promise.all(articleDrafts.map(downloadNewsPhoto));
const next = [...newArticles, ...existing];
const seen = new Set();
const deduplicated = next.filter((article) => {
  if (seen.has(article.slug)) return false;
  seen.add(article.slug);
  return true;
});
await writeFile(NEWS_FILE, `${JSON.stringify(deduplicated, null, 2)}\n`, "utf8");
console.log(`Added ${newArticles.length} full stories for the ${date} weekly edition: ${CATEGORIES.join(", ")}.`);
