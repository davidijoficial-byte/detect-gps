/* DETECT GPS — adaptador Leaflet -> MapLibre y cartografía personalizada.
   Conserva las llamadas de GPS, marcadores y rutas de la versión web. */
(function(){
  // Cartografía raster oscura de CARTO: evita la carga fragmentada del estilo vectorial
  // y mantiene una única fuente mundial de teselas y etiquetas.
  const STYLE_URL={
    version:8,
    sources:{
      'detect-base':{
        type:'raster',
        tiles:[
          'https://a.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png',
          'https://b.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png',
          'https://c.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png',
          'https://d.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png'
        ],
        tileSize:256,
        attribution:'© OpenStreetMap contributors © CARTO'
      }
    },
    layers:[{id:'detect-base-layer',type:'raster',source:'detect-base'}]
  };
  let sequence=0;
  const layers=new WeakMap();

  function has(text,words){return words.some(word=>text.includes(word));}
  function customizeCartography(map){
    const style=map.getStyle();
    if(!style||!style.layers)return;
    for(const layer of style.layers){
      const id=(layer.id||'').toLowerCase();
      const source=(layer['source-layer']||'').toLowerCase();
      const key=id+' '+source;
      try{
        if(layer.type==='background'){
          map.setPaintProperty(layer.id,'background-color','#0b1118');
          continue;
        }
        if(layer.type==='fill'){
          if(has(key,['building','buildings'])){
            map.setPaintProperty(layer.id,'fill-color','#202e3a');
            map.setPaintProperty(layer.id,'fill-outline-color','#293b49');
          }else if(has(key,['water','ocean','lake','river'])){
            map.setPaintProperty(layer.id,'fill-color','#102b3e');
          }else if(has(key,['park','grass','wood','forest','landcover','landuse','green'])){
            map.setPaintProperty(layer.id,'fill-color','#142820');
          }else if(has(key,['land','earth','background'])){
            map.setPaintProperty(layer.id,'fill-color','#0d1720');
          }
        }
        if(layer.type==='line'){
          if(has(key,['motorway','trunk','highway'])){
            map.setPaintProperty(layer.id,'line-color','#00a9ce');
          }else if(has(key,['primary'])){
            map.setPaintProperty(layer.id,'line-color','#71899d');
          }else if(has(key,['secondary','tertiary'])){
            map.setPaintProperty(layer.id,'line-color','#536b7e');
          }else if(has(key,['street','minor','residential','service','transportation'])){
            map.setPaintProperty(layer.id,'line-color','#344958');
          }else if(has(key,['waterway','river'])){
            map.setPaintProperty(layer.id,'line-color','#1a4964');
          }else if(has(key,['boundary','admin'])){
            map.setPaintProperty(layer.id,'line-color','#53616e');
          }
        }
        if(layer.type==='symbol'){
          map.setPaintProperty(layer.id,'text-color','#dce8f1');
          map.setPaintProperty(layer.id,'text-halo-color','#0b1118');
          map.setPaintProperty(layer.id,'text-halo-width',1.35);
          if(has(key,['road','transportation','street'])){
            map.setPaintProperty(layer.id,'text-color','#b8c9d7');
          }else if(has(key,['water'])){
            map.setPaintProperty(layer.id,'text-color','#8dbbd2');
          }else if(has(key,['park','landuse','landcover'])){
            map.setPaintProperty(layer.id,'text-color','#a5c4ad');
          }
        }
      }catch(error){console.debug('Capa cartográfica omitida:',layer.id,error);}
    }
  }

  function createMap(container,options){
    const map=new maplibregl.Map({
      container,style:STYLE_URL,center:[-5.9845,37.3891],zoom:12,
      attributionControl:false,pitch:0,bearing:0,maxPitch:60
    });
    map.addControl(new maplibregl.AttributionControl({compact:true}),'bottom-right');
    map.addControl(new maplibregl.NavigationControl({showCompass:false,showZoom:false}),'bottom-right');
    map.setView=(latlng,zoom,opts={})=>{map.flyTo({center:[latlng[1],latlng[0]],zoom:zoom||map.getZoom(),essential:true,duration:opts.animate===false?0:650});return map;};
    map.panTo=(latlng,opts={})=>{map.easeTo({center:[latlng[1],latlng[0]],duration:opts.animate===false?0:450,essential:true});return map;};
    map.invalidateSize=()=>{map.resize();return map;};
    map.fitBounds=(bounds,opts={})=>{
      const sw=bounds[0],ne=bounds[1];
      maplibregl.Map.prototype.fitBounds.call(map,[[sw[1],sw[0]],[ne[1],ne[0]]],{padding:opts.padding||40,duration:650});
      return map;
    };
    map.removeLayer=(layer)=>{if(layer&&typeof layer.remove==='function')layer.remove();return map;};
    map.on('style.load',()=>customizeCartography(map));
    map.on('load',()=>customizeCartography(map));
    return map;
  }

  function makeMarker(latlng,opts={}){
    const cfg=(opts.icon||{}).options||(opts.icon||{});
    const el=document.createElement('div');
    if(cfg.html)el.innerHTML=cfg.html;
    if(cfg.iconSize){el.style.width=cfg.iconSize[0]+'px';el.style.height=cfg.iconSize[1]+'px';}
    if(cfg.className)el.className=cfg.className;
    const marker=new maplibregl.Marker({element:el,anchor:'center'}).setLngLat([latlng[1],latlng[0]]);
    return {addTo(map){marker.addTo(map);return this;},setLatLng(point){marker.setLngLat([point[1],point[0]]);return this;},remove(){marker.remove();return this;}};
  }

  function geoJSON(data,opts={}){
    const id='detect-geo-'+(++sequence);
    let markerItems=[];
    const features=data&&data.type==='FeatureCollection'?data.features:(data&&['Point','MultiPoint','LineString','MultiLineString','Polygon','MultiPolygon','GeometryCollection'].includes(data.type)?[{type:'Feature',geometry:data,properties:{}}]:[data]);
    const valid=(features||[]).filter(Boolean);
    return {
      addTo(map){
        const points=valid.filter(f=>f.geometry&&f.geometry.type==='Point');
        const shapes=valid.filter(f=>f.geometry&&f.geometry.type!=='Point');
        points.forEach(feature=>{
          const c=feature.geometry.coordinates;
          const marker=opts.pointToLayer?opts.pointToLayer(feature,[c[1],c[0]]):makeMarker([c[1],c[0]],{});
          if(marker&&marker.addTo){marker.addTo(map);markerItems.push(marker);}
        });
        if(shapes.length){
          const sourceId=id+'-source';
          map.addSource(sourceId,{type:'geojson',data:{type:'FeatureCollection',features:shapes}});
          const sample=typeof opts.style==='function'?opts.style(shapes[0]):(opts.style||{});
          const lineFilter=['any',['==',['geometry-type'],'LineString'],['==',['geometry-type'],'MultiLineString']];
          // Contorno oscuro + trazo luminoso para que toda la ruta destaque sobre el mapa.
          map.addLayer({id:id+'-casing',type:'line',source:sourceId,filter:lineFilter,layout:{'line-cap':'round','line-join':'round'},paint:{'line-color':'#06121c','line-width':(sample.weight||4)+5,'line-opacity':0.92}});
          map.addLayer({id:id+'-line',type:'line',source:sourceId,filter:lineFilter,layout:{'line-cap':'round','line-join':'round'},paint:{'line-color':sample.color||'#00d9ff','line-width':sample.weight||4,'line-opacity':sample.opacity??0.95,'line-dasharray':sample.dashArray?[2,2]:[1,0]}});
          map.addLayer({id:id+'-polygon',type:'fill',source:sourceId,filter:['any',['==',['geometry-type'],'Polygon'],['==',['geometry-type'],'MultiPolygon']],paint:{'fill-color':sample.color||'#ff8a00','fill-opacity':sample.opacity??0.25}});
        }
        layers.set(this,{map,id,markerItems});return this;
      },
      getBounds(){
        const coords=[];
        const walk=g=>{if(!g)return;if(g.type==='Point')coords.push(g.coordinates);else if(g.coordinates){const scan=v=>{if(typeof v[0]==='number')coords.push(v);else v.forEach(scan);};scan(g.coordinates);}else if(g.geometries)g.geometries.forEach(walk);};
        valid.forEach(f=>walk(f.geometry));
        if(!coords.length)return [[0,0],[0,0]];
        const xs=coords.map(c=>c[0]),ys=coords.map(c=>c[1]);
        return [[Math.min(...ys),Math.min(...xs)],[Math.max(...ys),Math.max(...xs)]];
      },
      remove(){
        const state=layers.get(this);if(!state)return;
        markerItems.forEach(m=>m.remove());
        [state.id+'-line',state.id+'-casing',state.id+'-polygon'].forEach(layerId=>{if(state.map.getLayer(layerId))state.map.removeLayer(layerId);});
        if(state.map.getSource(state.id+'-source'))state.map.removeSource(state.id+'-source');
        layers.delete(this);
      }
    };
  }
  window.L={map:createMap,tileLayer:()=>({addTo:map=>map}),divIcon:options=>({options}),marker:makeMarker,geoJSON};
})();