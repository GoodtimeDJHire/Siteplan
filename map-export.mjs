import {
  categories, presets, categoryFor, world, coordinate, unwrap, extent, fitFrame,
  clamp, inside, visibleAnchor, labelPlacement, overlapsAny
} from './map-export-layout.mjs';

const SVG_NS='http://www.w3.org/2000/svg';
const roadmapStyle=[
  {elementType:'geometry',stylers:[{color:'#edeae1'}]},
  {elementType:'labels.icon',stylers:[{visibility:'off'}]},
  {elementType:'labels.text.fill',stylers:[{color:'#536169'}]},
  {elementType:'labels.text.stroke',stylers:[{color:'#faf8f1'}]},
  {featureType:'poi.business',stylers:[{visibility:'off'}]},
  {featureType:'poi.park',elementType:'geometry',stylers:[{color:'#dce6d4'}]},
  {featureType:'landscape.man_made',elementType:'geometry.fill',stylers:[{color:'#e1dbce'}]},
  {featureType:'road',elementType:'geometry',stylers:[{color:'#fffdf8'}]},
  {featureType:'road',elementType:'geometry.stroke',stylers:[{color:'#d4cdc0'}]},
  {featureType:'road.highway',elementType:'geometry',stylers:[{color:'#f6e8c9'}]},
  {featureType:'water',elementType:'geometry',stylers:[{color:'#c7dde2'}]}
];

const svg=(tag,attrs={},content)=>{
  const node=document.createElementNS(SVG_NS,tag);
  Object.entries(attrs).forEach(([name,value])=>{if(value!=null)node.setAttribute(name,value);});
  if(content!==undefined)node.textContent=content;
  return node;
};

function element(tag,className,content){
  const node=document.createElement(tag);
  node.className=className;
  if(content!==undefined)node.textContent=content;
  return node;
}

const controls=`
  <div class="mx-head"><h2 id="mx-title">Export Map</h2><button type="button" data-action="print" class="mx-primary" disabled>Print / Save PDF</button><button type="button" data-action="close">Close</button></div>
  <div class="mx-body">
    <form class="mx-controls">
      <fieldset><legend>Map</legend>
        <label>Map style<select name="mode"><option value="satellite">Detailed Satellite Map</option><option value="roadmap">Simplified Illustrated Map</option></select></label>
        <label>Export area<select name="area"><option value="full">Full site</option><option value="view">Current view</option><option value="custom">Custom boundary</option></select></label>
        <button type="button" data-action="boundary" hidden>Draw boundary on preview</button>
        <label>Background opacity<input name="opacity" type="range" min="0" max="100" value="100"></label>
        <label data-brightness>Satellite brightness<input name="brightness" type="range" min="50" max="140" value="100"></label>
        <label>Map zoom<input name="zoom" type="range" min="50" max="200" value="100"></label>
        <label>Horizontal framing<input name="panX" type="range" min="-50" max="50" value="0"></label>
        <label>Vertical framing<input name="panY" type="range" min="-50" max="50" value="0"></label>
      </fieldset>
      <fieldset><legend>Page</legend>
        <label>Title<input name="title" maxlength="95"></label>
        <label>Subtitle<input name="subtitle" maxlength="140"></label>
        <label>Orientation<select name="orientation"><option value="landscape">A3 landscape</option><option value="portrait">A3 portrait</option></select></label>
        <label>Legend<select name="legend"><option value="right">Right</option><option value="bottom">Bottom</option><option value="page">Separate page</option><option value="off">Hide when possible</option></select></label>
      </fieldset>
      <fieldset><legend>Symbols &amp; labels</legend>
        <label>Icon size<input name="iconSize" type="range" min="16" max="42" value="24"></label>
        <label>Label size<input name="labelSize" type="range" min="13" max="25" value="16"></label>
        <label>Label style<select name="labelStyle"><option value="direct">Direct labels</option><option value="numbered">Numbered markers</option></select></label>
        <label>Positioning<select name="positioning"><option value="automatic">Automatic</option><option value="manual">Manual</option></select></label>
        <p class="mx-hint" data-manual hidden>Drag labels on the map, or focus a label and use the arrow keys.</p>
        <button type="button" data-action="reset-labels" hidden>Reset label positions</button>
      </fieldset>
      <fieldset><legend>Layers</legend>
        <label>Preset<select name="preset"></select></label>
        <div class="mx-layers"></div>
      </fieldset>
    </form>
    <div class="mx-review">
      <div class="mx-status" role="status" aria-live="polite"></div>
      <div class="mx-preview" aria-label="Print preview"><div class="mx-preview-sheets"></div></div>
    </div>
  </div>`;

