const LINES = window.METRO_LINES;
const stations=LINES.flatMap(l=>l.stations.map(s=>({...s,color:'#'+l.hex_color,lineName:l.name,lineId:l.id}))), byId=Object.fromEntries(stations.map(s=>[s.id,s]));
const themeButton=document.getElementById('theme-toggle');
function updateThemeButton(){const dark=document.documentElement.dataset.theme==='dark';themeButton.textContent=dark?'☀ Светлая тема':'☾ Тёмная тема';themeButton.setAttribute('aria-pressed',String(dark))}
updateThemeButton();themeButton.onclick=()=>{const theme=document.documentElement.dataset.theme==='dark'?'light':'dark';document.documentElement.dataset.theme=theme;try{localStorage.setItem('metroritm-theme',theme)}catch{}updateThemeButton()};
const $=id=>document.getElementById(id), colors=['#b8c0b6','#67ad7b','#edbf4a','#8d344b'];let stats={},mode='comfort',route=[],selected=null,box=[0,0,2500,1900], fitted=true;
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function toast(t){$('toast').textContent=t;$('toast').hidden=false;clearTimeout(window.tt);window.tt=setTimeout(()=>$('toast').hidden=true,4500)}
for(const id of ['from','to','vstation']){for(const l of LINES){const g=document.createElement('optgroup');g.label=l.name;for(const s of l.stations){const o=document.createElement('option');o.value=s.id;o.textContent=s.name;g.append(o)}$(id).append(g)}}
$('from').value=stations.find(s=>s.name==='Сокольники')?.id||stations[0].id;$('to').value=stations.find(s=>s.name==='Парк культуры')?.id||stations[10].id;$('vstation').value=$('from').value;
const lat0=55.75,lon0=37.62;for(const s of stations){s.x=500+(s.lng-lon0)*1100;s.y=360-(s.lat-lat0)*1650}
// Fit all stations in view, keeping the network's geographical relationships.
const minx=Math.min(...stations.map(s=>s.x)),maxx=Math.max(...stations.map(s=>s.x)),miny=Math.min(...stations.map(s=>s.y)),maxy=Math.max(...stations.map(s=>s.y));const scale=Math.min(850/(maxx-minx),610/(maxy-miny));for(const s of stations){s.x=75+(s.x-minx)*scale;s.y=75+(s.y-miny)*scale;s.x*=2.5;s.y*=2.5}
const edges=Object.fromEntries(stations.map(s=>[s.id,[]]));function link(a,b,t,transfer=false){edges[a.id].push({id:b.id,t,transfer});edges[b.id].push({id:a.id,t,transfer})}function distance(a,b){return Math.hypot((a.lat-b.lat)*111,(a.lng-b.lng)*62)}
for(const l of LINES){const ss=l.stations.map(s=>byId[s.id]).sort((a,b)=>a.order-b.order);for(let i=1;i<ss.length;i++)link(ss[i-1],ss[i],Math.max(2,Math.round(distance(ss[i-1],ss[i])*1.6)));if(['Кольцевая','Большая кольцевая линия','МЦК'].includes(l.name))link(ss.at(-1),ss[0],Math.max(2,Math.round(distance(ss.at(-1),ss[0])*1.6)))}
for(let i=0;i<stations.length;i++)for(let j=i+1;j<stations.length;j++){const a=stations[i],b=stations[j];if(a.lineId!==b.lineId&&distance(a,b)<.42)link(a,b,5,true)}
function moscowMinutes(){const p=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Moscow',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date()).split(':');return +p[0]*60 + +p[1]}
function level(id){if(moscowMinutes()>=330&&moscowMinutes()<360)return 1;const s=stats[id];return s?(s.average<1.67?1:s.average<2.34?2:3):0}

function overlaps(a,b){return a.x<b.x+b.w&&a.x+a.w>b.x&&a.y<b.y+b.h&&a.y+a.h>b.y}
function layoutLabels(items,view,k,measure){
 const placed=[],names=[];const font=11/k,gap=7/k,pad=3/k;
 const visible=items.filter(s=>s.x>view[0]+12/k&&s.x<view[0]+view[2]-12/k&&s.y>view[1]+12/k&&s.y<view[1]+view[3]-12/k);
 visible.sort((a,b)=>(route.includes(b.id)?100:0)+(b.id===selected?200:0)+(b.order===0?10:0)-(route.includes(a.id)?100:0)-(a.id===selected?200:0)-(a.order===0?10:0));
 for(const s of visible){
  if(names.some(n=>n.name===s.name&&Math.hypot(n.x-s.x,n.y-s.y)<40/k))continue;
  const w=measure(s.name)/k,h=font*1.35;
  const positions=[[s.x+gap,s.y-h-gap/2],[s.x+gap,s.y+gap/2],[s.x-gap-w,s.y-h-gap/2],[s.x-gap-w,s.y+gap/2],[s.x-w/2,s.y-h-gap],[s.x-w/2,s.y+gap]];
  for(const [x,y]of positions){const rect={x:x-pad,y:y-pad,w:w+2*pad,h:h+2*pad};
   if(rect.x<view[0]+8/k||rect.x+rect.w>view[0]+view[2]-8/k||rect.y<view[1]+8/k||rect.y+rect.h>view[1]+view[3]-8/k)continue;
   if(placed.some(p=>overlaps(rect,p.rect)))continue;
   if(visible.some(n=>n.id!==s.id&&overlaps(rect,{x:n.x-4/k,y:n.y-4/k,w:8/k,h:8/k})))continue;
   placed.push({s,x,y,font,rect});names.push(s);break;
  }
 }
 return placed;
}
let labelMeasure;
function fitMap(items=stations){
 const map=$('map'),w=map.clientWidth||900,h=map.clientHeight||510;
 const xs=items.map(s=>s.x),ys=items.map(s=>s.y);
 const cx=(Math.min(...xs)+Math.max(...xs))/2,cy=(Math.min(...ys)+Math.max(...ys))/2;
 const scale=Math.max((Math.max(...xs)-Math.min(...xs)+160)/w,(Math.max(...ys)-Math.min(...ys)+160)/h);
 box=[cx-w*scale/2,cy-h*scale/2,w*scale,h*scale];
}
function drawLabels(){
 const map=$('map');map.querySelector('#station-labels')?.remove();
 const k=Math.min((map.clientWidth||900)/box[2],(map.clientHeight||640)/box[3]);
 if(!labelMeasure){labelMeasure=document.createElement('canvas').getContext('2d')}
 labelMeasure.font='400 11px Manrope, Arial, sans-serif';
 const labels=layoutLabels(stations,box,k,t=>labelMeasure.measureText(t).width);
 const group=document.createElementNS('http://www.w3.org/2000/svg','g');group.id='station-labels';
 group.innerHTML=labels.map(l=>'<text x="'+l.x+'" y="'+(l.y+l.font)+'" style="font-size:'+l.font+'px;stroke-width:'+(3/k)+'px">'+esc(l.s.name)+'</text>').join('');map.append(group);
}
function draw(){let h='';const k=Math.min(($('map').clientWidth||900)/box[2],($('map').clientHeight||510)/box[3]);for(const l of LINES){const ss=l.stations.map(s=>byId[s.id]).sort((a,b)=>a.order-b.order);let pts=ss.map(s=>s.x+','+s.y);if(['Кольцевая','Большая кольцевая линия','МЦК'].includes(l.name))pts.push(pts[0]);h+='<polyline fill="none" stroke="#'+l.hex_color+'" stroke-width="2.6" vector-effect="non-scaling-stroke" stroke-linecap="round" opacity="'+(route.length?.18:.8)+'" stroke-linejoin="round" points="'+pts.join(' ')+'"/>'}for(let i=1;i<route.length;i++){const a=byId[route[i-1]],b=byId[route[i]];h+='<path d="M'+a.x+','+a.y+'L'+b.x+','+b.y+'" stroke="'+b.color+'" stroke-width="4" vector-effect="non-scaling-stroke" stroke-linecap="round" fill="none"/>'}for(const s of stations){const inRoute=route.includes(s.id);h+='<g data-id="'+s.id+'"><circle class="station" cx="'+s.x+'" cy="'+s.y+'" r="'+((inRoute?4.5:3)/k)+'" fill="'+colors[level(s.id)]+'"><title>'+esc(s.name+' · '+s.lineName)+'</title></circle>';h+='</g>'}$('map').innerHTML=h;$('map').setAttribute('viewBox',box.join(' '));drawLabels()}
function card(id){selected=id;const s=byId[id],st=stats[id];$('stationcard').hidden=false;$('stationcard').innerHTML='<button class="close" aria-label="Закрыть">×</button><div class="sectionlabel">'+esc(s.lineName)+'</div><h3>'+esc(s.name)+'</h3><p style="font-size:12px;color:'+colors[level(id)]+'">● '+['Нет свежих оценок','Свободно','Средняя загрузка','Тесно'][level(id)]+'</p><p class="hint">'+(st?'Средний балл: '+Number(st.average).toFixed(1)+' из 3 · '+st.count+' голосов за час':'Оцени вагон, чтобы помочь пассажирам.')+'</p><button data-action="from">Отсюда</button><button data-action="to">Сюда</button><button data-action="vote">Оценить вагон</button>'}
$('stationcard').onclick=e=>{if(e.target.closest('.close'))$('stationcard').hidden=true;const a=e.target.dataset.action;if(!a)return;if(a==='vote'){$('vstation').value=selected;$('vote').scrollIntoView({behavior:'smooth'})}else{$(a).value=selected;$('stationcard').hidden=true}};
$('map').addEventListener('click',e=>{if(dragged)return;const g=e.target.closest('[data-id]');if(g)card(g.dataset.id)});
function zoom(f){fitted=false;const w=box[2]*f,h=box[3]*f;if(w<170||w>5500)return;box=[box[0]+(box[2]-w)/2,box[1]+(box[3]-h)/2,w,h];$('map').setAttribute('viewBox',box.join(' '));draw()}$('plus').onclick=()=>zoom(.8);$('minus').onclick=()=>zoom(1.25);$('reset').onclick=()=>{fitted=true;fitMap();draw()};$('map').addEventListener('wheel',e=>{e.preventDefault();zoom(e.deltaY>0?1.1:.9)},{passive:false});let drag=null,dragged=false;$('map').onpointerdown=e=>{if(e.button!==0)return;e.preventDefault();fitted=false;drag=[e.clientX,e.clientY,...box];dragged=false};$('map').onpointermove=e=>{if(!drag)return;const dx=e.clientX-drag[0],dy=e.clientY-drag[1];if(Math.abs(dx)+Math.abs(dy)>5)dragged=true;box=[drag[2]-dx*Math.max(drag[4]/$('map').clientWidth,drag[5]/$('map').clientHeight),drag[3]-dy*Math.max(drag[4]/$('map').clientWidth,drag[5]/$('map').clientHeight),drag[4],drag[5]];$('map').setAttribute('viewBox',box.join(' '));drawLabels()};window.addEventListener('pointerup',()=>{drag=null;setTimeout(()=>dragged=false,0)});$('map').addEventListener('pointercancel',()=>{drag=null;dragged=false});$('map').addEventListener('dragstart',e=>e.preventDefault());
$('swap').onclick=()=>{const v=$('from').value;$('from').value=$('to').value;$('to').value=v};for(const m of ['comfort','fast'])$(m).onclick=()=>{mode=m;for(const n of ['comfort','fast'])$(n).classList.toggle('active',m===n);if(route.length)build()};
function findPath(start,end,comfortable){const d={[start]:0},prev={},visited=new Set;while(true){let cur=null,best=Infinity;for(const [id,v]of Object.entries(d))if(!visited.has(id)&&v<best){best=v;cur=id}if(cur===null)return null;if(cur===end)break;visited.add(cur);for(const e of edges[cur]){const lv=level(e.id);const weight=e.t+(comfortable?(lv===3?8:lv===2?3:lv===0?2:0):0);if(best+weight<(d[e.id]??Infinity)){d[e.id]=best+weight;prev[e.id]=cur}}}let p=[end];while(p[0]!==start)p.unshift(prev[p[0]]);return p}
function build(){const a=$('from').value,b=$('to').value;if(a===b){toast('Выбери две разные станции');return}if(moscowMinutes()<330&&moscowMinutes()>=60){toast('Метро закрыто. Построение доступно с 5:30 до 1:00 по Москве.');return}const p=findPath(a,b,mode==='comfort');if(!p){toast('Между этими станциями в учебной схеме пока нет связного маршрута.');return}route=p;fitted=false;fitMap(p.map(id=>byId[id]));let time=0,transfers=0;for(let i=1;i<p.length;i++){const e=edges[p[i-1]].find(e=>e.id===p[i]);time+=e.t;if(e.transfer)transfers++}const known=p.filter(id=>level(id)>0),avg=known.length?known.reduce((n,id)=>n+level(id),0)/known.length:null;$('result').innerHTML='<div class="sectionlabel">'+(mode==='comfort'?'С УЧЁТОМ ЗАГРУЖЕННОСТИ':'БЫСТРЫЙ МАРШРУТ')+'</div><h3 style="font-size:30px;margin:8px 0">≈ '+time+' <small style="font-size:13px;font-weight:500">минут</small></h3><span class="pill">'+p.length+' станций</span><span class="pill">Пересадок: '+transfers+'</span><p class="hint">'+(avg?'Средняя загрузка: '+avg.toFixed(1)+' / 3. ':'')+'Без свежих оценок: '+(p.length-known.length)+' из '+p.length+'.</p><div class="routepath">'+p.map(id=>'<div><span style="color:'+byId[id].color+'">●</span> '+esc(byId[id].name)+'</div>').join('')+'</div>';draw()}
$('build').onclick=build;
fitMap();draw();$('status').textContent='Демонстрация · без базы голосов';$('voteinfo').textContent='На GitHub Pages голосование недоступно: требуется подключить сервер и авторизацию.';window.addEventListener('resize',()=>{if(fitted)fitMap();draw()});document.fonts?.ready.then(drawLabels);
