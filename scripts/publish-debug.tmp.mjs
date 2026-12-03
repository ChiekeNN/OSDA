const UA="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
const clean=(s="")=>s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,"$1").replace(/<[^>]+>/g," ").replace(/&amp;/g,"&").replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/\s+/g," ").trim();
const tag=(x,t)=>{const m=x.match(new RegExp(`<${t}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${t}>`,"i"));return m?clean(m[1]):""};
const meta=(html,prop)=>{for(const t of html.match(/<meta\b[^>]*>/gi)||[]){const a=Object.fromEntries([...t.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g)].map(m=>[m[1].toLowerCase(),m[2]??m[3]??m[4]]));if((a.property??a.name)?.toLowerCase()===prop)return a.content??"";}return ""};
const results=[];
async function test(name,url){
  try{
    const r=await fetch(url,{redirect:"follow",headers:{"user-agent":UA},signal:AbortSignal.timeout(20000)});
    const html=await r.text();
    const body=(html.match(/"articleBody"\s*:\s*"((?:\\.|[^"\\])*)"/i)||[])[1]||"";
    results.push({name,status:r.status,final:r.url,len:html.length,og:meta(html,"og:image"),title:meta(html,"og:title"),body:body.length});
  }catch(e){results.push({name,error:e.message,cause:e.cause?.message})}
}
const queries={Nigeria:"Nigeria latest news when:2d",Enugu:"Enugu when:2d",Africa:"Africa latest news when:2d",World:"world news when:2d"};
const candidates=[];
for(const [cat,q] of Object.entries(queries)){
  try{
    const r=await fetch(`https://www.bing.com/news/search?q=${encodeURIComponent(q)}&format=rss`,{headers:{"user-agent":UA},signal:AbortSignal.timeout(20000)});
    const xml=await r.text();
    const items=[...xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)].slice(0,4).map(m=>m[1]);
    for(const item of items){
      const title=tag(item,"title"); const link=tag(item,"link");
      let direct=""; try{direct=new URL(link).searchParams.get("url")||"";}catch{}
      candidates.push({cat,title,direct,desc:tag(item,"description").slice(0,150)});
    }
  }catch(e){results.push({name:`bing ${cat}`,error:e.message})}
}
results.push({name:"BING_CANDIDATES",count:candidates.length,withDirect:candidates.filter(c=>c.direct).length,sample:candidates.slice(0,8)});
const seen=new Set();
for(const c of candidates.filter(c=>c.direct).slice(0,14)){
  const host=new URL(c.direct).hostname;
  if(seen.has(host)) continue; seen.add(host);
  await test(`direct ${host}`,c.direct);
}
// Google News source homepage lookup via its source URL, plus targeted Bing web search RSS
const g=await fetch("https://news.google.com/rss/search?q=Enugu+when%3A2d&hl=en-NG&gl=NG&ceid=NG%3Aen",{headers:{"user-agent":UA},signal:AbortSignal.timeout(20000)}).then(r=>r.text());
const sourceTag=(g.match(/<source\b[^>]*>/)||[])[0]||"";
const sourceUrl=(sourceTag.match(/url="([^"]+)/)||[])[1]||"";
const title=(g.match(/<item\b[^>]*>([\s\S]*?)<\/item>/i)||[])[1]||"";
const gTitle=tag(title,"title");
results.push({name:"GOOGLE_SOURCE",sourceUrl,title:gTitle});
if(sourceUrl){
  const wp=`${sourceUrl.replace(/\/$/,"")}/wp-json/wp/v2/search?search=${encodeURIComponent(gTitle)}&per_page=3`;
  await test("wp search",wp);
}
await test("bing web rss",`https://www.bing.com/search?q=${encodeURIComponent(gTitle)}&format=rss`);
console.log(`::notice title=DIAGNOSTIC SUMMARY::${JSON.stringify(results).slice(0,9000)}`);
