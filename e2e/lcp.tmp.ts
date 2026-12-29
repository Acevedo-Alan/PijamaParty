// node lcp.tmp.ts <rounds> <out.json> name=url ...
import { writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import lighthouse from 'lighthouse';
const [rounds,out,...targets]=process.argv.slice(2);const t=targets.map(x=>{const i=x.indexOf('=');return [x.slice(0,i),x.slice(i+1)] as const});
const b=await chromium.launchPersistentContext('',{ignoreHTTPSErrors:true,args:['--remote-debugging-port=9341','--ignore-certificate-errors']});
const all:any[]=[];const n=Number(rounds);
for(let i=0;i<n;i++){for(const [name,url] of i%2?[...t].reverse():t){const p=b.pages()[0]??await b.newPage();const s=await b.newCDPSession(p);await s.send('Network.clearBrowserCache');await s.detach();
 const r=(await lighthouse(url,{port:9341,output:'json',logLevel:'error',onlyCategories:['performance'],disableStorageReset:true}))!.lhr;const a=r.audits as any;const m=a.metrics.details.items[0];
 const net=a['network-requests'].details.items.filter((q:any)=>!q.url.startsWith('data:'));
 const row={name,i,lcp:Math.round(a['largest-contentful-paint'].numericValue),fcp:Math.round(a['first-contentful-paint'].numericValue),tbt:Math.round(a['total-blocking-time'].numericValue),obsLcp:m.observedLargestContentfulPaint,obsFcp:m.observedFirstContentfulPaint,bench:r.environment.benchmarkIndex,rtt:Math.round((a['network-server-latency']?.numericValue)??0),reqs:net.length,kb:Math.round(net.reduce((x:number,q:any)=>x+q.transferSize,0)/1024),net:net.map((q:any)=>[q.url.replace(/^https:..[^/]+/,'').slice(0,90),q.resourceType,q.priority,q.transferSize,Math.round(q.networkRequestTime),Math.round(q.networkEndTime)]),lcpEl:JSON.stringify((a['lcp-breakdown-insight']??a['largest-contentful-paint-element'])?.details)?.slice(0,1500)};
 all.push(row);console.log(name,'LCP',row.lcp,'FCP',row.fcp,'TBT',row.tbt,'real',row.obsLcp,'cpu',row.bench,'pedidos',row.reqs,'KB',row.kb);}}
await b.close();writeFileSync(out!,JSON.stringify(all));
for(const [name] of t){const v=all.filter(x=>x.name===name).map(x=>x.lcp).sort((a,b)=>a-b);const med=(v[Math.floor((v.length-1)/2)]+v[Math.ceil((v.length-1)/2)])/2;console.log('==',name,'mediana',med,'rango',v[0],v.at(-1));}
