const UA="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
const say=(title,data)=>console.log(`::notice title=${title}::${JSON.stringify(data).slice(0,1800)}`);
const clean=(s="")=>s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,"$1").replace(/<[^>]+>/g," ").replace(/&amp;/g,"&").replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/\s+/g," ").trim();
const tag=(x,t)=>{const m=x.match(new RegExp(`<${t}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${t}>`,"i"));return m?clean(m[1]):""};
const meta=(html,prop)=>{for(const t of html.match(/<meta\b[^>]*>/gi)||[]){const a=Object.fromEntries([...t.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g)].map(m=>[m[1].toLowerCase(),m[2]??m[3]??m[4]]));if((a.property??a.name)?.toLowerCase()===prop)return a.content??"";}return ""};
function extractText(html=""){
  const m=html.match(/"articleBody"\s*:\s*"((?:\\.|[^"\\])*)"/i);
  if(m){try{return JSON.parse(`"${m[1]}"`).replace(/\s+/g," ").trim()}catch{}}
  return html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi," ").replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi," ").replace(/<nav\b[^>]*>[\s\S]*?<\/nav>/gi," ").replace(/<footer\b[^>]*>[\s\S]*?<\/footer>/gi," ").replace(/<\/(?:p|h[1-6]|li|article|section|br)\s*>/gi,"\n").replace(/<[^>]+>/g," ").split("\n").map(x=>clean(x)).filter(x=>x.length>55).join(" ").replace(/\s+/g," ").trim();
}
async function getBing(name,q,extra=""){
  try{
    const r=await fetch(`https://www.bing.com/news/search?q=${encodeURIComponent(q)}&format=rss${extra}`,{headers:{"user-agent":UA},signal:AbortSignal.timeout(20000)});
    const xml=await r.text();
    const items=[...xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)].slice(0,10).map(m=>m[1]);
    const parsed=items.map(i=>{let direct="";try{direct=new URL(tag(i,"link")).searchParams.get("url")||"";}catch{} return {title:tag(i,"title"),direct};}).filter(x=>x.direct);
    say(`BING ${name}`,{count:parsed.length,titles:parsed.map(x=>x.title)});
    return parsed;
  }catch(e){say(`BING ${name}`,{error:e.message});return[]}
}
async function testPage(name,url){
  try{
    const r=await fetch(url,{redirect:"follow",headers:{"user-agent":UA},signal:AbortSignal.timeout(20000)});
    const html=await r.text(); const text=extractText(html); const img=meta(html,"og:image")||meta(html,"twitter:image");
    let imageInfo={};
    if(img){try{const ir=await fetch(img,{redirect:"follow",headers:{"user-agent":UA},signal:AbortSignal.timeout(20000)});const b=Buffer.from(await ir.arrayBuffer());imageInfo={status:ir.status,type:ir.headers.get("content-type"),bytes:b.length}}catch(e){imageInfo={error:e.message}}}
    say(`PAGE ${name}`,{status:r.status,final:r.url,text:text.length,og:img,img:imageInfo});
  }catch(e){say(`PAGE ${name}`,{error:e.message})}
}
const africa=await getBing("africa-gb","Africa news","&mkt=en-GB");
const africaNg=await getBing("africa-ng","Africa news","&mkt=en-NG");
const world=await getBing("world-gb","world latest news","&mkt=en-GB");
const world2=await getBing("world-us","world news","&mkt=en-US");
for(const [i,c] of [...africa,...africaNg].slice(0,4).entries()) await testPage(`africa${i} ${new URL(c.direct).hostname}`,c.direct);
for(const [i,c] of [...world,...world2].slice(0,4).entries()) await testPage(`world${i} ${new URL(c.direct).hostname}`,c.direct);