function buildSheet(){
  const sheet=element('section','mx-sheet');
  const heading=element('div','mx-sheet-heading');
  const title=element('h3',''),subtitle=element('p','');
  heading.append(title,subtitle);
  const content=element('div','mx-sheet-grid');
  const viewport=element('div','mx-viewport');
  const background=element('div','mx-basemap');
  const filter=element('div','mx-filter');
  const overlay=svg('svg',{class:'mx-overlay'});
  const boundary=svg('svg',{class:'mx-boundary',hidden:''});
  const legend=element('aside','mx-legend');
  viewport.append(background,filter,overlay,boundary);
  content.append(viewport,legend);
  sheet.append(heading,content);
  return {sheet,title,subtitle,viewport,background,filter,overlay,boundary,legend};
}

function legendEntries(visible,numbered,showCategories){
  const used=new Map();
  visible.forEach(item=>{
    if(showCategories)used.set(item.group,categories[item.group]);
  });
  return [
    ...[...used.values()].map(({label,color})=>({badge:'',color,label})),
    ...numbered.map(({item,label,badge})=>({badge,color:item.color,label}))
  ];
}

function legendRow(entry){
  const node=element('div','mx-legend-row');
  const key=element('span','mx-key',entry.badge);
  key.style.backgroundColor=entry.color;
  node.append(key,element('span','',entry.label));
  return node;
}

function line(from,to,color,width=2.5){
  return svg('line',{x1:from.x,y1:from.y,x2:to.x,y2:to.y,stroke:color,'stroke-width':width,'stroke-linecap':'round'});
}

function drawGeometry(items,layer){
  items.filter(item=>item.path).sort((a,b)=>Number(b.closed)-Number(a.closed)).forEach(item=>{
    const tag=item.closed?'polygon':'polyline';
    const attrs={points:item.path.map(p=>p.x+','+p.y).join(' '),'stroke-linejoin':'round','stroke-linecap':'round'};
    layer.append(svg(tag,{...attrs,stroke:'#fff','stroke-width':item.closed?4:6,fill:'none','stroke-opacity':.8}));
    layer.append(svg(tag,{...attrs,stroke:item.pathColor,'stroke-width':item.closed?2:3.5,
      fill:item.closed?item.fillColor:'none','fill-opacity':item.fillOpacity,
      'stroke-dasharray':item.fence==='crowd'?'8 4':item.fence==='high'?'3 4':null
    }));
    if(item.type==='route'){
      item.path.slice(1).forEach((b,i)=>{
        const a=item.path[i],length=Math.hypot(b.x-a.x,b.y-a.y);
        if(length<28)return;
        const angle=Math.atan2(b.y-a.y,b.x-a.x)*180/Math.PI;
        layer.append(svg('path',{d:'M-7 -5 L1 0 L-7 5',fill:'none',stroke:item.pathColor,'stroke-width':3,
          transform:`translate(${(a.x+b.x)/2} ${(a.y+b.y)/2}) rotate(${angle})`}));
      });
    }
  });
}

function wrappedLines(text,maxWidth,ctx){
  const rows=[];
  let row='';
  for(const word of text.split(/\s+/)){
    const combined=row?row+' '+word:word;
    if(ctx.measureText(combined).width<=maxWidth){row=combined;continue;}
    if(row)rows.push(row);
    row='';
    for(const char of word){
      if(ctx.measureText(row+char).width>maxWidth){rows.push(row);row='';}
      row+=char;
    }
  }
  if(row)rows.push(row);
  return rows;
}

function symbolBounds(p,size){
  return {x:p.x-size/2,y:p.y-size/2,w:size,h:size};
}

