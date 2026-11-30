export const categories = {
  security: {label:'Security', color:'#63438b', types:'security police securitygate bagcheck'},
  parking: {label:'Parking & traffic', color:'#294f81', types:'parking accessibleparking staffparking bus taxi dropoff loading truck road traffic vehicleentry route'},
  vendors: {label:'Food vendors', color:'#994813', types:'food coffee catering vendor'},
  hospitality: {label:'Bars & hospitality', color:'#853b65', types:'bar beer cocktail hospitality vip table barleaner merch'},
  sanitation: {label:'Toilets & sanitation', color:'#146b73', types:'toilet portabletoilet accessible urinal handwash water waterstation waterfill greywater septic bin recycling skip dumpster'},
  fencing: {label:'Fencing & barriers', color:'#545764', types:'barrier fence crowdbarrier heras fencegate bollard'},
  production: {label:'Production & staging', color:'#903c33', types:'stage dj foh speaker sub delay screen ledwall lightingtower followspot camera broadcast production sounddesk lightingdesk camera2 photopit press artist backstage greenroom dressing compound light lightingmast'},
  power: {label:'Power & generators', color:'#785809', types:'power generator fuel charging charginghub cablecross distribution'},
  emergency: {label:'Emergency & first aid', color:'#ab2f37', types:'firstaid ambulance fire eventcontrol lostchild assembly emergency emergencylane evac fireexit medic'},
  buildings: {label:'Buildings & structures', color:'#455568', types:'marquee office storage building'},
  zones: {label:'Operational zones', color:'#36654d', types:'zone camping glamping rides kids smoking quiet entry exit gate pedestrian staffentry ticket boxoffice accreditation queue wristband scanner crewcheck'},
  infrastructure: {label:'General infrastructure', color:'#345f66', types:''},
  measurements: {label:'Measurements & dimensions', color:'#444', types:'measurement'}
};

export const presets = {
  'Full Site Plan': Object.keys(categories),
  'Security Plan': ['security','emergency','fencing','zones','buildings'],
  'Parking Plan': ['parking','security','fencing','zones','measurements'],
  'Emergency Plan': ['emergency','parking','security','buildings','zones'],
  'Production Plan': ['production','power','buildings','fencing','zones','measurements'],
  'Vendor Plan': ['vendors','hospitality','power','sanitation','zones','measurements']
};

const types = new Map(Object.entries(categories).flatMap(([key, group])=>group.types.split(' ').filter(Boolean).map(type=>[type,key])));
export function categoryFor(feature){
  // Named drawings carry their operational meaning in the existing map format.
  if(feature.points&&feature.type==='zone'&&/\b(parking|car park|no parking)\b/i.test(feature.name))return 'parking';
  if(feature.points&&feature.type==='route'&&/\b(emergency|evacuation|evac|ambulance)\b/i.test(feature.name))return 'emergency';
  return types.get(feature.type)||'infrastructure';
}

export function world({lat,lng}){
  const sine=Math.sin(Math.max(-85.05112878,Math.min(85.05112878,lat))*Math.PI/180);
  return {x:(lng+180)/360,y:.5-Math.log((1+sine)/(1-sine))/(4*Math.PI)};
}
export function coordinate({x,y}){
  return {lng:((x*360%360+360)%360)-180,lat:Math.atan(Math.sinh(Math.PI*(1-2*y)))*180/Math.PI};
}
export function unwrap(x,reference){
  return x+Math.round(reference-x);
}

export function extent(points){
  return points.reduce((box,p)=>({
    left:Math.min(box.left,p.x),right:Math.max(box.right,p.x),
    top:Math.min(box.top,p.y),bottom:Math.max(box.bottom,p.y)
  }),{left:Infinity,right:-Infinity,top:Infinity,bottom:-Infinity});
}

export function fitFrame(box,width,height,padding,zoom,panX,panY){
  const scale=Math.min(256*2**22,(width-2*padding)/Math.max(box.right-box.left,1e-10),(height-2*padding)/Math.max(box.bottom-box.top,1e-10))*zoom;
  return {scale,center:{
    x:(box.left+box.right)/2+panX*(width-2*padding)/scale,
    y:(box.top+box.bottom)/2+panY*(height-2*padding)/scale
  }};
}

export const clamp=(n,min,max)=>Math.min(max,Math.max(min,n));
export const inside=(p,r)=>p.x>=r.x&&p.x<=r.x+r.w&&p.y>=r.y&&p.y<=r.y+r.h;
const overlap=(a,b)=>a.x<b.x+b.w+3&&a.x+a.w+3>b.x&&a.y<b.y+b.h+3&&a.y+a.h+3>b.y;

function segmentInRect(a,b,r){
  let start=0,end=1;
  for(const [origin,delta,lo,hi] of [[a.x,b.x-a.x,r.x,r.x+r.w],[a.y,b.y-a.y,r.y,r.y+r.h]]){
    if(!delta){
      if(origin<lo||origin>hi)return null;
      continue;
    }
    const t1=(lo-origin)/delta,t2=(hi-origin)/delta;
    start=Math.max(start,Math.min(t1,t2));
    end=Math.min(end,Math.max(t1,t2));
    if(start>end)return null;
  }
  const t=(start+end)/2;
  return {x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t};
}

export function visibleAnchor(points,closed,rect,preferred){
  const vertices=points.filter(p=>inside(p,rect));
  const segments=points.flatMap((p,index)=>{
    if(!index&&!closed)return [];
    const hit=segmentInRect(points[(index+points.length-1)%points.length],p,rect);
    return hit?[hit]:[];
  });
  if(closed){
    let contains=false;
    for(let i=0,j=points.length-1;i<points.length;j=i++){
      const a=points[i],b=points[j];
      if((a.y>preferred.y)!==(b.y>preferred.y)&&preferred.x<(b.x-a.x)*(preferred.y-a.y)/(b.y-a.y)+a.x)contains=!contains;
    }
    if(contains&&inside(preferred,rect))return preferred;
  }
  return [...segments,...vertices].sort((a,b)=>Math.hypot(a.x-preferred.x,a.y-preferred.y)-Math.hypot(b.x-preferred.x,b.y-preferred.y))[0];
}

export function labelPlacement(anchor,w,h,occupied,bounds,maxRadius=144){
  const offsets=[[1,0],[0,-1],[-1,0],[0,1],[1,-1],[-1,-1],[1,1],[-1,1]];
  for(let radius=13;radius<=maxRadius;radius+=10){
    for(const [dx,dy] of offsets){
      const rect={x:anchor.x+dx*(radius+w/2)-w/2,y:anchor.y+dy*(radius+h/2)-h/2,w,h};
      if(inside(rect,bounds)&&inside({x:rect.x+w,y:rect.y+h},bounds)&&!occupied.some(other=>overlap(rect,other)))return rect;
    }
  }
  return null;
}

export function overlapsAny(rect,occupied){
  return occupied.some(other=>overlap(rect,other));
}
