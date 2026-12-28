/** A bounded, bidirectional cursor over timeline pages, independent of DOM blocks. */
export function createTimelinePager({request, groups, period, offset, itemId, seed, pageSize = 150, current = () => true}) {
 let group = groups.findIndex(entry => entry.key === period);
 if (group < 0) throw new Error('Gallery period is unavailable');
 let total = 0;
 const starts = groups.map(entry => {const start = total; total += entry.count; return start;});
 const pages = new Map();
 const key = (g, off) => `${groups[g].key}:${off}`;
 let page = {
  items: seed,
  more: offset + pageSize < groups[group].count,
  next: offset + pageSize
 };
 let index = page.items.findIndex(item => item.id === itemId);
 if (index < 0) throw new Error('Gallery item is unavailable');
 pages.set(key(group, offset), page);

 async function read(g, off) {
  const id = key(g, off);
  if (pages.has(id)) return pages.get(id);
  const result = await request({period: groups[g].key, offset: off, limit: pageSize});
  if (!current()) return null;
  pages.set(id, result);
  // The viewer needs its nearby pages, not a second copy of the whole gallery.
  while (pages.size > 5) pages.delete(pages.keys().next().value);
  return result;
 }

 return {
  get position() {return {at: starts[group] + offset + index + 1, total};},
  canMove(direction) {
   return direction < 0
    ? index > 0 || offset > 0 || group > 0
    : index < page.items.length - 1 || page.more || group < groups.length - 1;
  },
  async move(direction) {
   if (!current()) return null;
   const adjacent = index + direction;
   if (adjacent >= 0 && adjacent < page.items.length) {
    index = adjacent;
    return page.items[index];
   }
   let nextGroup = group, nextOffset = offset, nextPage = page;
   while (current()) {
    if (direction > 0) {
     if (nextPage.more) {
      const next = nextPage.next ?? nextOffset + pageSize;
      if (next <= nextOffset) throw new Error('Invalid gallery cursor');
      nextOffset = next;
     } else {
      nextGroup++;
      nextOffset = 0;
     }
    } else if (nextOffset > 0) {
     nextOffset = Math.max(0, nextOffset - pageSize);
    } else {
     nextGroup--;
     if (nextGroup < 0) return null;
     nextOffset = Math.floor(Math.max(0, groups[nextGroup].count - 1) / pageSize) * pageSize;
    }
    if (nextGroup >= groups.length) return null;
    nextPage = await read(nextGroup, nextOffset);
    if (!nextPage || !current()) return null;
    // Access revocation can leave a formerly indexed page empty. Keep paging.
    if (!nextPage.items.length) continue;
    group = nextGroup;
    offset = nextOffset;
    page = nextPage;
    index = direction > 0 ? 0 : page.items.length - 1;
    return page.items[index];
   }
   return null;
  }
 };
}

