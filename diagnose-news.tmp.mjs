const notice = (title, message) => console.log(`::notice title=${title}::${String(message).replace(/\n/g, ' ').slice(0, 900)}`);
const targets = [
  ["google-news", "https://news.google.com/rss/search?q=Nigeria+when%3A2d&hl=en-NG&gl=NG&ceid=NG%3Aen"],
  ["google-news-root", "https://news.google.com/rss?hl=en-NG&gl=NG&ceid=NG%3Aen"],
  ["bing-news", "https://www.bing.com/news/search?q=Nigeria&format=rss"],
  ["google-news-alt", "https://news.google.com/rss/search?q=Nigeria&hl=en-US&gl=US&ceid=US%3Aen"],
  ["openai-api", "https://api.openai.com/v1/models"],
  ["vanguard-home", "https://www.vanguardngr.com/"],
];
for (const [name, url] of targets) {
  const start = Date.now();
  try {
    const response = await fetch(url, { redirect: "follow", headers: { "user-agent": "Mozilla/5.0 (compatible; OSDA-NewsResearch/1.0)" }, signal: AbortSignal.timeout(20000) });
    const text = await response.text();
    notice(name, `status=${response.status} ms=${Date.now()-start} len=${text.length} final=${response.url} items=${(text.match(/<item/gi)||[]).length} body=${text.slice(0,200)}`);
  } catch (error) {
    notice(name, `ERROR ms=${Date.now()-start} ${error.message} cause=${error.cause?.message || ''}`);
  }
}
