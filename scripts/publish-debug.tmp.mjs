import { readFile, writeFile } from "node:fs/promises";

const NEWS_FILE = new URL("../src/data/news.json", import.meta.url);
const BYLINE = "OSDA News Correspondence";
const CATEGORIES = ["Enugu & Region", "Nigeria", "Africa", "World"];
const FEED_QUERIES = {
  "Enugu & Region": 'Enugu OR Ezeagu OR Oghe Nigeria when:2d',
  Nigeria: 'Nigeria latest news politics economy sport when:2d',
  Africa: 'Africa latest news development sport when:2d',
  World: 'world top news when:2d',
};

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

function localDate() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Lagos",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${values.year}-${values.month}-${values.day}`;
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
      return JSON.parse(`"${articleBody[1]}"`).replace(/\s+/g, " ").trim().slice(0, 5000);
    } catch {
      // Fall back to visible page text when structured data is not valid JSON.
    }
  }
  return html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
    .replace(/<nav\b[^>]*>[\s\S]*?<\/nav>/gi, " ")
    .replace(/<footer\b[^>]*>[\s\S]*?<\/footer>/gi, " ")
    .replace(/<\/(?:p|h[1-6]|li|article|section|br)\s*>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .split("\n")
    .map((line) => cleanMarkup(line))
    .filter((line) => line.length > 55)
    .join(" ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 5000);
}

async function getCandidates(category, query) {
  const feedUrl = new URL("https://news.google.com/rss/search");
  feedUrl.searchParams.set("q", query);
  feedUrl.searchParams.set("hl", "en-NG");
  feedUrl.searchParams.set("gl", "NG");
  feedUrl.searchParams.set("ceid", "NG:en");
  const response = await fetch(feedUrl, { signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw new Error(`News feed returned ${response.status} for ${category}`);
  const xml = await response.text();
  const items = [...xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)].slice(0, 6);
  const unique = new Map();
  for (const [, item] of items) {
    const title = readTag(item, "title");
    const url = readTag(item, "link");
    const description = readTag(item, "description");
    const source = readTag(item, "source");
    const publishedAt = readTag(item, "pubDate");
    const key = title.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
    if (title && url && !unique.has(key)) unique.set(key, { category, title, url, source, publishedAt, description });
  }

  return Promise.all([...unique.values()].slice(0, 5).map(async (candidate) => {
    try {
      const page = await fetch(candidate.url, {
        redirect: "follow",
        headers: { "user-agent": "OSDA-NewsResearch/1.0 (editorial verification)" },
        signal: AbortSignal.timeout(12000),
      });
      if (page.ok) {
        const html = await page.text();
        candidate.articleText = extractArticleText(html).slice(0, 3500);
        candidate.sourceUrl = page.url || candidate.url;
        const imageUrl = readMeta(html, "og:image") || readMeta(html, "twitter:image");
        if (imageUrl) {
          try {
            candidate.imageUrl = new URL(imageUrl, candidate.sourceUrl).href;
          } catch {
            candidate.imageUrl = "";
          }
        }
        candidate.imageAlt = readMeta(html, "og:image:alt") || readMeta(html, "twitter:image:alt");
      }
    } catch (error) {
      console.warn(`Could not retrieve full source text for: ${candidate.title}`);
    }
    return candidate;
  }));
}

function countWords(value) {
  return value.trim().split(/\s+/).filter(Boolean).length;
}

function validateGeneratedArticles(value, date, candidates) {
  if (!value || !Array.isArray(value.articles) || value.articles.length !== 4) {
    throw new Error("The news model must return exactly four complete stories.");
  }
  const seenCategories = new Set();
  const seenPhotoUrls = new Set();
  return value.articles.map((article) => {
    if (!CATEGORIES.includes(article.category) || seenCategories.has(article.category)) {
      throw new Error("The generated issue must contain one story in each agreed category.");
    }
    seenCategories.add(article.category);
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
    const selectedSource = candidates[article.category].find(
      (candidate) => candidate.sourceUrl === article.sourceUrl && candidate.imageUrl === article.imageUrl,
    );
    if (!selectedSource) {
      throw new Error(`The source photo for “${article.title}” does not match a collected report.`);
    }
    if (seenPhotoUrls.has(selectedSource.imageUrl)) {
      throw new Error("Each story in an issue must have its own source photo.");
    }
    seenPhotoUrls.add(selectedSource.imageUrl);
    if (typeof article.imageAlt !== "string" || article.imageAlt.length < 20 || article.imageAlt.length > 220) {
      throw new Error(`Accessible photo text is missing for “${article.title}”.`);
    }
    const slug = `${date}-${slugify(article.title)}`;
    return {
      slug,
      title: article.title.trim(),
      category: article.category,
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

async function generateArticles(candidates, date) {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    throw new Error("OPENAI_API_KEY is not configured. Add it as a GitHub Actions repository secret before enabling scheduled publishing.");
  }

  const model = process.env.OPENAI_MODEL || "gpt-4o-mini";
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
      max_tokens: 5000,
      messages: [
        {
          role: "system",
          content: [
            "You are preparing original OSDA News Correspondence articles for a Nigerian community association website.",
            "Write full, clear, neutral news articles using only facts supported by the supplied source material.",
            "Never invent details, quotations, dates, figures, motives, or responses. Attribute allegations and official claims clearly.",
            "Do not reproduce source wording. Do not include external links, source lists, or a different byline in the articles.",
            "If a candidate lacks enough reliable detail for a full article, choose another sufficiently supported candidate in the same category.",
            "Return JSON only, with an articles array containing exactly one item for each requested category.",
            "Each item must have: title (string), category (string), excerpt (one or two sentences), body (array of 3 to 5 substantial paragraphs), sourceUrl (exact sourceUrl from the selected candidate), imageUrl (exact imageUrl from that same candidate), and imageAlt (one concise accessible sentence based on the candidate image metadata).",
            "Each article body should be 190 to 300 words, not a short news brief. Make clear what is known, what is a claim, and what remains undecided.",
            "Use only the supplied candidate photo URLs. Select a candidate with a relevant editorial photograph; do not invent, alter, or generate an image. Never choose a graphic, logo, chart, or unrelated thumbnail. Do not include image source URLs in reader-facing article text.",
            "If a candidate photo's alt text is supplied, use that information for imageAlt. If it is absent, describe only what is supported by the candidate headline and source description; do not invent visible details. Be respectful with tragedies and children.",
          ].join(" "),
        },
        {
          role: "user",
          content: JSON.stringify({
            editionDate: date,
            requiredCategories: CATEGORIES,
            candidates,
            outputInstructions: "Create one original full article per category. Select a candidate with a relevant real photo, and return its exact sourceUrl and imageUrl values. Keep source addresses out of the reader-facing story text.",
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
  if (!content) throw new Error("The news writing service returned no article content.");
  return validateGeneratedArticles(JSON.parse(content), date, candidates);
}

async function downloadNewsPhoto(article) {
  const response = await fetch(article.imageUrl, {
    redirect: "follow",
    headers: { "user-agent": "OSDA-NewsResearch/1.0 (editorial photo download)" },
    signal: AbortSignal.timeout(45000),
  });
  if (!response.ok) {
    throw new Error(`Photo source returned ${response.status} for “${article.title}”.`);
  }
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

const date = "2099-01-01";
const existing = JSON.parse(await readFile(NEWS_FILE, "utf8"));
const todaysCategories = new Set(existing.filter((article) => article.publishedAt === date).map((article) => article.category));
if (CATEGORIES.every((category) => todaysCategories.has(category))) {
  console.log(`An issue for ${date} already exists; no duplicate will be generated.`);
  process.exit(0);
}

console.log(`Collecting candidate reporting for the ${date} OSDA news edition.`);
const grouped = await Promise.all(CATEGORIES.map(async (category) => [
  category,
  await getCandidates(category, FEED_QUERIES[category]),
]));
const candidates = Object.fromEntries(grouped);
for (const category of CATEGORIES) {
  candidates[category] = candidates[category].filter((candidate) => candidate.imageUrl?.startsWith("https://"));
  if (candidates[category].length < 2) {
    throw new Error(`Not enough recent reporting with usable photos for ${category}; refusing to publish without real images.`);
  }
}

const first = candidates[CATEGORIES[0]][0];
if (first) {
  const r = await fetch(first.sourceUrl || first.url, { redirect: "follow", headers: { "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36" }, signal: AbortSignal.timeout(20000) });
  const html = await r.text();
  console.log(`::notice title=Google page::status=${r.status} final=${r.url} len=${html.length} head=${JSON.stringify(html.slice(0, 500))}`);
  const hrefs = [...html.matchAll(/href=["']([^"']+)/gi)].map(m=>m[1]).filter(u=>u.startsWith("http") && !u.includes("google")).slice(0,20);
  console.log(`::notice title=Google hrefs::${JSON.stringify(hrefs)}`);
  const canon = [...html.matchAll(/<link[^>]+rel=["']canonical["'][^>]*>/gi)].map(m=>m[0]);
  console.log(`::notice title=Canonical::${JSON.stringify(canon)}`);
  const refresh = html.match(/<meta[^>]+http-equiv=["']?refresh[^>]*>/i);
  console.log(`::notice title=Refresh::${refresh ? refresh[0] : "none"}`);
}
for (const category of CATEGORIES) {
  for (const c of candidates[category]) {
    console.log(`::notice title=Candidate::${category} | text=${(c.articleText||"").length} | image=${c.imageUrl || "NONE"} | source=${c.sourceUrl || c.url}`);
    if (c.imageUrl) {
      try {
        const r = await fetch(c.imageUrl, { redirect: "follow", headers: { "user-agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(15000) });
        const b = Buffer.from(await r.arrayBuffer());
        console.log(`::notice title=Image::status=${r.status} type=${r.headers.get("content-type")} bytes=${b.length} url=${c.imageUrl}`);
      } catch (e) { console.log(`::notice title=ImageError::${e.message} url=${c.imageUrl}`); }
    }
  }
}
process.exit(0);
const articleDrafts = await generateArticles(candidates, date);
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
console.log(`Added ${newArticles.length} full stories for ${date}: ${CATEGORIES.join(", ")}.`);
