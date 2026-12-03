const feeds = [
  ["google-ng", "https://news.google.com/rss/search?q=Nigeria+when%3A2d&hl=en-NG&gl=NG&ceid=NG%3Aen"],
  ["google-enugu", "https://news.google.com/rss/search?q=Enugu+when%3A2d&hl=en-NG&gl=NG&ceid=NG%3Aen"],
  ["bing-ng", "https://www.bing.com/news/search?q=Nigeria&format=rss"],
  ["bing-enugu", "https://www.bing.com/news/search?q=Enugu&format=rss"],
  ["guardian-ng", "https://guardian.ng/feed/"],
  ["channels", "https://www.channelstv.com/feed/"],
  ["premium-times", "https://www.premiumtimesng.com/feed/"],
  ["cable", "https://www.thecable.ng/feed/"],
  ["businessday", "https://businessday.ng/feed/"],
  ["africanews", "https://www.africanews.com/feed/"],
  ["aljazeera", "https://www.aljazeera.com/xml/rss/all.xml"],
  ["bbc-africa", "https://feeds.bbci.co.uk/news/world/africa/rss.xml"],
  ["guardian-world", "https://www.theguardian.com/world/rss"],
];
const clean = (s="") => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,"$1").replace(/<[^>]+>/g," ").replace(/&amp;/g,"&").replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/\s+/g," ").trim();
const tag = (x,t) => { const m=x.match(new RegExp(`<${t}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${t}>`,"i")); return m?clean(m[1]):""; };
const meta = (html, prop) => { for (const t of html.match(/<meta\b[^>]*>/gi)||[]) { const a=Object.fromEntries([...t.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g)].map(m=>[m[1].toLowerCase(),m[2]??m[3]??m[4]])); if((a.property??a.name)?.toLowerCase()===prop) return a.content??""; } return ""; };
for (const [name,url] of feeds) {
  try {
    const r=await fetch(url,{redirect:"follow",headers:{"user-agent":"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36"},signal:AbortSignal.timeout(20000)});
    const xml=await r.text();
    const items=[...xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)].slice(0,2).map(m=>m[1]);
    console.log(`::notice title=FEED ${name}::status=${r.status} final=${r.url} len=${xml.length} items=${(xml.match(/<item/gi)||[]).length}`);
    for (const item of items) {
      const info={title:tag(item,"title"),link:tag(item,"link"),desc:tag(item,"description").slice(0,220),source:tag(item,"source"),sourceTag:(item.match(/<source\b[^>]*>/i)||[])[0],enclosure:(item.match(/<enclosure\b[^>]*>/i)||[])[0],media:(item.match(/<media:content\b[^>]*>/i)||[])[0]};
      console.log(`::notice title=ITEM ${name}::${JSON.stringify(info)}`);
    }
    const firstLink=tag(items[0]||"","link");
    if(firstLink && !/news\.google\.com/.test(firstLink)) {
      try {
        const p=await fetch(firstLink,{redirect:"follow",headers:{"user-agent":"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36"},signal:AbortSignal.timeout(20000)});
        const html=await p.text();
        const body=(html.match(/"articleBody"\s*:\s*"((?:\\.|[^"\\])*)"/i)||[])[1]||"";
        console.log(`::notice title=PAGE ${name}::status=${p.status} final=${p.url} len=${html.length} og=${meta(html,"og:image")} body=${body.length}`);
      } catch(e){console.log(`::notice title=PAGE ${name}::ERROR ${e.message}`)}
    }
  } catch(e){console.log(`::notice title=FEED ${name}::ERROR ${e.message}`)}
}
