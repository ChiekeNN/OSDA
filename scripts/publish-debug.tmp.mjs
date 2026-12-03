const say=(title,data)=>console.log(`::notice title=${title}::${String(data).slice(0,1600)}`);
const UA="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
const clean=(s="")=>s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,"$1").replace(/<[^>]+>/g," ").replace(/&amp;/g,"&").replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/\s+/g," ").trim();
for (const url of ["https://www.africanews.com/feed/","https://feeds.bbci.co.uk/news/world/africa/rss.xml"]) {
  const xml=await fetch(url,{headers:{"user-agent":UA},signal:AbortSignal.timeout(20000)}).then(r=>r.text());
  const items=[...xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)].slice(0,3).map(m=>m[1]);
  say(`RAW ${url}`,items.join("\n---ITEM---\n").slice(0,4500));
  for (const item of items.slice(0,2)) {
    const link=(item.match(/<link>([\s\S]*?)<\/link>/i)||[])[1]?.trim().replace(/^http:/,"https:");
    if(!link) continue;
    try{
      const r=await fetch(link,{redirect:"follow",headers:{"user-agent":UA},signal:AbortSignal.timeout(20000)});
      const html=await r.text();
      const pCount=(html.match(/<p\b/gi)||[]).length;
      const articleBody=(html.match(/"articleBody"\s*:\s*"((?:\\.|[^"\\])*)"/i)||[])[1]||"";
      say(`PAGE ${link}`,`status=${r.status} final=${r.url} len=${html.length} p=${pCount} body=${articleBody.length} head=${html.slice(0,300)}`);
    }catch(e){say(`PAGE ${link}`,`ERR ${e.message}`)}
  }
}