function drawSymbol(item,p,size,layer){
  const rect=symbolBounds(p,size);
  layer.append(svg('rect',{x:rect.x,y:rect.y,width:size,height:size,rx:Math.max(3,size/5),fill:item.color,stroke:'#fff','stroke-width':1.5}));
  if(item.icon){
    const art=new DOMParser().parseFromString(item.icon.includes('xmlns=')?item.icon:item.icon.replace('<svg ','<svg xmlns="'+SVG_NS+'" '),'image/svg+xml').documentElement;
    if(art.localName==='svg'){
      const pad=size*.16;
      Object.entries({x:rect.x+pad,y:rect.y+pad,width:size-pad*2,height:size-pad*2,color:'#fff',
        transform:`rotate(${item.rotation||0} ${p.x} ${p.y})`}).forEach(([key,value])=>art.setAttribute(key,value));
      layer.append(art);
      return;
    }
  }
  layer.append(svg('text',{x:p.x,y:p.y,'text-anchor':'middle','dominant-baseline':'central',fill:'#fff','font-size':size*.39},Array.from(item.symbol||'•').slice(0,3).join('')));
}

function drawLabel(item,rect,rows,font,layers,manual,badge=false){
  const {leader,labels}=layers;
  const p=item.anchor;
  const end={x:clamp(p.x,rect.x,rect.x+rect.w),y:clamp(p.y,rect.y,rect.y+rect.h)};
  if(Math.hypot(p.x-end.x,p.y-end.y)>4){
    leader.append(line(p,end,'#fff',4.5),line(p,end,item.color,2));
  }
  const group=svg('g',manual?{'data-label':item.id,tabindex:0,'aria-label':'Move '+item.name}:{});
  group.append(svg('rect',{x:rect.x,y:rect.y,width:rect.w,height:rect.h,rx:badge?rect.h/2:5,
    fill:badge?item.color:'#fff',stroke:badge?'#fff':item.color,'stroke-width':1.5}));
  rows.forEach((row,i)=>group.append(svg('text',{
    x:badge?rect.x+rect.w/2:rect.x+7,y:rect.y+(badge?rect.h/2:7+font*.6+i*font*1.2),
    'text-anchor':badge?'middle':'start','dominant-baseline':'central',fill:badge?'#fff':'#142533',
    'font-size':font,'font-weight':badge?700:600
  },row)));
  labels.append(group);
}

function annotate(items,overlay,bounds,settings,manualPositions,printWidth,printHeight){
  const layers={leader:svg('g'),symbols:svg('g'),labels:svg('g')};
  overlay.append(layers.leader,layers.symbols,layers.labels);
  const occupied=[],numbered=[],deferred=[];
  const manual=settings.positioning==='manual';
  const forceNumbers=settings.labelStyle==='numbered';
  const {iconSize,labelSize}=settings;
  const ctx=document.createElement('canvas').getContext('2d');
  ctx.font='600 '+labelSize+'px Arial';
  const safe={x:bounds.x+5,y:bounds.y+5,w:bounds.w-10,h:bounds.h-10};
  const points=items.filter(item=>!item.path&&item.type!=='label');
  const anchorDots=points.map(item=>symbolBounds(item.anchor,6));
  const ordered=[...items].sort((a,b)=>Number(manual&&manualPositions.has(b.id))-Number(manual&&manualPositions.has(a.id)));
  const noIcon=new Set();

  if(!forceNumbers){
    points.forEach((item,index)=>{
      const rect=symbolBounds(item.anchor,iconSize);
      if(overlapsAny(rect,occupied)||overlapsAny(rect,anchorDots.filter((_,i)=>i!==index))||
        !inside(rect,safe)||!inside({x:rect.x+rect.w,y:rect.y+rect.h},safe)){
        noIcon.add(item.id);
        return;
      }
      occupied.push(rect);
      drawSymbol(item,item.anchor,iconSize,layers.symbols);
    });
  }
  const linked=forceNumbers?items:items.filter(item=>noIcon.has(item.id));
  linked.forEach(item=>{
    occupied.push(symbolBounds(item.anchor,6));
    layers.symbols.append(svg('circle',{cx:item.anchor.x,cy:item.anchor.y,r:3,fill:item.color,stroke:'#fff','stroke-width':1.2}));
  });

  const labelOf=item=>[item.name,item.detail,settings.measurements&&item.measurement].filter(Boolean).join(' · ');
  const position=(item,w,h,maxRadius)=>{
    const saved=manual&&manualPositions.get(item.id);
    if(saved)return {
      x:clamp(saved.x*printWidth-w/2,safe.x,safe.x+Math.max(0,safe.w-w)),
      y:clamp(saved.y*printHeight-h/2,safe.y,safe.y+Math.max(0,safe.h-h)),w,h
    };
    return labelPlacement(item.anchor,w,h,occupied,safe,maxRadius);
  };

  ordered.forEach(item=>{
    const label=labelOf(item);
    if(forceNumbers||noIcon.has(item.id)){deferred.push({item,label});return;}
    const rows=wrappedLines(label,Math.min(245,safe.w-14),ctx);
    const w=Math.max(...rows.map(row=>ctx.measureText(row).width))+14;
    const h=rows.length*labelSize*1.2+12;
    const rect=h<safe.h?position(item,w,h):null;
    if(!rect){deferred.push({item,label});return;}
    occupied.push(rect);
    drawLabel(item,rect,rows,labelSize,layers,manual);
  });

  deferred.forEach(({item,label})=>{
    const number=String(numbered.length+1);
    const h=Math.max(20,labelSize+6),w=Math.max(h,number.length*labelSize*.68+12);
    const rect=position(item,w,h,Math.max(safe.w,safe.h));
    if(rect){
      occupied.push(rect);
      if(!linked.includes(item)&&!points.includes(item)){
        layers.symbols.append(svg('circle',{cx:item.anchor.x,cy:item.anchor.y,r:3,fill:item.color,stroke:'#fff','stroke-width':1.2}));
      }
      drawLabel(item,rect,[number],labelSize,layers,manual,true);
    }else{
      // Keep the coordinate visible and index it with a grid reference if no badge can fit.
      layers.symbols.append(svg('circle',{cx:item.anchor.x,cy:item.anchor.y,r:3,fill:item.color,stroke:'#fff','stroke-width':1.2}));
      const column=String.fromCharCode(65+clamp(Math.floor(item.anchor.x/printWidth*8),0,7));
      const row=1+clamp(Math.floor(item.anchor.y/printHeight*6),0,5);
      numbered.push({item,label,badge:column+row,grid:true});
      return;
    }
    numbered.push({item,label,badge:number});
  });
  return numbered;
}

