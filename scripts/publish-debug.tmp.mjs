const UA="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
const summary={};
const clean=(s="")=>s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,"$1").replace(/<[^>]+>/g," ").replace(/&amp;/g,"&").replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/\s+/g," ").trim();
const tag=(x,t)=>{const m=x.match(new RegExp(`<${t}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${t}>`,"i"));return m?clean(m[1]):""};
const meta=(html,prop)=>{for(const t of html.match(/<meta\b[^>]*>/gi)||[]){const a=Object.fromEntries([...t.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g)].map(m=>[m[1].toLowerCase(),m[2]??m[3]??m[4]]));if((a.property??a.name)?.toLowerCase()===prop)return a.content??"";}return ""};
function extractText(html=""){
  const m=html.match(/"articleBody"\s*:\s*"((?:\\.|[^"\\])*)"/i);
  if(m){try{return JSON.parse(`"${m[1]}"`).replace(/\s+/g," ").trim()}catch{}}
  return html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi," ").replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi," ").replace(/<nav\b[^>]*>[\s\S]*?<\/nav>/gi," ").replace(/<footer\b[^>]*>[\s\S]*?<\/footer>/gi," ").replace(/<\/(?:p|h[1-6]|li|article|section|br)\s*>/gi,"\n").replace(/<[^>]+>/g," ").split("\n").map(x=>clean(x)).filter(x=>x.length>55).join(" ").replace(/\s+/g," ").trim();
}
// A. Bing News variations
for (const [name,q,extra] of [
  ["bing enugu","Enugu Nigeria","&mkt=en-NG"],
  ["bing nigeria","Nigeria","&mkt=en-NG"],
  ["bing africa","Africa","&mkt=en-US"],
  ["bing world","world news","&mkt=en-US"],
  ["bing nigeria recent","Nigeria news","&qft=interval%3d%227%22"],
]) {
  try{
    const r=await fetch(`https://www.bing.com/news/search?q=${encodeURIComponent(q)}&format=rss${extra}`,{headers:{"user-agent":UA},signal:AbortSignal.timeout(20000)});
    const xml=await r.text();
    const items=[...xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)].slice(0,8).map(m=>m[1]);
    summary[name]={status:r.status,items:items.length,titles:items.map(i=>tag(i,"title")),directs:items.slice(0,3).map(i=>{try{return new URL(tag(i,"link")).searchParams.get("url")}catch{return ""}})};
  }catch(e){summary[name]={error:e.message,cause:e.cause?.message}}
}
// B. Direct feed article extraction
const feedItems=[];
for (const url of ["https://www.channelstv.com/feed/","https://www.premiumtimesng.com/feed","https://www.vanguardngr.com/feed/","https://leadership.ng/feed/","https://dailytrust.com/feed/","https://www.africanews.com/feed/","https://www.aljazeera.com/xml/rss/all.xml","https://feeds.bbci.co.uk/news/world/africa/rss.xml"]) {
  try{
    const xml=await fetch(url,{headers:{"user-agent":UA},signal:AbortSignal.timeout(20000)}).then(r=>r.text());
    const item=[...xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)][0]?.[1]||"";
    feedItems.push({feed:url,title:tag(item,"title"),link:tag(item,"link"),enclosure:(item.match(/<enclosure\b[^>]*>/i)||[])[0]||"",media:(item.match(/<media:content\b[^>]*>/i)||[])[0]||""});
  }catch(e){feedItems.push({feed:url,error:e.message})}
}
summary.feedItems=feedItems;
for (const item of feedItems.filter(x=>x.link).slice(0,8)) {
  try{
    const r=await fetch(item.link,{redirect:"follow",headers:{"user-agent":UA},signal:AbortSignal.timeout(20000)});
    const html=await r.text();
    summary[`page ${new URL(item.link).hostname}`]={status:r.status,final:r.url,len:html.length,og:meta(html,"og:image"),title:meta(html,"og:title"),text:extractText(html).length,sample:extractText(html).slice(0,120)};
  }catch(e){summary[`page ${new URL(item.link).hostname}`]={error:e.message,cause:e.cause?.message}}
}
// C. Google News decode
try{
  const xml=await fetch("https://news.google.com/rss/search?q=Enugu+when%3A2d&hl=en-NG&gl=NG&ceid=NG%3Aen",{headers:{"user-agent":UA},signal:AbortSignal.timeout(20000)}).then(r=>r.text());
  const item=[...xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)][1][1];
  const link=tag(item,"link");
  const html=await fetch(link,{headers:{"user-agent":UA},signal:AbortSignal.timeout(20000)}).then(r=>r.text());
  const signature=(html.match(/data-n-a-sg="([^"]+)/)||[])[1];
  const timestamp=(html.match(/data-n-a-ts="([^"]+)/)||[])[1];
  const id=link.split("/").pop().split("?")[0];
  summary.decodeInputs={hasSignature:!!signature,hasTimestamp:!!timestamp,id:id?.slice(0,20)};
  if(signature&&timestamp&&id){
    const inner=["garturlreq",[["en-NG","NG",["en-NG","NG"],null,null,1,1,"NG:en",null,1,null,null,null,null,null,0,1],"en-NG","NG",1,[1,1,1],1,1,null,0,0,null,0],id,Number(timestamp),signature];
    const body=new URLSearchParams({"f.req":JSON.stringify([[["Fbv4je",JSON.stringify(inner),null,"generic"]]])});
    const r=await fetch("https://news.google.com/_/DotsSplashUi/data/batchexecute?rpcids=Fbv4je&rt=c",{method:"POST",headers:{"content-type":"application/x-www-form-urlencoded;charset=UTF-8","user-agent":UA},body,signal:AbortSignal.timeout(20000)});
    const text=await r.text();
    summary.decodeResponse={status:r.status,len:text.length,body:text.slice(0,1200)};
  }
}catch(e){summary.decodeError=e.message}
console.log(`::notice title=SUMMARY::${JSON.stringify(summary).slice(0,9000)}`);
