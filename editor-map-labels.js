// Use the same bar artwork in the palette, map and legend.
const previousMapObjectIcon=eventObjectIcon;
eventObjectIcon=function(type){
  if(!['bar','beer','cocktail'].includes(type))return previousMapObjectIcon(type);
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 5h18l-9 9-9-9ZM12 14v6M8 20h8M7 9h10M16 5l3-3"/></svg>';
};

/* Interactive labels use the same projected corners as the saved footprints. */
function installEditorMapLabels(map, items, objects, iconFor=eventObjectIcon){
  const legend=document.createElement('details');
  legend.className='editor-map-legend';
  const summary=document.createElement('summary');
  summary.textContent='Map legend';
  const entries=document.createElement('div');
  const controls=document.createElement('div');
  const properties=document.createElement('div');
  properties.className='editor-icon-properties';
  const toggle=(label,change,container=controls)=>{
    const row=document.createElement('label');
    row.style.cssText='display:flex;gap:8px;align-items:center;padding:5px 2px';
    const input=document.createElement('input');
    input.type='checkbox';
    input.addEventListener('change',()=>change(input.checked));
    row.append(input,document.createTextNode(label));
    container.append(row);
    return {row,input};
  };
  let preferenceKey,preferences;
  const view={visible:true};
  function settings(){
    const key='siteplan-labels:'+currentEventId;
    if(key!==preferenceKey){
      preferenceKey=key;
      try{preferences=JSON.parse(localStorage.getItem(key));}catch{preferences=null;}
      if(!preferences||!Array.isArray(preferences.hidden))preferences={visible:true,hidden:[]};
    }
    if(!Array.isArray(preferences.labeled))preferences.labeled=[];
    if(!preferences.colors||typeof preferences.colors!=='object')preferences.colors={};
    return preferences;
  }
  const allLabels=toggle('Show labels',checked=>{view.visible=checked;queue();});
  const selectedLabel=toggle('Show label for selected object',checked=>{
    if(!selected?.id)return;
    selected.showMapLabel=checked;
    if(checked)view.visible=true;
    autoSave();
    queue();
  },properties);
  const colourRow=document.createElement('label');
  colourRow.style.cssText='display:flex;gap:8px;align-items:center;padding:5px 2px';
  const colour=document.createElement('input');
  colour.type='color';
  const reset=document.createElement('button');
  reset.type='button';
  reset.textContent='Reset';
  const hasIcon=item=>!!(item?.marker&&item.type!=='label'&&item.content?.querySelector('.mi'));
  const selectedIcon=()=>selected?.id&&hasIcon(selected)?selected:null;
  const preservesGeometry=type=>['toilet','portabletoilet','table','barleaner'].includes(type);
  const labelEnabled=(item,prefs)=>{
    if(!item)return false;
    if(typeof item.showMapLabel==='boolean')return item.showMapLabel;
    if(isMapFootprint(item))return !prefs.hidden.includes(item.id);
    return !prefs.hidden.includes(item.id)&&(!hasIcon(item)||prefs.labeled.includes(item.id));
  };
  const defaultColour=type=>objects.find(meta=>meta[0]===type)?.[3]||'#435f66';
  const savedColour=(item,prefs)=>item?.mapIconColour===undefined?prefs.colors[item?.id]:item.mapIconColour;
  const iconColour=(item,prefs)=>{
    const value=savedColour(item,prefs);
    return /^#[0-9a-f]{6}$/i.test(value||'')?value:defaultColour(item?.type);
  };
  colour.addEventListener('change',()=>{
    const item=selectedIcon();
    if(!item)return;
    item.mapIconColour=colour.value;
    autoSave();
    queue();
  });
  reset.addEventListener('click',()=>{
    const item=selectedIcon();
    if(!item)return;
    item.mapIconColour=null;
    autoSave();
    queue();
  });
  colourRow.append(document.createTextNode('Icon colour'),colour,reset);
  properties.append(colourRow);
  const viewNote=document.createElement('small');
  viewNote.textContent='Map legend currently hides editor labels.';
  properties.append(viewNote);
  properties.hidden=true;
  document.getElementById('selectionCard')?.append(properties);
  legend.append(summary,controls,entries);
  map.getDiv().parentElement.append(legend);
  const printLegend=document.createElement('section');
  printLegend.className='editor-print-label-key';
  printLegend.hidden=true;
  map.getDiv().append(printLegend);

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
    // Float pane is above the polygon and marker panes. Labels still pass clicks through.
    overlay.getPanes().floatPane.append(layer);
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
    allLabels.input.checked=view.visible;
    selectedLabel.row.hidden=!selected||(!selected.marker&&!isMapFootprint(selected));
    selectedLabel.row.style.display=selectedLabel.row.hidden?'none':'flex';
    selectedLabel.input.checked=labelEnabled(selected,prefs);
    viewNote.hidden=view.visible||!selectedLabel.input.checked;
    properties.hidden=selectedLabel.row.hidden;
    const target=selectedIcon();
    colourRow.style.display=target?'flex':'none';
    if(target){
      colour.value=iconColour(target,prefs);
      reset.disabled=!savedColour(target,prefs);
    }
    const records=items();
    const types=new Map();
    records.forEach((item,index)=>{
      if(item.corners||item.type==='label')return;
      const marker=liveMarkers[index];
      const shade=iconColour({...marker,type:item.type},prefs);
      types.set(item.type+':'+shade,{type:item.type,shade});
    });
    const overflowLabels=[];
    const occupied=[];
    const fragment=document.createDocumentFragment();
    printLegend.hidden=true;
    if(printing&&records.length){
      const projected=pixelOrigin(records[0].position);
      if(projected){
        const eligible=liveMarkers.filter(item=>labelEnabled(item,prefs)).length;
        const columns=Math.max(1,Math.ceil(eligible/34));
        const w=Math.min(viewport.clientWidth*.46,columns*155);
        const h=28+Math.min(34,Math.ceil(eligible/columns))*15;
        const left=viewport.clientWidth-w-12,top=12;
        printLegend.style.width=w+'px';
        printLegend.style.setProperty('--editor-print-key-columns',String(columns));
        occupied.push({left:left+projected.x,right:left+w+projected.x,top:top+projected.y,bottom:top+h+projected.y});
      }
    }
    function pixelOrigin(position){
      const a=pixel(position),b=pixel(position,true);
      return a&&b?{x:a.x-b.x,y:a.y-b.y}:null;
    }
    function pixel(point,container=false){
      const position=new google.maps.LatLng(point);
      return container?projection.fromLatLngToContainerPixel(position):projection.fromLatLngToDivPixel(position);
    }
    const hits=records.flatMap((item,index)=>{
      const content=liveMarkers[index]?.content;
      content?.classList.remove('editor-point-with-badge');
      if(hasIcon(liveMarkers[index])){
        content.style.setProperty('--editor-custom-icon',iconColour(liveMarkers[index],prefs));
        content.classList.toggle('editor-custom-geometry-colour',preservesGeometry(item.type)&&!!savedColour(liveMarkers[index],prefs));
      }
      if(!content||item.corners||item.type==='label')return [];
      const center=pixel(item.position);
      const size=content.getBoundingClientRect();
      if(!center||!size.width||!size.height)return [];
      return [{index,left:center.x-size.width/2,right:center.x+size.width/2,top:center.y-size.height/2,bottom:center.y+size.height/2}];
    });
    const collides=(box,other)=>box.left<other.right&&box.right>other.left&&box.top<other.bottom&&box.bottom>other.top;
    const order=records.map((item,index)=>({item,index})).sort((a,b)=>Number(!!b.item.corners)-Number(!!a.item.corners));
    order.forEach(({item,index})=>{
      if((!view.visible&&!printing)||!labelEnabled(liveMarkers[index],prefs))return;
      const pointIcon=!item.corners&&item.type!=='label';
      const center=pixel(item.position),visible=pixel(item.position,true);
      if(!center||!visible)return;
      if(pointIcon){
        const content=liveMarkers[index]?.content;
        const glyph=content?.querySelector('.editor-point-glyph')||content?.querySelector('.mi');
        if(!glyph)return;
        const geometry=preservesGeometry(item.type);
        const hit=geometry?hits.find(other=>other.index===index):null;
        if(geometry&&(!hit||hit.right-hit.left<25||hit.bottom-hit.top<16))return;
        const badgeWidth=geometry?Math.min(98,hit.right-hit.left):Math.min(176,Math.max(70,width(item.name,11,700)+37));
        const halfHeight=geometry?8:14;
        // The symbol's centre remains on the marker even when the name extends to the left.
        const offsets=geometry?[-badgeWidth/2]:[-14,14-badgeWidth];
        const placements=offsets.map((offset,i)=>({
          offset,reverse:i===1,left:center.x+offset,right:center.x+offset+badgeWidth,
          top:center.y-halfHeight,bottom:center.y+halfHeight
        }));
        let box=placements.find(other=>visible.x+other.offset>=0&&visible.y>=halfHeight&&
          visible.x+other.offset+badgeWidth<=viewport.clientWidth&&visible.y+halfHeight<=viewport.clientHeight&&
          !occupied.some(taken=>collides(other,taken))&&!hits.some(taken=>taken.index!==index&&collides(other,taken)));
        if(!box&&!printing&&visible.x>=0&&visible.x<=viewport.clientWidth&&visible.y>=0&&visible.y<=viewport.clientHeight){
          box=placements[0];
        }
        if(!box){
          if(visible.x>=0&&visible.x<=viewport.clientWidth&&visible.y>=0&&visible.y<=viewport.clientHeight)overflowLabels.push({name:item.name,size:''});
          return;
        }
        const badge=document.createElement('div');
        badge.className='editor-map-label editor-icon-badge'+(geometry?' editor-geometry-label':'');
        badge.style.width=badgeWidth+'px';
        badge.style.left=box.left+'px';
        badge.style.transform='translateY(-50%)';
        if(box.reverse)badge.style.flexDirection='row-reverse';
        badge.style.top=center.y+'px';
        const symbol=document.createElement('span');
        symbol.className='editor-icon-badge-symbol';
        symbol.style.background=iconColour(liveMarkers[index],prefs);
        symbol.append(...[...glyph.childNodes].map(child=>child.cloneNode(true)));
        const name=document.createElement('span');
        name.className='editor-icon-badge-name';
        name.textContent=item.name;
        if(geometry)badge.append(name);
        else{
          badge.append(symbol,name);
          content.classList.add('editor-point-with-badge');
        }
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
      const max=item.corners?Math.min(w*.18,h*.34):(!printing&&item.type==='label'?markerIconSize(liveMarkers[index]?.iconSize??11):item.font);
      const words=name.trim().split(/\s+/);
      let nameLines=[name];
      if(words.length>1){
        let bestWidth=Infinity;
        for(let i=1;i<words.length;i++){
          const first=words.slice(0,i).join(' '),second=words.slice(i).join(' ');
          const splitWidth=Math.max(width(first,11,700),width(second,11,700));
          if(splitWidth<bestWidth){bestWidth=splitWidth;nameLines=[first,second];}
        }
      }
      function candidate(lines,font,dimension,x=center.x,y=center.y,inside=true){
        const small=Math.max(9,font*.76);
        const bw=Math.max(...lines.map(text=>width(text,font,700)),dimension?width(dimension,small,600):0)+6;
        const bh=(lines.length*font+(dimension?small:0))*1.12+4;
        if(inside&&(bw>w-2||bh>h-2))return null;
        const dx=inside?(bw*c+bh*s)/2+1:bw/2+1;
        const dy=inside?(bw*s+bh*c)/2+1:bh/2+1;
        const box={left:x-dx,right:x+dx,top:y-dy,bottom:y+dy};
        const viewX=visible.x+x-center.x,viewY=visible.y+y-center.y;
        if(viewX-dx<0||viewY-dy<0||viewX+dx>viewport.clientWidth||viewY+dy>viewport.clientHeight)return null;
        if(occupied.some(other=>collides(box,other))||hits.some(other=>collides(box,other)))return null;
        return {lines,font,dimension,small,box,x,y,inside};
      }
      let label;
      for(let font=Math.floor(Math.min(max,viewport.clientWidth/2));font>=11&&!label;font--){
        label=candidate([name],font,size)||candidate(nameLines,font,size);
      }
      if(!label&&item.corners){
        const rx=(w*c+h*s)/2,ry=(w*s+h*c)/2;
        for(const lines of [nameLines,[name]]){
          const halfW=(Math.max(...lines.map(text=>width(text,11,700)),width(size,9,600))+6)/2;
          const halfH=(lines.length*11+(size?9:0))*1.12/2+2;
          const positions=[[0,-ry-halfH-5],[0,ry+halfH+5],[rx+halfW+5,0],[-rx-halfW-5,0]];
          for(const [dx,dy] of positions){
            label=candidate(lines,11,size,center.x+dx,center.y+dy,false);
            if(label)break;
          }
          if(label)break;
        }
      }
      // Keep enabled text visible in the editor even when no collision-free placement fits.
      if(!label&&!printing&&visible.x>=0&&visible.x<=viewport.clientWidth&&visible.y>=0&&visible.y<=viewport.clientHeight){
        const font=item.type==='label'?markerIconSize(liveMarkers[index]?.iconSize??11):11,small=9;
        const bw=Math.max(width(name,font,700),width(size,small,600))+6;
        const bh=(font+(size?small:0))*1.12+4;
        label={lines:[name],font,dimension:size,small,x:center.x,y:center.y,inside:true,box:{left:center.x-bw/2,right:center.x+bw/2,top:center.y-bh/2,bottom:center.y+bh/2}};
      }
      if(!label){overflowLabels.push({name,size});return;}
      occupied.push(label.box);
      if(!label.inside){
        const leader=document.createElement('span');
        leader.className='editor-label-leader';
        leader.style.left=center.x+'px';
        leader.style.top=center.y+'px';
        leader.style.width=Math.hypot(label.x-center.x,label.y-center.y)+'px';
        leader.style.transform='rotate('+Math.atan2(label.y-center.y,label.x-center.x)+'rad)';
        fragment.append(leader);
      }
      const tag=document.createElement('div');
      tag.className='editor-map-label';
      tag.style.left=label.x+'px';
      tag.style.top=label.y+'px';
      tag.style.transform='translate(-50%,-50%) rotate('+(label.inside?angle:0)+'rad)';
      tag.style.fontSize=label.font+'px';
      for(const text of label.lines){
        const title=document.createElement('span');
        title.textContent=text;
        tag.append(title);
      }
      if(label.dimension){
        const sub=document.createElement('small');
        sub.textContent=label.dimension;
        sub.style.fontSize=label.small+'px';
        tag.append(sub);
      }
      fragment.append(tag);
    });
    layer.replaceChildren(fragment);
    if(printing&&overflowLabels.length){
      const keyTitle=document.createElement('strong');
      keyTitle.textContent='Additional map labels';
      const rows=document.createElement('div');
      for(const {name,size} of overflowLabels){
        const line=document.createElement('div');
        line.textContent=[name,size].filter(Boolean).join(' · ');
        rows.append(line);
      }
      printLegend.replaceChildren(keyTitle,rows);
      printLegend.hidden=false;
    }

    const key=JSON.stringify([[...types.keys()],overflowLabels]);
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
      const artwork=preservesGeometry(type)?null:iconFor(type);
      if(artwork)symbol.innerHTML=artwork;
      else symbol.textContent=meta?.[1]||'•';
      row(symbol,meta?.[2]||type);
    }
    for(const {id,name,size,drawn} of overflowLabels){
      const symbol=document.createElement('span');
      symbol.textContent='•';
      row(symbol,[name,size].filter(Boolean).join(' · '));
    }
    legend.hidden=false;
  }

  overlay.setMap(map);
  const printStyle=document.createElement('style');
  printStyle.textContent=`
    #plannerModule .editor-print-label-key {display:none}
    body.siteplan-print-export #plannerModule .editor-print-label-key:not([hidden]) {
      display:block;box-sizing:border-box;position:absolute;right:12px;top:12px;z-index:75;
      color:#172732;background:#fff;padding:5px 7px;border:1px solid #52666e;border-radius:4px;
      font:10px/15px Arial,sans-serif;pointer-events:none
    }
    .editor-print-label-key>div {column-count:var(--editor-print-key-columns,1);column-gap:8px}
    .editor-print-label-key>div>div {break-inside:avoid}
    .editor-label-leader {
      position:absolute;height:1px;background:#fff;box-shadow:0 0 1px #192c34;
      transform-origin:left center;pointer-events:none
    }
    #plannerModule .editor-icon-properties {padding:8px 0;border-top:1px solid #d4dce5;margin-top:8px}
    #plannerModule .editor-icon-properties input[type=color] {width:44px;height:28px;cursor:pointer}
    body #plannerModule .editor-point-marker:has(.editor-point-glyph) .mi {display:none!important}
    body #plannerModule .editor-point-marker .editor-point-glyph {
      display:grid!important;place-items:center;position:absolute;inset:0;
      color:#fff!important;pointer-events:none
    }
    body #plannerModule .editor-point-marker .editor-point-glyph svg {width:68%;height:68%}
    #plannerModule .editor-map-labels,#plannerModule .editor-map-label {pointer-events:none!important}
    body #plannerModule .editor-point-marker:not(.site-text-label,.portaloo-marker,.table-marker,.barleaner-marker) {background:var(--editor-custom-icon,var(--marker))!important}
        body #plannerModule .editor-point-marker:not(.site-text-label,.portaloo-marker,.table-marker,.barleaner-marker) .mi {color:#fff!important}
    #plannerModule .editor-point-with-badge {opacity:0!important}
    #plannerModule #map .editor-icon-badge {
      box-sizing:border-box;width:98px;height:28px;display:flex;gap:4px;align-items:center;
      padding:2px;border:1px solid #52666e;border-radius:14px;
      transform:translate(-50%,-50%);font:700 11px/1 Arial,sans-serif;background:#fff;
    }
    #plannerModule #map .editor-geometry-label {height:16px;justify-content:center}
    #plannerModule .editor-custom-geometry-colour .mi {filter:drop-shadow(0 0 2px var(--editor-custom-icon)) drop-shadow(0 0 1px var(--editor-custom-icon))}
    .editor-icon-badge-symbol {
      flex:0 0 22px;height:22px;color:#fff!important;border-radius:50%;display:grid;place-items:center;
    }
    .editor-icon-badge-symbol svg {width:15px;height:15px}
    .editor-icon-badge-name {min-width:0;overflow:hidden;text-overflow:ellipsis;padding-inline:2px}
    body.siteplan-print-export #plannerModule #map .editor-map-labels {display:block!important}
    body.siteplan-print-export #plannerModule .editor-original-label,
    body.siteplan-print-export #plannerModule .editor-point-marker .ml {display:none!important}
  `;
  document.head.append(printStyle);
  const onPrint=()=>{if(document.body.classList.contains('siteplan-print-export'))render();};
  window.addEventListener('beforeprint',onPrint);
  window.addEventListener('afterprint',queue);
  const printObserver=new MutationObserver(queue);
  printObserver.observe(document.body,{attributes:true,attributeFilter:['class']});
  map.getDiv().parentElement.addEventListener('click',queue,true);
  map.addListener('idle',queue);
  const drawInspector=window.refreshInspector;
  if(typeof drawInspector==='function'){
    window.refreshInspector=function(){
      const result=drawInspector.apply(this,arguments);
      queue();
      return result;
    };
  }
  const detach=overlay.onRemove;
  overlay.onRemove=()=>{
    window.removeEventListener('beforeprint',onPrint);
    window.removeEventListener('afterprint',queue);
    printObserver.disconnect();
    map.getDiv().parentElement.removeEventListener('click',queue,true);
    printStyle.remove();
    properties.remove();
    printLegend.remove();
    detach();
  };
  return queue;
}