function drawMapReference(overlay,frame,width,height){
  const lat=coordinate(frame.center).lat*Math.PI/180;
  const metresPerPixel=40075016.69*Math.cos(lat)/frame.scale;
  const target=metresPerPixel*130;
  const order=10**Math.floor(Math.log10(target));
  const metres=[5,2,1].map(n=>n*order).find(value=>value<=target)||order;
  const length=metres/metresPerPixel;
  const y=height-32,x=width-20-length;
  const marker=svg('g',{'aria-label':'North and map scale'});
  marker.append(svg('rect',{x:x-10,y:y-54,width:length+20,height:64,rx:5,fill:'#fff','fill-opacity':.95}));
  marker.append(svg('path',{
    d:`M${width-35} ${y-25} l6 -14 l6 14 l-6 -3 Z`,fill:'#20353c'
  }));
  marker.append(svg('text',{x:width-43,y:y-28,'text-anchor':'end','font-size':14,'font-weight':700,fill:'#20353c'},'N'));
  marker.append(line({x,y},{x:x+length,y},'#20353c'));
  [x,x+length].forEach(tick=>marker.append(line({x:tick,y:y-4},{x:tick,y:y+4},'#20353c')));
  marker.append(svg('text',{x:x+length/2,y:y-8,'text-anchor':'middle','font-size':14,'font-weight':700,fill:'#20353c'},metres>=1000?(metres/1000)+' km':Number(metres.toPrecision(2))+' m'));
  overlay.append(marker);
}

function drawGrid(overlay,width,height){
  const grid=svg('g',{class:'mx-grid'});
  for(let i=0;i<8;i++){
    const x=i*width/8;
    if(i)grid.append(line({x,y:0},{x,y:height},'#fff',1));
    grid.append(svg('text',{x:x+width/16,y:18,'text-anchor':'middle'},String.fromCharCode(65+i)));
  }
  for(let i=0;i<6;i++){
    const y=i*height/6;
    if(i)grid.append(line({x:0,y},{x:width,y},'#fff',1));
    grid.append(svg('text',{x:12,y:y+height/12},i+1));
  }
  overlay.prepend(grid);
}

function validPoint(point){
  return point&&Number.isFinite(point.lat)&&Number.isFinite(point.lng);
}

