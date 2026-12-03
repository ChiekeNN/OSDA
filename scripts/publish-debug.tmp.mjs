const say=(title,data)=>console.log(`::notice title=${title}::${String(data).slice(0,1600)}`);
const UA="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
const clean=(s="")=>s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,"$1").replace(/<[^>]+>/g," ").replace(/&amp;/g,"&").replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/\s+/g," ").trim();
const meta=(html,prop)=>{for(const t of html.match(/<meta\b[^>]*>/gi)||[]){const a=Object.fromEntries([...t.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g)].map(m=>[m[1].toLowerCase(),m[2]??m[3]??m[4]]));if((a.property??a.name)?.toLowerCase()===prop)return a.content??"";}return ""};
function extract(html=""){
  const m=html.match(/"articleBody"\s*:\s*"((?:\\.|[^"\\])*)"/i); if(m){try{return JSON.parse(`"${m[1]}"`)}catch{}}
  return html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi," ").replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi," ").replace(/<nav\b[^>]*>[\s\S]*?<\/nav>/gi," ").replace(/<footer\b[^>]*>[\s\S]*?<\/footer>/gi," ").replace(/<\/(?:p|h[1-6]|li|article|section|br)\s*>/gi,"\n").replace(/<[^>]+>/g," ").split("\n").map(x=>clean(x)).filter(x=>x.length>55).join(" ").trim();
}
const urls=[
 "https://www.africanews.com/2026/12/03/several-us-deportees-injured-in-fire-at-central-african-republic-facility/",
 "https://www.africanews.com/2026/12/03/mexico-deadly-floods-hit-baja-california-forcing-hundreds-to-evacuate/",
 "https://www.bbc.co.uk/news/articles/cqdr1nnjmde7o",
 "https://www.bbc.co.uk/news/articles/c63egdj4p3wqo",
 "https://www.bbc.com/news/articles/c1k2e3r4d5e6o",
];
for(const url of urls){
  try{
    const r=await fetch(url,{redirect:"follow",headers:{"user-agent":UA},signal:AbortSignal.timeout(20000)});
    const html=await r.text();
    const text=extract(html);
    const pTexts=[...html.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)].map(m=>clean(m[1])).filter(x=>x.length>40);
    const dataText=[...html.matchAll(/<[^>]+data-component="text-block"[^>]*>([\s\S]*?)<\/div>/gi)].map(m=>clean(m[1])).filter(x=>x.length>40);
    say(`PAGE ${url}`,{status:r.status,final:r.url,len:html.length,text:text.length,pTexts:pTexts.length,pSample:pTexts.slice(0,2),dataText:dataText.length,dataSample:dataText.slice(0,2),og:meta(html,"og:image")});
  }catch(e){say(`PAGE ${url}`,{error:e.message})}
}
