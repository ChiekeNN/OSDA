const say=(title,data)=>console.log(`::notice title=${title}::${String(data).slice(0,3500)}`);
const UA="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
for (const url of ["https://www.africanews.com/feed/","https://feeds.bbci.co.uk/news/world/africa/rss.xml"]) {
  const xml=await fetch(url,{headers:{"user-agent":UA},signal:AbortSignal.timeout(20000)}).then(r=>r.text());
  const items=[...xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)].slice(0,3).map(m=>m[1]);
  say(`RAW ${url}`, items.join("\n---ITEM---\n").slice(0,6000));
}