export function openMapExport({title,features,view,maps}){
  if(document.querySelector('.mx-dialog[open]'))return;
  const dialog=element('dialog','mx-dialog');
  dialog.setAttribute('aria-labelledby','mx-title');
  dialog.innerHTML=controls;
  document.body.append(dialog);
  const form=dialog.querySelector('form');
  const fields=form.elements;
  const preview=dialog.querySelector('.mx-preview');
  const sheets=dialog.querySelector('.mx-preview-sheets');
  const status=dialog.querySelector('.mx-status');
  const findAction=name=>dialog.querySelector('[data-action="'+name+'"]');
  const print=findAction('print');
  const page=buildSheet();
  sheets.append(page.sheet);
  fields.title.value=title||'Site plan';
  ['Custom layers',...Object.keys(presets)].forEach(preset=>fields.preset.add(new Option(preset,preset)));
  fields.preset.value='Full Site Plan';
  const layerInputs=new Map();
  Object.entries(categories).forEach(([key,group])=>{
    const label=element('label','');
    const input=document.createElement('input');
    input.type='checkbox';
    input.checked=true;
    label.append(input,element('span','',group.label));
    form.querySelector('.mx-layers').append(label);
    layerInputs.set(key,input);
  });

  const left=world({lat:view.north,lng:view.west});
  const right=world({lat:view.south,lng:view.east});
  const current={left:left.x,top:left.y,right:right.x+(right.x<left.x?1:0),bottom:right.y};
  const reference=(current.left+current.right)/2;
  const project=point=>{
    const pos=world(point);
    return {...pos,x:unwrap(pos.x,reference)};
  };
  const source=features.flatMap(feature=>{
    const location=validPoint(feature.position)?project(feature.position):null;
    const path=(feature.points||feature.outline)?.filter(validPoint).map(project);
    if(!location&&!path?.length)return [];
    const group=categoryFor(feature);
    return [{
      ...feature,location,path,group,color:categories[group].color,
      closed:feature.type==='zone'||!!feature.outline,
      pathColor:feature.color||categories[group].color,
      fillColor:feature.fill?.fillColor||feature.color||categories[group].color,
      fillOpacity:feature.fill?.fillOpacity??feature.opacity??.35
    }];
  });
  const companies=new Map();
  const companyNames=[...new Set(source.filter(item=>item.type==='security').map(item=>item.name))].sort();
  if(companyNames.length){
    const details=element('details','mx-companies');
    details.append(element('summary','','Security companies'));
    companyNames.forEach(name=>{
      const label=element('label','');
      const input=document.createElement('input');
      input.type='checkbox';
      input.checked=true;
      label.append(input,element('span','',name));
      companies.set(name,input);
      details.append(label);
    });
    form.querySelector('.mx-layers').append(details);
  }
  const all=source.length?extent(source.flatMap(item=>item.path||[item.location])):current;
  const manualPositions=new Map();
  let custom=null,drawing=false,drag=null,transform=null,viewportWidth,viewportHeight;
  let printRoot,printStyle;
  let backgroundMap,backgroundKey,renderFrame,ready=false,statusText='',loadTimer,basemapWarning=false;
  const onStatus=()=>{
    status.textContent=(+fields.opacity.value===0?'':!ready?'Loading basemap… ':basemapWarning?'Check that the basemap is visible before printing. ':'')+statusText;
    print.disabled=drawing||(!ready&&+fields.opacity.value>0);
  };

  function updateBackground(frame,w,h){
    const mode=fields.mode.value;
    const ratio=frame.scale/256;
    const zoom=clamp(Math.ceil(Math.log2(ratio)),0,22);
    const scale=ratio/2**zoom;
    const key=[mode,w,h,zoom,scale,frame.center.x,frame.center.y].join('|');
    page.filter.style.backgroundColor='rgb(248 247 242 / '+(1-Number(fields.opacity.value)/100)+')';
    page.filter.style.backdropFilter=mode==='satellite'?'brightness('+fields.brightness.value+'%)':'none';
    if(key===backgroundKey)return;
    backgroundKey=key;
    ready=false;
    basemapWarning=false;
    clearTimeout(loadTimer);
    page.background.style.width=w/scale+'px';
    page.background.style.height=h/scale+'px';
    page.background.style.transform='scale('+scale+')';
    const options={center:coordinate(frame.center),zoom,mapTypeId:mode,
      styles:roadmapStyle,disableDefaultUI:true,keyboardShortcuts:false,gestureHandling:'none',
      clickableIcons:false,tilt:0,heading:0,isFractionalZoomEnabled:false,backgroundColor:'#edeae1'};
    if(!backgroundMap){
      backgroundMap=new maps.Map(page.background,options);
      backgroundMap.addListener('tilesloaded',()=>{
        clearTimeout(loadTimer);
        ready=true;
        basemapWarning=false;
        onStatus();
      });
    }else{
      maps.event.trigger(backgroundMap,'resize');
      backgroundMap.setOptions(options);
    }
    loadTimer=setTimeout(()=>{
      ready=true;
      basemapWarning=true;
      onStatus();
    },8000);
  }

  function fitPreview(){
    if(printRoot)return;
    const factor=Math.min(1,Math.max(1,preview.clientWidth-24)/page.sheet.offsetWidth);
    for(const sheet of sheets.children){
      sheet.style.setProperty('--mx-scale',factor);
      sheet.style.marginBottom=(-sheet.offsetHeight*(1-factor)+14)+'px';
    }
  }

  function renderLegend(entries,contain){
    sheets.querySelectorAll('.mx-continuation').forEach(node=>node.remove());
    page.legend.replaceChildren();
    if(!entries.length)return;
    let host=page.legend,body;
    const addHeading=(target,label)=>{
      body=element('div','mx-legend-entries');
      target.append(element('h4','',label),body);
    };
    const continuation=()=>{
      const sheet=element('section','mx-sheet mx-continuation');
      host=element('div','mx-legend mx-legend-page');
      sheet.append(element('h3','',fields.title.value||'Site plan'),host);
      sheets.append(sheet);
      addHeading(host,'Map legend');
    };
    if(contain)addHeading(host,'Map legend');
    else continuation();
    entries.forEach(entry=>{
      const row=legendRow(entry);
      body.append(row);
      if(host.scrollHeight<=host.clientHeight+1||body.childElementCount===1&&host!==page.legend)return;
      row.remove();
      continuation();
      body.append(row);
    });
  }

  function render(){
    const settings=Object.fromEntries(new FormData(form));
    settings.iconSize=Number(settings.iconSize);
    settings.labelSize=Number(settings.labelSize);
    settings.measurements=layerInputs.get('measurements').checked;
    const landscape=settings.orientation==='landscape';
    const width=landscape?1500:1035,height=landscape?1035:1500;
    const inlineLegend=settings.legend==='right'||settings.legend==='bottom';
    const rightLegend=settings.legend==='right';
    const docked=inlineLegend&&!drawing;
    const mapWidth=width-(docked&&rightLegend?265:0);
    const mapHeight=height-120-(docked&&!rightLegend?180:0);
    viewportWidth=mapWidth;
    viewportHeight=mapHeight;
    sheets.dataset.orientation=settings.orientation;
    sheets.style.setProperty('--mx-width',width+'px');
    sheets.style.setProperty('--mx-height',height+'px');
    page.title.textContent=settings.title||'Site plan';
    page.subtitle.textContent=settings.subtitle;
    page.viewport.style.width=mapWidth+'px';
    page.viewport.style.height=mapHeight+'px';
    page.legend.hidden=!docked;
    page.legend.classList.toggle('mx-bottom',!rightLegend);
    page.legend.style.width=(rightLegend?265:width)+'px';
    page.legend.style.height=(rightLegend?mapHeight:180)+'px';
    page.overlay.setAttribute('viewBox',`0 0 ${mapWidth} ${mapHeight}`);
    page.boundary.setAttribute('viewBox',`0 0 ${mapWidth} ${mapHeight}`);
    page.boundary.toggleAttribute('hidden',!drawing);
    const chosen=drawing?extent([...source.flatMap(item=>item.path||[item.location]),{x:current.left,y:current.top},{x:current.right,y:current.bottom}]):settings.area==='custom'?(custom||all):settings.area==='view'?current:all;
    const frame=fitFrame(chosen,mapWidth,mapHeight,115,drawing?1:+settings.zoom/100,drawing?0:+settings.panX/100,drawing?0:+settings.panY/100);
    const toScreen=p=>({x:mapWidth/2+(p.x-frame.center.x)*frame.scale,y:mapHeight/2+(p.y-frame.center.y)*frame.scale});
    transform={
      toScreen,
      toWorld:p=>({x:frame.center.x+(p.x-mapWidth/2)/frame.scale,y:frame.center.y+(p.y-mapHeight/2)/frame.scale})
    };
    updateBackground(frame,mapWidth,mapHeight);
    const corners=[toScreen({x:chosen.left,y:chosen.top}),toScreen({x:chosen.right,y:chosen.bottom})];
    const viewport={x:0,y:0,w:mapWidth,h:mapHeight-105};
    const restricted=!drawing&&(settings.area==='view'||settings.area==='custom'&&custom);
    const low=restricted?corners[0]:{x:0,y:0},high=restricted?corners[1]:{x:mapWidth,y:mapHeight};
    const minX=clamp(low.x,0,mapWidth),minY=clamp(low.y,0,viewport.h);
    const rect={x:minX,y:minY,w:Math.max(0,Math.min(high.x,mapWidth)-minX),h:Math.max(0,Math.min(high.y,viewport.h)-minY)};
    const active=source.filter(item=>layerInputs.get(item.group).checked&&(item.type!=='security'||companies.get(item.name)?.checked));
    const visible=active.flatMap(item=>{
      const position=item.location&&toScreen(item.location);
      const path=item.path?.map(toScreen);
      const preferred=position||{x:rect.x+rect.w/2,y:rect.y+rect.h/2};
      const anchor=path?visibleAnchor(path,item.closed,rect,preferred):inside(position,rect)?position:null;
      return anchor?[{...item,anchor,path}]:[];
    });
    page.overlay.replaceChildren();
    const clip=svg('clipPath',{id:'mx-map-clip'});
    clip.append(svg('rect',{x:rect.x,y:rect.y,width:rect.w,height:rect.h}));
    page.overlay.append(clip);
    if(restricted&&settings.area==='custom'){
      page.overlay.append(svg('path',{
        d:`M0 0H${mapWidth}V${mapHeight}H0Z M${corners[0].x} ${corners[0].y}H${corners[1].x}V${corners[1].y}H${corners[0].x}Z`,
        fill:'#f8f7f2','fill-opacity':.76,'fill-rule':'evenodd'
      }));
    }
    const geometry=svg('g',{'clip-path':'url(#mx-map-clip)'});

    page.overlay.append(geometry);
    drawGeometry(visible,geometry);
    const numbered=drawing?[]:annotate(visible,page.overlay,viewport,settings,manualPositions,mapWidth,mapHeight);
    if(numbered.some(entry=>entry.grid))drawGrid(page.overlay,mapWidth,mapHeight);
    if(!drawing)drawMapReference(page.overlay,frame,mapWidth,mapHeight-32);
    drawBoundary();
    renderLegend(drawing?[]:legendEntries(visible,numbered,settings.legend!=='off'),docked);
    statusText=drawing?'Drag a rectangle over the area to export. Escape cancels.':
      [`${visible.length} of ${active.length} enabled features in frame.`,
       numbered.length?`${numbered.length} indexed in the legend.`:'',
       settings.area==='custom'&&!custom?'Draw a custom boundary to crop the features.':''].filter(Boolean).join(' ');
    onStatus();
    fitPreview();
  }

  function queueRender(){
    cancelAnimationFrame(renderFrame);
    renderFrame=requestAnimationFrame(render);
  }

  function pointer(event){
    const box=page.overlay.getBoundingClientRect();
    return {x:(event.clientX-box.left)/box.width*viewportWidth,y:(event.clientY-box.top)/box.height*viewportHeight};
  }

  function drawBoundary(rect){
    page.boundary.replaceChildren();
    if(!drawing)return;
    if(!rect&&custom){
      const a=transform.toScreen({x:custom.left,y:custom.top}),b=transform.toScreen({x:custom.right,y:custom.bottom});
      rect={x:a.x,y:a.y,w:b.x-a.x,h:b.y-a.y};
    }
    if(rect)page.boundary.append(svg('rect',{x:rect.x,y:rect.y,width:rect.w,height:rect.h,fill:'#10b981','fill-opacity':.2,stroke:'#087748','stroke-width':3,'stroke-dasharray':'9 6'}));
  }

  function moveLabel(id,point){
    manualPositions.set(id,{x:clamp(point.x/viewportWidth,0,1),y:clamp(point.y/viewportHeight,0,1)});
    queueRender();
  }

  page.viewport.addEventListener('pointerdown',event=>{
    if(event.button!==0)return;
    const group=event.target.closest('[data-label]');
    if(!drawing&&!group)return;
    event.preventDefault();
    page.viewport.setPointerCapture(event.pointerId);
    const start=pointer(event);
    drag=drawing?{start}:{start,group,offset:{x:0,y:0}};
  });
  page.viewport.addEventListener('pointermove',event=>{
    if(!drag)return;
    const p=pointer(event),a=drag.start;
    if(drag.group){
      drag.offset={x:p.x-a.x,y:p.y-a.y};
      drag.group.setAttribute('transform',`translate(${drag.offset.x} ${drag.offset.y})`);
    }else drawBoundary({x:Math.min(p.x,a.x),y:Math.min(p.y,a.y),w:Math.abs(p.x-a.x),h:Math.abs(p.y-a.y)});
  });
  page.viewport.addEventListener('pointerup',event=>{
    if(!drag)return;
    const p=pointer(event);
    if(drag.group){
      const box=drag.group.getBBox();
      moveLabel(drag.group.dataset.label,{x:box.x+box.width/2+drag.offset.x,y:box.y+box.height/2+drag.offset.y});
    }else if(Math.abs(drag.start.x-p.x)>8&&Math.abs(drag.start.y-p.y)>8){
      custom=extent([transform.toWorld(drag.start),transform.toWorld(p)]);
      drawing=false;
      syncControls();
      queueRender();
    }else drawBoundary();
    drag=null;
  });
  page.viewport.addEventListener('pointercancel',()=>{
    drag?.group?.removeAttribute('transform');
    drag=null;
    drawBoundary();
  });
  page.overlay.addEventListener('keydown',event=>{
    const group=event.target.closest('[data-label]');
    const directions={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};
    if(!group||!directions[event.key])return;
    event.preventDefault();
    event.stopPropagation();
    const [x,y]=directions[event.key],box=group.getBBox();
    const id=group.dataset.label;
    moveLabel(id,{x:box.x+box.width/2+x*8,y:box.y+box.height/2+y*8});
    requestAnimationFrame(()=>page.overlay.querySelector('[data-label="'+id+'"]')?.focus());
  });

  function syncControls(){
    findAction('boundary').hidden=fields.area.value!=='custom';
    findAction('boundary').textContent=drawing?'Cancel boundary selection':'Draw boundary on preview';
    form.querySelector('[data-brightness]').hidden=fields.mode.value!=='satellite';
    const manual=fields.positioning.value==='manual';
    form.querySelector('[data-manual]').hidden=!manual;
    findAction('reset-labels').hidden=!manual;
  }

  form.addEventListener('submit',event=>event.preventDefault());
  form.addEventListener('input',event=>{
    if(event.target===fields.preset&&presets[fields.preset.value]){
      layerInputs.forEach((input,key)=>{input.checked=presets[fields.preset.value].includes(key);});
      companies.forEach(input=>{input.checked=true;});
    }
    if(event.target.type==='checkbox')fields.preset.value='Custom layers';
    if(fields.area.value!=='custom')drawing=false;
    syncControls();
    queueRender();
  });
  findAction('boundary').onclick=()=>{
    drawing=!drawing;
    syncControls();
    queueRender();
    if(drawing)preview.scrollIntoView({block:'nearest'});
  };
  findAction('reset-labels').onclick=()=>{manualPositions.clear();queueRender();};
  findAction('close').onclick=()=>dialog.close();
  dialog.addEventListener('keydown',event=>event.stopPropagation());
  dialog.addEventListener('cancel',event=>{
    if(!drawing)return;
    event.preventDefault();
    drawing=false;
    syncControls();
    queueRender();
  });

  function preparePrint(){
    if(printRoot)return;
    printStyle=document.createElement('style');
    printStyle.textContent='@media print{@page{size:A3 '+fields.orientation.value+';margin:8mm}}';
    document.head.append(printStyle);
    printRoot=element('div','mx-print-root');
    document.body.append(printRoot);
    printRoot.append(sheets);
    document.body.classList.add('mx-printing');
  }

  function finishPrint(){
    if(!printRoot)return;
    preview.append(sheets);
    printRoot.remove();
    printStyle.remove();
    document.body.classList.remove('mx-printing');
    printRoot=null;
  }

  print.onclick=()=>window.print();
  window.addEventListener('beforeprint',preparePrint);
  window.addEventListener('afterprint',finishPrint);
  const resize=new ResizeObserver(fitPreview);
  resize.observe(preview);
  dialog.addEventListener('close',()=>{
    window.removeEventListener('beforeprint',preparePrint);
    window.removeEventListener('afterprint',finishPrint);
    finishPrint();
    cancelAnimationFrame(renderFrame);
    clearTimeout(loadTimer);
    if(backgroundMap)maps.event.clearInstanceListeners(backgroundMap);
    resize.disconnect();
    dialog.remove();
  },{once:true});
  dialog.showModal();
  syncControls();
  render();
}
