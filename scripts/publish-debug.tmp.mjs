const say=(title,data)=>console.log(`::notice title=${title}::${JSON.stringify(data).slice(0,1600)}`);
const UA="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
const clean=(s="")=>s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,"$1").replace(/<[^>]+>/g," ").replace(/&amp;/g,"&").replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/\s+/g," ").trim();
const tag=(x,t)=>{const m=x.match(new RegExp(`<${t}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${t}>`,"i"));return m?clean(m[1]):""};
const meta=(html,prop)=>{for(const t of html.match(/<meta\b[^>]*>/gi)||[]){const a=Object.fromEntries([...t.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g)].map(m=>[m[1].toLowerCase(),m[2]??m[3]??m[4]]));if((a.property??a.name)?.toLowerCase()===prop)return a.content??"";}return ""};
function oldExtract(html=""){return html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi," ").replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi," ").replace(/<nav\b[^>]*>[\s\S]*?<\/nav>/gi," ").replace(/<footer\b[^>]*>[\s\S]*?<\/footer>/gi," ").replace(/<\/(?:p|h[1-6]|li|article|section|br)\s*>/gi,"\n").replace(/<[^>]+>/g," ").split("\n").map(x=>clean(x)).filter(x=>x.length>55).join(" ").trim()}
function newExtract(html=""){
  const blocks=[...html.matchAll(/<(?:p|div|section|article)\b[^>]*(?:class|data-component)="[^"]*(?:paragraph|text-block|article-body|story-body|entry-content|article__body|article-content)[^"]*"[^>]*>([\s\S]*?)<\/(?:p|div|section|article)>/gi)].map(m=>clean(m[1])).filter(x=>x.length>55);
  if(blocks.length) return {len:blocks.join(" ").length,blocks:blocks.length,sample:blocks[0].slice(0,100)};
  const t=oldExtract(html); return {len:t.length,blocks:0,sample:t.slice(0,100)};
}
async function bing(q,market="en-GB"){
  const r=await fetch(`https://www.bing.com/news/search?q=${encodeURIComponent(q)}&format=rss&mkt=${market}`,{headers:{"user-agent":UA},signal:AbortSignal.timeout(20000)});
  const xml=await r.text();
  return [...xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)].slice(0,8).map(m=>{const item=m[1];let direct="";try{direct=new URL(tag(item,"link")).searchParams.get("url")||"";}catch{}return{title:tag(item,"title"),direct}}).filter(x=>x.direct);
}
async function inspect(name,url){
  try{
    const r=await fetch(url,{redirect:"follow",headers:{"user-agent":UA},signal:AbortSignal.timeout(20000)});
    const html=await r.text();
    say(`PAGE ${name}`,{status:r.status,final:r.url,len:html.length,ogTitle:meta(html,"og:title"),ogImage:meta(html,"og:image"),old:oldExtract(html).length,neu:newExtract(html)});
  }catch(e){say(`PAGE ${name}`,{error:e.message})}
}
const queries=["Kenya news","South Africa news","Ghana news","Senegal news","African Union news"];
for(const q of queries){
  const items=await bing(q);
  say(`QUERY ${q}`,items.slice(0,5).map(x=>x.title+" -> "+x.direct));
  for(const x of items.slice(0,2)) await inspect(`${q} ${new URL(x.direct).hostname}`,x.direct);
}
await inspect("africanews direct","https://www.africanews.com/2026/12/03/several-us-deportees-injured-in-fire-at-central-african-republic-facility/");
await inspect("bbc direct","https://www.bbc.co.uk/news/articles/cqdr1nnjmde7o");
