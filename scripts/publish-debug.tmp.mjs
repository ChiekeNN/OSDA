const UA="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
const say=(title,data)=>console.log(`::notice title=${title}::${JSON.stringify(data).slice(0,3500)}`);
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
    const parsed=items.map(i=>{let direct="";try{direct=new URL(tag(i,"link")).searchParams.get("url")||"";}catch{} return {title:tag(i,"title"),direct,desc:tag(i,"description").slice(0,160)}});
    say(`BING ${name}`,{status:r.status,count:items.length,parsed});
    return parsed;
  }catch(e){say(`BING ${name}`,{error:e.message,cause:e.cause?.message});return[]}
}
async function testPage(name,url){
  try{
    const r=await fetch(url,{redirect:"follow",headers:{"user-agent":UA},signal:AbortSignal.timeout(20000)});
    const html=await r.text(); const text=extractText(html);
    say(`PAGE ${name}`,{status:r.status,final:r.url,len:html.length,og:meta(html,"og:image"),title:meta(html,"og:title"),text:text.length,sample:text.slice(0,100)});
  }catch(e){say(`PAGE ${name}`,{error:e.message,cause:e.cause?.message})}
}
const enugu=await getBing("enugu","Enugu Nigeria","&mkt=en-NG");
const nigeria=await getBing("nigeria","Nigeria news","&mkt=en-NG");
const africa=await getBing("africa-ng","Africa news","&mkt=en-NG");
const africa2=await getBing("africa-gb","Africa news","&mkt=en-GB");
const world=await getBing("world-ng","world news","&mkt=en-NG");
const world2=await getBing("world latest","world latest news","&mkt=en-GB");
for(const [i,c] of enugu.slice(0,3).entries()) if(c.direct) await testPage(`enugu${i} ${new URL(c.direct).hostname}`,c.direct);
for(const [i,c] of nigeria.slice(0,3).entries()) if(c.direct) await testPage(`nigeria${i} ${new URL(c.direct).hostname}`,c.direct);
for(const [i,c] of [...africa2,...africa].filter(c=>c.direct).slice(0,3).entries()) await testPage(`africa${i} ${new URL(c.direct).hostname}`,c.direct);
for(const [i,c] of world2.filter(c=>c.direct).slice(0,3).entries()) await testPage(`world${i} ${new URL(c.direct).hostname}`,c.direct);
// Google decode test
try{
  const xml=await fetch("https://news.google.com/rss/search?q=Enugu+when%3A2d&hl=en-NG&gl=NG&ceid=NG%3Aen",{headers:{"user-agent":UA},signal:AbortSignal.timeout(20000)}).then(r=>r.text());
  const item=[...xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)][1][1];
  const link=tag(item,"link");
  const html=await fetch(link,{headers:{"user-agent":UA},signal:AbortSignal.timeout(20000)}).then(r=>r.text());
  const signature=(html.match(/data-n-a-sg="([^"]+)/)||[])[1];
  const timestamp=(html.match(/data-n-a-ts="([^"]+)/)||[])[1];
  const id=link.split("/").pop().split("?")[0];
  const inner=["garturlreq",[["en-NG","NG",["en-NG","NG"],null,null,1,1,"NG:en",null,1,null,null,null,null,null,0,1],"en-NG","NG",1,[1,1,1],1,1,null,0,0,null,0],id,Number(timestamp),signature];
  const body=new URLSearchParams({"f.req":JSON.stringify([[["Fbv4je",JSON.stringify(inner),null,"generic"]]])});
  const r=await fetch("https://news.google.com/_/DotsSplashUi/data/batchexecute?rpcids=Fbv4je&rt=c",{method:"POST",headers:{"content-type":"application/x-www-form-urlencoded;charset=UTF-8","user-agent":UA},body,signal:AbortSignal.timeout(20000)});
  say("GOOGLE DECODE",{status:r.status,hasSig:!!signature,hasTs:!!timestamp,body:(await r.text()).slice(0,2000)});
}catch(e){say("GOOGLE DECODE",{error:e.message})}
