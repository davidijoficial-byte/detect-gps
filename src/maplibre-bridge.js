/* DETECT GPS — adaptador de compatibilidad Leaflet -> MapLibre.
   Mantiene las llamadas existentes de GPS, marcadores y rutas mientras
   la cartografía pasa a ser vectorial y completamente estilizable. */
(function(){
  const STYLE_URL='https://tiles.openfreemap.org/styles/dark';
  let sequence=0;
  const layers=new WeakMap();

  function customizeCartography(map){
    const style=map.getStyle();
    if(!style||!style.layers)return;
    for(const layer of style.layers){
      const id=(layer.id||'').toLowerCase();
      try{
        if(layer.type==='background') map.setPaintProperty(layer.id,'background-color','#0b1118');
        if(layer.type==='fill'){
          if(/water|ocean|lake|river/.test(id)) map.setPaintProperty(layer.id,'fill-color','#0b2638');
          else if(/building|buildings/.test(id)) map.setPaintProperty(layer.id,'fill-color','#1b2935');
          else if(/park|grass|wood|forest|landcover|landuse/.test(id)) map.setPaintProperty(layer.id,'fill-color','#14251f');
        }
        if(layer.type==='line'){
          if(/motorway|trunk/.test(id)) map.setPaintProperty(layer.id,'line-color','#00c9f2');
          else if(/primary|secondary/.test(id)) map.setPaintProperty(layer.id,'line-color','#71869a');
          else if(/minor|street|residential|service|tertiary/.test(id)) map.setPaintProperty(layer.id,'line-color','#354655');
          else if(/waterway/.test(id)) map.setPaintProperty(layer.id,'line-color','#16445e');
          else if(/boundary/.test(id)) map.setPaintProperty(layer.id,'line-color','#52616f');
        }
        if(layer.type==='symbol'){
          map.setPaintProperty(layer.id,'text-color','#dce8f1');
          map.setPaintProperty(layer.id,'text-halo-color','#0b1118');
          map.setPaintProperty(layer.id,'text-halo-width',1.25);
        }
      }catch(_){}
    }
  }

  function createMap(container,options){
    const map=new maplibregl.Map({
      container,
      style:STYLE_URL,
      center:[-5.9845,37.3891],
      zoom:12,
      attributionControl:false,
      pitch:0,
      bearing:0,
      maxPitch:60
    });
    map.addControl(new maplibregl.AttributionControl({compact:true}),'bottom-right');
    map.addControl(new maplibregl.NavigationControl({showCompass:false,showZoom:false}),'bottom-right');

    const nativeSetView=map.setView.bind(map);
    map.setView=(latlng,zoom,opts={})=>{map.flyTo({center:[latlng[1],latlng[0]],zoom:zoom||map.getZoom(),essential:true,duration:opts.animate===false?0:650});return map;};
    map.invalidateSize=()=>{map.resize();return map;};
    map.fitBounds=(bounds,opts={})=>{
      const sw=bounds[0],ne=bounds[1];
      maplibregl.Map.prototype.fitBounds.call(map,[[sw[1],sw[0]],[ne[1],ne[0]]],{padding:opts.padding||40,duration:650});
      return map;
    };
    map.removeLayer=(layer)=>{
      if(layer&&typeof layer.remove==='function')layer.remove();
      return map;
    };
    map.on('style.load',()=>customizeCartography(map));
    map.on('load',()=>customizeCartography(map));
    return map;
  }

  function makeMarker(latlng,opts={}){
    let marker;
    const icon=opts.icon||{};
    const cfg=icon.options||icon;
    const el=document.createElement('div');
    if(cfg.html)el.innerHTML=cfg.html;
    if(cfg.iconSize){el.style.width=cfg.iconSize[0]+'px';el.style.height=cfg.iconSize[1]+'px';}
    if(cfg.className)el.className=cfg.className;
    marker=new maplibregl.Marker({element:el,anchor:'center'})
      .setLngLat([latlng[1],latlng[0]]);
    return {
      addTo(map){marker.addTo(map);return this;},
      setLatLng(point){marker.setLngLat([point[1],point[0]]);return this;},
      remove(){marker.remove();return this;}
    };
  }

  function geoJSON(data,opts={}){
    const id='detect-geo-'+(++sequence);
    let attachedMap=null, markerItems=[];
    const features=data&&data.type==='FeatureCollection'?data.features:(data&&['Point','MultiPoint','LineString','MultiLineString','Polygon','MultiPolygon','GeometryCollection'].includes(data.type)?[{type:'Feature',geometry:data,properties:{}}]:[data]);
    const valid=(features||[]).filter(Boolean);
    const collection={type:'FeatureCollection',features:valid};
    return {
      addTo(map){
        attachedMap=map;
        const points=valid.filter(f=>f.geometry&&f.geometry.type==='Point');
        const shapes=valid.filter(f=>f.geometry&&f.geometry.type!=='Point');
        if(points.length){
          points.forEach(feature=>{
            const c=feature.geometry.coordinates;
            if(opts.pointToLayer){
              const marker=opts.pointToLayer(feature,[c[1],c[0]]);
              if(marker&&marker.addTo){marker.addTo(map);markerItems.push(marker);}
            }else{
              const marker=makeMarker([c[1],c[0]],{});marker.addTo(map);markerItems.push(marker);
            }
          });
        }
        if(shapes.length){
          const sourceId=id+'-source';
          map.addSource(sourceId,{type:'geojson',data:{type:'FeatureCollection',features:shapes}});
          const sample=typeof opts.style==='function'?opts.style(shapes[0]):(opts.style||{});
          const lineId=id+'-line';
          map.addLayer({id:lineId,type:'line',source:sourceId,filter:['any',['==',['geometry-type'],'LineString'],['==',['geometry-type'],'MultiLineString']],paint:{
            'line-color':sample.color||'#ff8a00','line-width':sample.weight||4,'line-opacity':sample.opacity??0.85,
            'line-dasharray':sample.dashArray?[2,2]:[1,0]
          }});
          const polygonId=id+'-polygon';
          map.addLayer({id:polygonId,type:'fill',source:sourceId,filter:['any',['==',['geometry-type'],'Polygon'],['==',['geometry-type'],'MultiPolygon']],paint:{
            'fill-color':sample.color||'#ff8a00','fill-opacity':sample.opacity??0.25
          }});
        }
        layers.set(this,{map,id,markerItems});
        return this;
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
        [state.id+'-line',state.id+'-polygon'].forEach(layerId=>{if(state.map.getLayer(layerId))state.map.removeLayer(layerId);});
        if(state.map.getSource(state.id+'-source'))state.map.removeSource(state.id+'-source');
        layers.delete(this);
      }
    };
  }

  window.L={
    map:createMap,
    tileLayer:()=>({addTo:map=>map}),
    divIcon:options=>({options}),
    marker:makeMarker,
    geoJSON
  };
})();