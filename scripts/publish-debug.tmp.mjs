const say=(title,data)=>console.log(`::notice title=${title}::${JSON.stringify(data).slice(0,1800)}`);
const BROWSER_HEADERS = {
  "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
  accept: "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
  "accept-language": "en-GB,en;q=0.9",
};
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
const urls=[
  "https://www.bing.com/news/search?q=Enugu+Nigeria&format=rss&mkt=en-NG",
  "https://www.premiumtimesng.com/feed",
  "https://www.vanguardngr.com/feed/",
  "https://www.channelstv.com/feed/",
  "https://www.africanews.com/feed/",
  "https://feeds.bbci.co.uk/news/world/africa/rss.xml",
  "https://www.aljazeera.com/xml/rss/all.xml",
  "https://www.france24.com/en/rss",
  "https://www.bing.com/news/search?q=Nigeria+news&format=rss&mkt=en-NG",
  "https://www.bing.com/news/search?q=Africa+news&format=rss&mkt=en-GB",
  "https://www.bing.com/news/search?q=world+latest+news&format=rss&mkt=en-GB",
  "https://www.bing.com/news/search?q=international+news&format=rss&mkt=en-US",
  "https://www.bing.com/news/search?q=Nigeria+politics+economy&format=rss&mkt=en-NG",
  "https://www.bing.com/news/search?q=Enugu+State+government&format=rss&mkt=en-NG",
  "https://www.bing.com/news/search?q=Africa+politics+economy+development&format=rss&mkt=en-GB",
  "https://www.vanguardngr.com/feed/",
  "https://www.premiumtimesng.com/feed",
  "https://www.africanews.com/feed/",
  "https://www.aljazeera.com/xml/rss/all.xml",
  "https://www.channelstv.com/feed/",
];
const results=[];
await Promise.all(urls.map(async (url)=>{
  try{const r=await fetchWithRetry(url);const t=await r.text();results.push({url,ok:r.status,len:t.length,items:(t.match(/<item/gi)||[]).length});}
  catch(e){results.push({url,error:e.message,cause:e.cause?.message,code:e.cause?.code,stack:e.stack?.split("\n").slice(0,3).join(" | ")});}
}));
say("CONCURRENT RESULTS",results);
