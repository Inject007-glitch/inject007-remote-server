// Inject007 Remote — separate server for Ahmed's own second phone.
// Device uploads screenshots only during an explicitly consented session and
// polls for tap/swipe/back/home commands. Pairing code is the bearer secret:
// anyone holding it can view/control while the session is on, so keep it private.
const http = require('http');
const PORT = process.env.PORT || 10000;
const devices = {}; // code -> {image,w,h,ts,commands:[]}

function send(res, c, o) { res.writeHead(c, {'Content-Type':'application/json; charset=utf-8','Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'Content-Type','Access-Control-Allow-Methods':'GET,POST,OPTIONS'}); res.end(JSON.stringify(o)); }
function body(req){return new Promise(r=>{let d='',big=false;req.on('data',c=>{d+=c;if(d.length>6000000){big=true;req.destroy();}});req.on('end',()=>{if(big)return r({});try{r(JSON.parse(d||'{}'));}catch(e){r({});}});req.on('error',()=>r({}));});}
function validCode(c){return /^[A-Z0-9]{6,12}$/.test(String(c||''));}
function dev(code){ if(!devices[code]) devices[code]={image:'',w:0,h:0,ts:0,commands:[]}; return devices[code]; }
const clamp=v=>Math.max(0,Math.min(1,parseFloat(v)||0));

const PAGE = `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Inject007 Remote</title><style>body{background:#0b1226;color:#fff;font-family:sans-serif;text-align:center;margin:0;padding:12px}
input{font-size:20px;padding:10px;border-radius:10px;border:1px solid #c9a227;text-align:center;text-transform:uppercase}
button{background:#c9a227;color:#111;border:0;border-radius:10px;padding:12px 18px;font-size:17px;margin:4px;font-weight:bold}
#screen{max-width:96vw;max-height:72vh;border:2px solid #c9a227;border-radius:12px;touch-action:none;background:#000}
#st{color:#9fd69f;min-height:22px}</style></head><body>
<h2>👑 Inject007 Remote</h2>
<input id="code" placeholder="كود الربط" maxlength="12"> <button onclick="connect()">اتصال</button>
<div id="st">دخل الكود اللي ظاهر على التلفون التاني</div>
<img id="screen" alt="شاشة التلفون">
<div><button onclick="cmd('back')">رجوع</button><button onclick="cmd('home')">الرئيسية</button><button onclick="cmd('recents')">التطبيقات</button></div>
<p>دوس على الصورة = لمسة، اسحب = سحب على التلفون</p>
<script>
let code='',timer=null,down=null;
function connect(){code=document.getElementById('code').value.trim().toUpperCase();if(!code)return;
 clearInterval(timer);refresh();timer=setInterval(refresh,1200);}
async function refresh(){try{let r=await fetch('/api/controller/screenshot?code='+code);let j=await r.json();
 if(j.ok&&j.image){document.getElementById('screen').src='data:image/jpeg;base64,'+j.image;
 document.getElementById('st').textContent=j.online?'متصل — آخر صورة من '+Math.round(j.ageMs/1000)+' ثانية':'التلفون مش بيبعت صور دلوقت';}
 else document.getElementById('st').textContent='لسه مافيش صورة — اتأكد إن الجلسة شغالة على التلفون';}catch(e){}}
async function send(o){o.code=code;await fetch('/api/controller/command',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(o)});}
function cmd(t){if(code)send({type:t});}
let img=document.getElementById('screen');
function pos(e){let r=img.getBoundingClientRect();return{x:(e.clientX-r.left)/r.width,y:(e.clientY-r.top)/r.height};}
img.addEventListener('pointerdown',e=>{down=pos(e);});
img.addEventListener('pointerup',e=>{if(!down||!code)return;let p=pos(e);
 if(Math.abs(p.x-down.x)<0.02&&Math.abs(p.y-down.y)<0.02)send({type:'tap',x:p.x,y:p.y});
 else send({type:'swipe',x1:down.x,y1:down.y,x2:p.x,y2:p.y,duration:350});down=null;});
</script></body></html>`;

const srv = http.createServer(async (req,res)=>{
  const url=new URL(req.url,'http://x'), p=url.pathname;
  if(req.method==='OPTIONS') return send(res,200,{ok:true});
  if(p==='/health') return send(res,200,{ok:true,service:'inject007-remote',devices:Object.keys(devices).length});
  if(p==='/'){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});return res.end(PAGE);}
  const b=(req.method==='POST')?await body(req):{};
  if(p==='/api/device/screenshot'&&req.method==='POST'){
    const code=String(b.code||'').toUpperCase(); if(!validCode(code))return send(res,400,{ok:false,message:'كود غلط'});
    const d=dev(code); d.image=String(b.image||''); d.w=parseInt(b.w)||0; d.h=parseInt(b.h)||0; d.ts=Date.now();
    return send(res,200,{ok:true});
  }
  if(p==='/api/device/commands'&&req.method==='GET'){
    const code=String(url.searchParams.get('code')||'').toUpperCase(); if(!validCode(code))return send(res,400,{ok:false});
    const d=dev(code); const cmds=d.commands; d.commands=[]; d.ts=d.ts||Date.now();
    return send(res,200,{ok:true,commands:cmds});
  }
  if(p==='/api/controller/command'&&req.method==='POST'){
    const code=String(b.code||'').toUpperCase(); if(!validCode(code))return send(res,400,{ok:false,message:'كود غلط'});
    if(!['tap','swipe','back','home','recents'].includes(b.type))return send(res,400,{ok:false,message:'أمر غلط'});
    const c={type:b.type,x:clamp(b.x),y:clamp(b.y),x1:clamp(b.x1),y1:clamp(b.y1),x2:clamp(b.x2),y2:clamp(b.y2),duration:Math.max(80,Math.min(2000,parseInt(b.duration)||350))};
    dev(code).commands.push(c); return send(res,200,{ok:true,queued:dev(code).commands.length});
  }
  if(p==='/api/controller/screenshot'&&req.method==='GET'){
    const code=String(url.searchParams.get('code')||'').toUpperCase(); if(!validCode(code))return send(res,400,{ok:false});
    const d=devices[code]; if(!d||!d.image)return send(res,200,{ok:false,online:false});
    return send(res,200,{ok:true,image:d.image,w:d.w,h:d.h,ts:d.ts,ageMs:Date.now()-d.ts,online:Date.now()-d.ts<8000});
  }
  return send(res,404,{ok:false,message:'مش موجود'});
});
srv.listen(PORT,()=>console.log('remote server on '+PORT));