// Input stays on the stage while an original replaces its low resolution preview.
// Leave browser video controls alone, including scrubbing and native fullscreen.
export function photoGestures({host, zoomButton, move, back, info, tr}) {
 const points = new Map();
 const viewer = host.closest('dialog');
 let zoom=1, x=0, y=0, start=null, tap=null;
 const clamp=(n,limit)=>Math.max(-limit,Math.min(limit,n));
 const photo=()=>host.querySelector('img');
 function render() {
  const img=photo();
  if (img?.naturalWidth && img.naturalHeight) {
   const fit=Math.min(host.clientWidth/img.naturalWidth,host.clientHeight/img.naturalHeight);
   x=clamp(x, Math.max(0, (img.naturalWidth*fit*zoom-host.clientWidth)/2));
   y=clamp(y, Math.max(0, (img.naturalHeight*fit*zoom-host.clientHeight)/2));
  }
  host.style.setProperty('--photo-transform', `translate(${x}px,${y}px) scale(${zoom})`);
  if (viewer.classList.contains('ch-zoomed')!==(zoom>1)) {
   viewer.classList.toggle('ch-zoomed',zoom>1);
   zoomButton.title=tr(zoom>1?'Einpassen':'Vergrößern');
   zoomButton.setAttribute('aria-label',zoomButton.title);
  }
 }
 function scale(value, centerX=0, centerY=0) {
  const next=Math.max(1,Math.min(5,value));
  x=centerX-(centerX-x)*next/zoom;
  y=centerY-(centerY-y)*next/zoom;
  zoom=next;
  if (zoom===1) x=y=0;
  render();
 }
 function reset() {
  points.clear(); start=tap=null;
  viewer.classList.remove('ch-focus-mode');
  scale(1);
 }
 function center() {
  const [a,b]=points.values(),rect=host.getBoundingClientRect();
  return {x:(b?(a.x+b.x)/2:a.x)-rect.left-rect.width/2,
          y:(b?(a.y+b.y)/2:a.y)-rect.top-rect.height/2,
          distance:b?Math.max(1,Math.hypot(a.x-b.x,a.y-b.y)):0};
 }
 zoomButton.onclick=()=>{if(photo())scale(zoom===1?2:1);};
 host.addEventListener('dragstart',e=>{if(photo())e.preventDefault();});
 host.addEventListener('load',render,true);
 new ResizeObserver(render).observe(host);
 host.addEventListener('pointerdown',e=>{
  if (!photo()||e.button!==0||points.size>=2)return;
  host.setPointerCapture(e.pointerId);
  points.set(e.pointerId,{x:e.clientX,y:e.clientY});
  start={...center(),pan:zoom>1||points.size>1,ts:e.timeStamp,originX:e.clientX,originY:e.clientY,moved:points.size>1};
 });
 host.addEventListener('pointermove',e=>{
  if (!points.has(e.pointerId))return;
  points.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if (!start.pan)return;
  if(Math.hypot(e.clientX-start.originX,e.clientY-start.originY)>8)start.moved=true;
  const now=center();
  x+=now.x-start.x; y+=now.y-start.y;
  if(now.distance)scale(zoom*now.distance/start.distance,now.x,now.y);
  else render();
  Object.assign(start,now);
 });
 function cancel(e) {
  if (!points.delete(e.pointerId))return;
  start=points.size?{...center(),pan:true,moved:true,ts:e.timeStamp}:null;
 }
 host.addEventListener('pointercancel',cancel);
 host.addEventListener('lostpointercapture',cancel);
 host.addEventListener('pointerup',e=>{
  if (!points.has(e.pointerId))return;
  const {x:ox,y:oy,pan,moved,ts}=start;
  const rect=host.getBoundingClientRect();
  const dx=e.clientX-rect.left-rect.width/2-ox,dy=e.clientY-rect.top-rect.height/2-oy;
  cancel(e);
  if(points.size||moved||!photo())return;
  const duration=e.timeStamp-ts;
  // A swipe must be directional. Ignore diagonal movement and long presses.
  if(!pan&&duration<800){
   if(Math.abs(dx)>50&&Math.abs(dx)>1.5*Math.abs(dy))return move(dx<0?1:-1);
   if(Math.abs(dy)>72&&Math.abs(dy)>1.5*Math.abs(dx))return dy>0?back():info();
  }
  if(Math.hypot(dx,dy)>8||duration>400)return;
  if(tap&&e.timeStamp-tap.ts<320&&Math.hypot(tap.x-ox,tap.y-oy)<32){
   viewer.classList.remove('ch-focus-mode');
   scale(zoom===1?2:1,ox,oy);tap=null;
  }else{
   tap={x:ox,y:oy,ts:e.timeStamp};
   if(!viewer.querySelector('details[open]'))viewer.classList.toggle('ch-focus-mode');
  }
 });
 return {reset,key(e){
  viewer.classList.remove('ch-focus-mode');
  if(!photo())return false;
  if(e.key==='+'||e.key==='=')scale(zoom*1.5);
  else if(e.key==='-')scale(zoom/1.5);
  else if(e.key==='0')scale(1);
  else if(zoom>1&&['ArrowUp','ArrowDown','ArrowRight','ArrowLeft'].includes(e.key)){
   x+=e.key==='ArrowRight'?-80:e.key==='ArrowLeft'?80:0;
   y+=e.key==='ArrowDown'?-80:e.key==='ArrowUp'?80:0;
   render();
  }else return false;
  return true;
 }};
}
