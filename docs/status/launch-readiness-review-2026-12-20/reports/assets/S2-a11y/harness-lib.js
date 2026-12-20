const { chromium } = require('playwright');
const fs=require('fs');
const axeSrc=fs.readFileSync('/tmp/claude-0/s/326683297076/scratchpad/S2-a11y/axe/node_modules/axe-core/axe.min.js','utf8');
const OUT='/home/user/MCY/docs/status/launch-readiness-review-2026-12-20/reports/assets/S2-a11y/';
async function axe(p,name){
  await p.evaluate(axeSrc);
  const r=await p.evaluate(async()=>await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa','best-practice']}}));
  const v=r.violations.map(x=>({id:x.id,impact:x.impact,help:x.help,n:x.nodes.length,nodes:x.nodes.slice(0,5).map(n=>({t:n.target.join(' '),h:n.html.slice(0,160),s:((n.any[0]||n.all[0]||n.none[0]||{}).message||'').slice(0,200)}))}));
  fs.writeFileSync(OUT+'axe-'+name+'.json',JSON.stringify({passes:r.passes.length,incomplete:r.incomplete.map(x=>({id:x.id,n:x.nodes.length})),violations:v},null,1));
  console.log('AXE',name,'viol:',v.map(x=>x.id+':'+x.n+':'+x.impact).join(' | ')||'none','| incomplete:',r.incomplete.map(x=>x.id+':'+x.nodes.length).join(','));
  for(const x of v) for(const n of x.nodes.slice(0,3)) console.log('   ',x.id,n.t,'|',n.h.slice(0,90),'|',n.s.slice(0,120));
}
async function targets(p,name){
  const res=await p.evaluate(()=>{
    const out=[];
    const els=document.querySelectorAll('button,a[href],input,select,textarea,[role=button],[role=tab],[role=link],[tabindex]:not([tabindex="-1"])');
    for(const e of els){
      const r=e.getBoundingClientRect(); const cs=getComputedStyle(e);
      if(r.width===0||r.height===0||cs.visibility==='hidden'||cs.display==='none') continue;
      if(e.closest('[inert],[aria-hidden=true]')) continue;
      out.push({tag:e.tagName.toLowerCase(),cls:(e.className||'').toString().slice(0,50),name:(e.getAttribute('aria-label')||e.innerText||e.getAttribute('title')||'').trim().replace(/\s+/g,' ').slice(0,40),w:Math.round(r.width*10)/10,h:Math.round(r.height*10)/10,x:Math.round(r.x),y:Math.round(r.y)});
    }
    return out;
  });
  fs.writeFileSync(OUT+'targets-'+name+'.json',JSON.stringify(res,null,1));
  const small=res.filter(t=>t.w<24||t.h<24), mid=res.filter(t=>(t.w<44||t.h<44)&&!(t.w<24||t.h<24));
  console.log('TARGETS',name,'total',res.length,'<24:',small.length,'<44:',mid.length);
  for(const t of small) console.log('  <24',JSON.stringify(t));
  for(const t of mid) console.log('  <44',JSON.stringify(t));
}
module.exports={chromium,axe,targets,OUT,fs};
