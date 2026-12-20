// in-page scanner source
module.exports=`(()=>{
function parse(c){const m=c.match(/rgba?\\(([^)]+)\\)/);if(!m)return null;const a=m[1].split(/[ ,\\/]+/).map(Number);return {r:a[0],g:a[1],b:a[2],a:a.length>3?a[3]:1};}
function over(fg,bg){const a=fg.a;return {r:fg.r*a+bg.r*(1-a),g:fg.g*a+bg.g*(1-a),b:fg.b*a+bg.b*(1-a),a:1};}
function lum(c){const f=v=>{v/=255;return v<=0.03928?v/12.92:Math.pow((v+0.055)/1.055,2.4)};return 0.2126*f(c.r)+0.7152*f(c.g)+0.0722*f(c.b);}
function cr(a,b){const l1=lum(a),l2=lum(b);return (Math.max(l1,l2)+0.05)/(Math.min(l1,l2)+0.05);}
function bgOf(el){let layers=[];let e=el;let img=false;while(e&&e.nodeType===1){const cs=getComputedStyle(e);if(cs.backgroundImage&&cs.backgroundImage!=='none'&&!cs.backgroundImage.startsWith('linear-gradient(rgba(0, 0, 0, 0)'))img=true;const c=parse(cs.backgroundColor);if(c&&c.a>0){layers.push(c);if(c.a>=1)break;}e=e.parentElement;}
 let base={r:255,g:255,b:255,a:1};for(let i=layers.length-1;i>=0;i--)base=over(layers[i],base);return {c:base,img};}
const out={};const seen=new Set();
const w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
let n;while(n=w.nextNode()){const t=n.textContent.trim();if(!t)continue;const el=n.parentElement;if(!el||el.closest('[inert],[aria-hidden=true]'))continue;
 const r=el.getBoundingClientRect();if(r.width===0||r.height===0)continue;const cs=getComputedStyle(el);if(cs.visibility==='hidden'||cs.display==='none')continue;
 let op=1,e=el;while(e&&e.nodeType===1){op*=parseFloat(getComputedStyle(e).opacity);e=e.parentElement;}
 const fgc=parse(cs.color);const {c:bg,img}=bgOf(el);const fg=over({...fgc,a:fgc.a*op},bg);
 const ratio=cr(fg,bg);const px=parseFloat(cs.fontSize);const bold=parseInt(cs.fontWeight)>=700;const large=px>=24||(px>=18.66&&bold);
 const need=large?3:4.5;
 const key=[cs.color,JSON.stringify([bg.r|0,bg.g|0,bg.b|0]),px,op].join('|');
 if(!out[key]) out[key]={sample:t.slice(0,40),cls:el.className&&el.className.toString().slice(0,40),px,color:cs.color,bg:'rgb('+(bg.r|0)+','+(bg.g|0)+','+(bg.b|0)+')',ratio:Math.round(ratio*100)/100,need,fail:ratio<need,img,op,count:0};
 out[key].count++;
}
return Object.values(out);})()`;
