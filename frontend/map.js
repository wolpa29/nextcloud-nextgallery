import {tr,locale} from './i18n.mjs';
import L from 'leaflet';
import 'leaflet.markercluster';
import world from './world.json';

function locationPopup(item,open){
 const popup=document.createElement('div'),image=document.createElement('img');
 popup.className='ch-map-popup';
 image.alt='';
 const title=document.createElement('strong');
 title.textContent=item.name;
 const date=document.createElement('span');
 const day=item.date?.date||'';
 date.textContent=/^\d{4}-\d{2}-\d{2}$/.test(day)&&Number.isFinite(Date.parse(day))
  ?new Intl.DateTimeFormat(locale,{dateStyle:'long',timeZone:'UTC'}).format(new Date(day)):day;
 const button=document.createElement('button');
 button.type='button';button.className='ch-primary';button.textContent=tr('Medium öffnen');
 button.onclick=open;
 image.onerror=()=>{image.hidden=true;};
 const info=document.createElement('div');
 info.append(title,date,button);
 popup.append(image,info);
 return {popup,image};
}

window.NextGalleryMap={create(host,onOpen,imageURL){
 const map=L.map(host,{minZoom:0,maxZoom:16,zoomControl:false,zoomSnap:.25,worldCopyJump:false,maxBounds:[[-85,-220],[85,220]]});
 L.control.zoom({zoomInTitle:tr('Vergrößern'),zoomOutTitle:tr('Verkleinern')}).addTo(map);
 function reset(){map.fitBounds([[-60,-180],[84,180]],{padding:[12,12],animate:false});}
 reset();
 L.geoJSON(world,{style:{className:'ch-land',weight:.8,fillOpacity:1},interactive:false}).addTo(map);
 const clusters=L.markerClusterGroup({chunkedLoading:true,maxClusterRadius:42,showCoverageOnHover:false,spiderfyOnMaxZoom:true});
 map.addLayer(clusters);
 map.attributionControl.addAttribution('Natural Earth · Public domain');
 const all=[],bounds=L.latLngBounds([]);
 let moved=false;
 map.on('movestart zoomstart',()=>{moved=true;});
 return {
  add(items){
   const markers=[];
   for(const item of items){
    const gps=item.metadata.gps;
    if(!gps)continue;
    all.push(item);
    bounds.extend(gps);
    const pin=L.marker(gps,{title:item.name,icon:L.divIcon({className:'ch-map-pin',iconSize:[24,24],iconAnchor:[12,12]})});
    const {popup,image}=locationPopup(item,()=>onOpen(item,all));
    pin.bindPopup(popup,{maxWidth:280,minWidth:160,autoPanPadding:[16,16]});
    pin.on('popupopen',async()=>{
     try{const url=await imageURL(item);if(url){image.hidden=false;image.src=url;}else image.hidden=true;}
     catch{image.hidden=true;}
    });
    markers.push(pin);
   }
   clusters.addLayers(markers);
  },
  reset,
  // Don't steal the viewport if someone pans before the last page arrives.
  fitPlaces(automatic=false){
   if(bounds.isValid()&&(!automatic||!moved))map.fitBounds(bounds,{padding:[38,38],maxZoom:5,animate:false});
  },
  position(){return {center:map.getCenter(),zoom:map.getZoom()};},
  restore(p){map.setView(p.center,p.zoom);},
  resize(){map.invalidateSize();},
  remove(){map.remove();}
 };
}};
