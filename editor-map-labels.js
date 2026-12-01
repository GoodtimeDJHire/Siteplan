// Keep the exit pictogram consistent between placed markers and their legend.
const originalEditorObjectIcon=eventObjectIcon;
eventObjectIcon=function(type){
  if(type==='bar')return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 3h14l-2 17a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1L5 3Z"/><path d="M6 8h12"/><path d="M9 11h6l-.7 7H9.7Z" fill="currentColor" stroke="none"/></svg>';
  if(type!=='fireexit')return originalEditorObjectIcon(type);
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 21H4V3h10v5M14 17v4h-4M13 12h8m-3-3 3 3-3 3"/><circle cx="9" cy="8" r="1.2" fill="currentColor" stroke="none"/><path d="m7 13 2-3 2 2m-2 0 1 3-2 3m2-3 2 2"/></svg>';
};

/* Interactive labels use the same projected corners as the saved footprints. */
function installEditorMapLabels(map, items, objects, iconFor){
  const legend=document.createElement('details');
  legend.className='editor-map-legend';
  const summary=document.createElement('summary');
  summary.textContent='Map legend';
  const entries=document.createElement('div');
  const controls=document.createElement('div');
  const toggle=(label,change)=>{
    const row=document.createElement('label');
    row.style.cssText='display:flex;gap:8px;align-items:center;padding:5px 2px';
    const input=document.createElement('input');
    input.type='checkbox';
    input.addEventListener('change',()=>change(input.checked));
    row.append(input,document.createTextNode(label));
    controls.append(row);
    return {row,input};
  };
  let preferenceKey,preferences;
  function settings(){
    const key='siteplan-labels:'+currentEventId;
    if(key!==preferenceKey){
      preferenceKey=key;
      try{preferences=JSON.parse(localStorage.getItem(key));}catch{preferences=null;}
      if(!preferences||!Array.isArray(preferences.hidden))preferences={visible:true,hidden:[]};
    }
    if(!preferences.colors||typeof preferences.colors!=='object')preferences.colors={};
    return preferences;
  }
  function store(){
    try{localStorage.setItem(preferenceKey,JSON.stringify(preferences));}catch{}
    queue();
  }
  const allLabels=toggle('Show labels',checked=>{settings().visible=checked;store();});
  const selectedLabel=toggle('Show label for selected object',checked=>{
    if(!selected?.id)return;
    const hidden=new Set(settings().hidden);
    if(checked)hidden.delete(selected.id);
    else hidden.add(selected.id);
    preferences.hidden=[...hidden];
    store();
  });
  const colourRow=document.createElement('label');
  colourRow.style.cssText='display:flex;gap:8px;align-items:center;padding:5px 2px';
  const colour=document.createElement('input');
  colour.type='color';
  const reset=document.createElement('button');
  reset.type='button';
  reset.textContent='Reset';
  const selectedIcon=()=>selected?.id&&selected.content?.querySelector('.editor-point-glyph')?selected:null;
  const defaultColour=type=>objects.find(meta=>meta[0]===type)?.[3]||'#435f66';
  const iconColour=(item,prefs)=>/^#[0-9a-f]{6}$/i.test(prefs.colors[item?.id]||'')?prefs.colors[item.id]:defaultColour(item?.type);
  colour.addEventListener('input',()=>{
    const item=selectedIcon();
    if(!item)return;
    settings().colors[item.id]=colour.value;
    store();
  });
  reset.addEventListener('click',()=>{
    const item=selectedIcon();
    if(!item)return;
    delete settings().colors[item.id];
    store();
  });
  colourRow.append(document.createTextNode('Icon colour'),colour,reset);
  controls.append(colourRow);
  legend.append(summary,controls,entries);
  map.getDiv().parentElement.append(legend);

  const overlay=new google.maps.OverlayView();
  const layer=document.createElement('div');
  layer.className='editor-map-labels';
  const measure=document.createElement('canvas').getContext('2d');
  const resize=new ResizeObserver(()=>queue());
  let frame,legendKey,projection;
  const queue=()=>{
    cancelAnimationFrame(frame);
    frame=requestAnimationFrame(render);
  };
  overlay.onAdd=()=>{
    overlay.getPanes().overlayLayer.append(layer);
    resize.observe(map.getDiv());
  };
  overlay.onRemove=()=>{resize.disconnect();cancelAnimationFrame(frame);layer.remove();legend.remove();};
  overlay.draw=()=>{
    projection=overlay.getProjection();
    queue();
  };

  function width(text,size,weight){
    measure.font=weight+' '+size+'px Arial';
    return measure.measureText(text).width;
  }

  function render(){
    if(!projection)return;
    const viewport=map.getDiv();
    if(!viewport.clientWidth||!viewport.clientHeight)return;
    const prefs=settings();
    const printing=document.body.classList.contains('siteplan-print-export');
    const liveMarkers=markers;
    allLabels.input.checked=prefs.visible;
    selectedLabel.row.hidden=!selected||(!selected.marker&&!isMapFootprint(selected));
    selectedLabel.row.style.display=selectedLabel.row.hidden?'none':'flex';
    selectedLabel.input.checked=!prefs.hidden.includes(selected?.id);
    const target=selectedIcon();
    colourRow.style.display=target?'flex':'none';
    if(target){
      colour.value=iconColour(target,prefs);
      reset.disabled=!Object.hasOwn(prefs.colors,target.id);
    }
    const records=items();
    const types=new Map();
    records.forEach((item,index)=>{
      if(item.corners||item.type==='label')return;
      const marker=liveMarkers[index];
      const shade=iconColour({...marker,type:item.type},prefs);
      types.set(item.type+':'+shade,{type:item.type,shade});
    });
    const numbered=[];
    const occupied=[];
    const fragment=document.createDocumentFragment();
    const pixel=(point,container=false)=>{
      const position=new google.maps.LatLng(point);
      return container?projection.fromLatLngToContainerPixel(position):projection.fromLatLngToDivPixel(position);
    };
    const hits=records.flatMap((item,index)=>{
      const content=liveMarkers[index]?.content;
      content?.classList.remove('editor-point-with-badge');
      if(content?.querySelector('.editor-point-glyph'))content.style.setProperty('--editor-custom-icon',iconColour(liveMarkers[index],prefs));
      if(!content||item.corners||item.type==='label')return [];
      const center=pixel(item.position);
      const size=content.getBoundingClientRect();
      if(!center||!size.width||!size.height)return [];
      return [{index,left:center.x-size.width/2,right:center.x+size.width/2,top:center.y-size.height/2,bottom:center.y+size.height/2}];
    });
    const collides=(box,other)=>box.left<other.right&&box.right>other.left&&box.top<other.bottom&&box.bottom>other.top;
    records.forEach((item,index)=>{
      if(!prefs.visible||prefs.hidden.includes(liveMarkers[index]?.id))return;
      const pointIcon=!item.corners&&item.type!=='label';
      const center=pixel(item.position),visible=pixel(item.position,true);
      if(!center||!visible)return;
      if(pointIcon){
        const content=liveMarkers[index]?.content;
        const glyph=content?.querySelector('.editor-point-glyph');
        if(!glyph)return;
        const box={left:center.x-49,right:center.x+49,top:center.y-14,bottom:center.y+14};
        if(visible.x<49||visible.y<14||visible.x>viewport.clientWidth-49||visible.y>viewport.clientHeight-14||
          occupied.some(other=>collides(box,other))||hits.some(other=>other.index!==index&&collides(box,other)))return;
        const badge=document.createElement('div');
        badge.className='editor-map-label editor-icon-badge';
        badge.style.left=center.x+'px';
        badge.style.top=center.y+'px';
        const symbol=document.createElement('span');
        symbol.className='editor-icon-badge-symbol';
        symbol.style.background=iconColour(liveMarkers[index],prefs);
        symbol.append(...[...glyph.children].map(child=>child.cloneNode(true)));
        const name=document.createElement('span');
        name.className='editor-icon-badge-name';
        name.textContent=item.name;
        badge.append(symbol,name);
        content.classList.add('editor-point-with-badge');
        fragment.append(badge);
        occupied.push(box);
        return;
      }
      const corners=item.corners?.map(point=>pixel(point));
      if(corners?.some(point=>!point))return;
      const edge=corners&&{x:corners[1].x-corners[0].x,y:corners[1].y-corners[0].y};
      const w=edge?Math.hypot(edge.x,edge.y):Infinity;
      const h=edge?Math.hypot(corners[3].x-corners[0].x,corners[3].y-corners[0].y):Infinity;
      const angle=edge?Math.atan2(edge.y,edge.x):0;
      const c=Math.abs(Math.cos(angle)),s=Math.abs(Math.sin(angle));
      const margin=Number.isFinite(w)?Math.hypot(w,h)/2:60;
      if(visible.x < -margin||visible.y < -margin||visible.x>viewport.clientWidth+margin||visible.y>viewport.clientHeight+margin)return;

      const name=item.name;
      const size=item.size||'';
      const max=item.corners?Math.min(w*.18,h*.34):item.font;
      const id=String(index+1);
      function candidate(text,font,dimension){
        const small=Math.max(9,font*.76);
        const bw=Math.max(width(text,font,700),dimension?width(dimension,small,600):0)+6;
        const bh=font*1.12+(dimension?small*1.12:0)+4;
        if(bw>w-2||bh>h-2)return null;
        const dx=(bw*c+bh*s)/2+1,dy=(bw*s+bh*c)/2+1;
        const box={left:center.x-dx,right:center.x+dx,top:center.y-dy,bottom:center.y+dy};
        if(occupied.some(other=>collides(box,other))||hits.some(other=>collides(box,other)))return null;
        return {text,font,dimension,small,box};
      }
      let label;
      for(let font=Math.floor(Math.min(max,viewport.clientWidth/2));font>=11&&!label;font--)label=candidate(name,font,size);
      if(!label&&!printing){
        label=candidate(id,11,'');
        numbered.push({id,name,size,drawn:!!label});
      }
      if(!label)return;
      occupied.push(label.box);
      const tag=document.createElement('div');
      tag.className='editor-map-label';
      tag.style.left=center.x+'px';
      tag.style.top=center.y+'px';
      tag.style.transform='translate(-50%,-50%) rotate('+angle+'rad)';
      tag.style.fontSize=label.font+'px';
      const title=document.createElement('span');
      title.textContent=label.text;
      tag.append(title);
      if(label.dimension){
        const sub=document.createElement('small');
        sub.textContent=label.dimension;
        sub.style.fontSize=label.small+'px';
        tag.append(sub);
      }
      fragment.append(tag);
    });
    layer.replaceChildren(fragment);

    const key=JSON.stringify([[...types.keys()],numbered]);
    if(key===legendKey)return;
    legendKey=key;
    entries.replaceChildren();
    const row=(symbol,label)=>{
      const line=document.createElement('div');
      line.className='editor-map-key-row';
      const text=document.createElement('span');
      text.textContent=label;
      line.append(symbol,text);
      entries.append(line);
    };
    for(const {type,shade} of types.values()){
      const meta=objects.find(item=>item[0]===type);
      const symbol=document.createElement('span');
      symbol.className='editor-map-key-icon';
      symbol.style.background=shade;
      const icon=iconFor(type);
      if(icon)symbol.innerHTML=icon;
      else symbol.textContent=meta?.[1]||'•';
      row(symbol,meta?.[2]||type);
    }
    for(const {id,name,size,drawn} of numbered){
      const symbol=document.createElement('b');
      symbol.textContent=id;
      row(symbol,[name,size,drawn?'':'Zoom in to locate'].filter(Boolean).join(' · '));
    }
    legend.hidden=false;
  }

  overlay.setMap(map);
  const printStyle=document.createElement('style');
  printStyle.textContent=`
    #plannerModule .editor-point-marker:has(.editor-point-glyph) {background:var(--editor-custom-icon,var(--marker))!important}\n    #plannerModule .editor-point-with-badge {opacity:0!important}
    #plannerModule #map .editor-icon-badge {
      box-sizing:border-box;width:98px;height:28px;display:flex;gap:4px;align-items:center;
      padding:2px 4px 2px 2px;border:1px solid #52666e;border-radius:5px;
      transform:translate(-50%,-50%);font:700 10px/1 Arial,sans-serif;background:#fff;
    }
    .editor-icon-badge-symbol {
      flex:0 0 20px;height:20px;color:#fff;border-radius:3px;display:grid;place-items:center;
    }
    .editor-icon-badge-symbol svg {width:15px;height:15px}
    .editor-icon-badge-name {min-width:0;overflow:hidden;text-overflow:ellipsis}
    body.siteplan-print-export #plannerModule #map .editor-map-labels {display:block!important}
    body.siteplan-print-export #plannerModule .editor-original-label,
    body.siteplan-print-export #plannerModule .editor-point-marker .ml,
    body.siteplan-print-export #plannerModule .editor-point-marker:has(.editor-point-glyph) .mi {display:none!important}
    body.siteplan-print-export #plannerModule .editor-point-glyph {
      display:grid;place-items:center;position:absolute;inset:0;color:white;pointer-events:none
    }
    body.siteplan-print-export #plannerModule .editor-point-glyph svg {width:68%;height:68%}
  `;
  document.head.append(printStyle);
  const onPrint=()=>{if(document.body.classList.contains('siteplan-print-export'))render();};
  window.addEventListener('beforeprint',onPrint);
  window.addEventListener('afterprint',queue);
  const printObserver=new MutationObserver(queue);
  printObserver.observe(document.body,{attributes:true,attributeFilter:['class']});
  map.getDiv().parentElement.addEventListener('click',queue,true);
  map.addListener('idle',queue);
  const detach=overlay.onRemove;
  overlay.onRemove=()=>{
    window.removeEventListener('beforeprint',onPrint);
    window.removeEventListener('afterprint',queue);
    printObserver.disconnect();
    map.getDiv().parentElement.removeEventListener('click',queue,true);
    printStyle.remove();
    detach();
  };
  return queue;
}
