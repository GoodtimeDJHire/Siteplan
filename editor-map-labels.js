/* Interactive labels use the same projected corners as the saved footprints. */
function installEditorMapLabels(map, items, objects, iconFor){
  const legend=document.createElement('details');
  legend.className='editor-map-legend';
  const summary=document.createElement('summary');
  summary.textContent='Map legend';
  const entries=document.createElement('div');
  legend.append(summary,entries);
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
    const records=items();
    const types=new Set(records.filter(item=>!item.corners&&item.type!=='label').map(item=>item.type));
    const numbered=[];
    const occupied=[];
    const fragment=document.createDocumentFragment();
    const pixel=(point,container=false)=>{
      const position=new google.maps.LatLng(point);
      return container?projection.fromLatLngToContainerPixel(position):projection.fromLatLngToDivPixel(position);
    };
    records.forEach((item,index)=>{
      if(!item.corners&&item.type!=='label')return;
      const center=pixel(item.position),visible=pixel(item.position,true);
      if(!center||!visible)return;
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
        if(occupied.some(other=>box.left<other.right&&box.right>other.left&&box.top<other.bottom&&box.bottom>other.top))return null;
        return {text,font,dimension,small,box};
      }
      let label;
      for(let font=Math.floor(Math.min(max,viewport.clientWidth/2));font>=11&&!label;font--)label=candidate(name,font,size);
      if(!label){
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

    const key=JSON.stringify([[...types],numbered]);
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
    for(const type of types){
      const meta=objects.find(item=>item[0]===type);
      const symbol=document.createElement('span');
      symbol.className='editor-map-key-icon';
      symbol.style.background=meta?.[3]||'#52666e';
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
    legend.hidden=entries.childElementCount===0;
  }

  overlay.setMap(map);
  map.addListener('idle',queue);
  return queue;
}
