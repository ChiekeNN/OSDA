const say=(title,data)=>console.log(`::notice title=${title}::${JSON.stringify(data).slice(0,1500)}`);
const url="https://www.bing.com/news/search?q=Enugu+Nigeria&format=rss&mkt=en-NG";
const sets={
  plain:{},
  ua:{"user-agent":"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36"},
  full:{"user-agent":"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",accept:"text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8","accept-language":"en-GB,en;q=0.9"},
  rssAccept:{"user-agent":"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",accept:"application/rss+xml,application/xml;q=0.9,*/*;q=0.8","accept-language":"en-GB,en;q=0.9"},
};
for(const [name,headers] of Object.entries(sets)){
  try{
    const r=await fetch(url,{redirect:"follow",headers,signal:AbortSignal.timeout(20000)});
    const t=await r.text();
    say(`HEADERS ${name}`,{status:r.status,len:t.length,items:(t.match(/<item/gi)||[]).length,head:t.slice(0,80)});
  }catch(e){say(`HEADERS ${name}`,{error:e.message,cause:e.cause?.message,code:e.cause?.code})}
}
