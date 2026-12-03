const UA="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
const clean=(s="")=>s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,"$1").replace(/<[^>]+>/g," ").replace(/&amp;/g,"&").replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/\s+/g," ").trim();
const tag=(x,t)=>{const m=x.match(new RegExp(`<${t}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${t}>`,"i"));return m?clean(m[1]):""};
const meta=(html,prop)=>{for(const t of html.match(/<meta\b[^>]*>/gi)||[]){const a=Object.fromEntries([...t.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g)].map(m=>[m[1].toLowerCase(),m[2]??m[3]??m[4]]));if((a.property??a.name)?.toLowerCase()===prop)return a.content??"";}return ""};
const summary={};
// 1) GDELT article lists with images
for (const [cat,q] of Object.entries({Nigeria:"Nigeria",Enugu:"Enugu",Africa:"Africa",World:"world"})) {
  try {
    const u=`https://api.gdeltproject.org/api/v2/doc/doc?query=${encodeURIComponent(q)}&mode=ArtList&format=json&maxrecords=5&timespan=2d&sort=HybridRel`;
    const r=await fetch(u,{headers:{"user-agent":UA},signal:AbortSignal.timeout(25000)});
    const t=await r.text(); let parsed; try{parsed=JSON.parse(t)}catch{}
    summary[`gdelt-${cat}`]={status:r.status,len:t.length,count:parsed?.articles?.length,sample:parsed?.articles?.slice(0,2)};
  } catch(e){summary[`gdelt-${cat}`]={error:e.message,cause:e.cause?.message}}
}
// 2) Google News page decode artifacts
try {
  const xml=await fetch("https://news.google.com/rss/search?q=Enugu+when%3A2d&hl=en-NG&gl=NG&ceid=NG%3Aen",{headers:{"user-agent":UA},signal:AbortSignal.timeout(20000)}).then(r=>r.text());
  const item=[...xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)][0][1];
  const link=tag(item,"link");
  const html=await fetch(link,{headers:{"user-agent":UA},signal:AbortSignal.timeout(20000)}).then(r=>r.text());
  const attrs={};
  for(const key of ["data-n-a-sg","data-n-a-ts","data-n-a-id","data-n-a-art"]) attrs[key]=(html.match(new RegExp(`${key}="([^"]+)`))||[])[1]?.slice(0,120);
  const rpc=(html.match(/Fbv4je/g)||[]).length;
  const wiz=Object.fromEntries([...html.matchAll(/"([A-Za-z0-9_]+)":"([^"]{0,80})"/g)].slice(0,30).map(m=>[m[1],m[2]]));
  summary.googleDecode={link,attrs,rpc,wiz,len:html.length};
  // Try old-style encoded URL embedded in page scripts
  const urls=[...html.matchAll(/https?:\\?\/\\?\/[^"'\\ ]+/g)].map(m=>m[0]).filter(u=>!u.includes("google")&&!u.includes("gstatic")).slice(0,15);
  summary.googleUrls=urls;
} catch(e){summary.googleDecode={error:e.message}}
// 3) Direct publisher feeds
const feeds=["https://guardian.ng/feed/","https://www.channelstv.com/feed/","https://www.premiumtimesng.com/feed/","https://www.thecable.ng/feed/","https://businessday.ng/feed/","https://www.vanguardngr.com/feed/","https://punchng.com/feed/","https://www.thesun.ng/feed/","https://leadership.ng/feed/","https://dailytrust.com/feed/","https://www.africanews.com/feed/","https://www.aljazeera.com/xml/rss/all.xml","https://feeds.bbci.co.uk/news/world/africa/rss.xml","https://www.theguardian.com/world/rss"];
for (const url of feeds) {
  try{
    const r=await fetch(url,{redirect:"follow",headers:{"user-agent":UA},signal:AbortSignal.timeout(15000)});
    const t=await r.text();
    summary[`feed ${new URL(url).hostname}`]={status:r.status,len:t.length,items:(t.match(/<item/gi)||[]).length,final:r.url};
  }catch(e){summary[`feed ${new URL(url).hostname}`]={error:e.message,cause:e.cause?.message}}
}
console.log(`::notice title=SUMMARY::${JSON.stringify(summary).slice(0,9000)}`);
