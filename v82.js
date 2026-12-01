// SitePlan V82: email all or selected awarded suppliers before the event
(()=>{
'use strict';
const $=id=>document.getElementById(id);
const safe=v=>String(v??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
async function timedFetch(url,init,timeoutMs=25000){const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),timeoutMs);try{return await fetch(url,{...init,signal:controller.signal})}catch(error){if(error?.name==='AbortError')throw new Error('Sending timed out. Please check whether the email was received before trying again.');throw error}finally{clearTimeout(timer)}}

const css=document.createElement('style');
css.textContent=`
.sp-tender-head-actions{display:flex;align-items:center;justify-content:flex-end;gap:8px;flex-wrap:wrap}.sp-brief-btn{white-space:nowrap}.sp-brief-bg{position:fixed;inset:0;background:rgba(0,0,0,.76);z-index:1500;display:grid;place-items:center;padding:18px}.sp-brief-card{width:min(820px,100%);max-height:92vh;overflow:auto;background:var(--panel);border:1px solid var(--line);border-radius:20px;padding:22px;box-shadow:var(--shadow)}.sp-brief-head{display:flex;justify-content:space-between;align-items:flex-start;gap:12px}.sp-brief-head h2{margin:0 0 4px}.sp-brief-head p{margin:0;color:var(--muted);font-size:12px}.sp-brief-tools{display:flex;justify-content:space-between;align-items:center;gap:10px;margin:16px 0 10px;flex-wrap:wrap}.sp-approved-list{display:grid;gap:8px;margin-bottom:16px}.sp-approved-row{display:grid;grid-template-columns:auto 1fr auto;gap:10px;align-items:center;border:1px solid var(--line);border-radius:12px;padding:12px;background:#0e1318}.sp-approved-row b{display:block}.sp-approved-row small{display:block;color:var(--muted);margin-top:2px;overflow-wrap:anywhere}.sp-approved-row .pill{justify-self:end}.sp-brief-fields{display:grid;grid-template-columns:1fr 1fr;gap:12px}.sp-brief-fields .full{grid-column:1/-1}.sp-brief-fields textarea{width:100%;min-height:130px;background:var(--panel2);border:1px solid var(--line);color:var(--text);border-radius:9px;padding:10px;resize:vertical}.sp-brief-actions{display:flex;justify-content:flex-end;gap:8px;margin-top:16px}.sp-brief-empty{border:1px dashed var(--line);border-radius:12px;padding:18px;color:var(--muted)}
@media(max-width:620px){.sp-brief-bg{padding:8px;align-items:start;overflow:auto}.sp-brief-card{max-height:none;padding:15px;border-radius:15px}.sp-approved-row{grid-template-columns:auto 1fr}.sp-approved-row .pill{grid-column:2}.sp-brief-fields{grid-template-columns:1fr}.sp-brief-fields .full{grid-column:auto}.sp-brief-actions{display:grid;grid-template-columns:1fr}.sp-brief-actions .btn{width:100%}}
`;
document.head.appendChild(css);

function currentEvent(){try{return (events||[]).find(e=>String(e.id)===String(currentEventId))||null}catch{return null}}
function awardedRecipients(){
  const byEmail=new Map();
  try{
    (tenders||[]).filter(t=>!currentEventId||String(t.eventId||'')===String(currentEventId)).forEach(t=>{
      (t.quotes||[]).filter(q=>String(q.status||'').toLowerCase()==='awarded'&&q.email).forEach(q=>{
        const email=String(q.email||'').trim().toLowerCase();if(!email)return;
        const link=typeof publicLinkFor==='function'?publicLinkFor(t):'';
        const row={email,company:q.company||'Supplier',contact:q.contact||'',service:t.title||t.category||'',tenderTitle:t.title||'',planLink:link?(link+(link.includes('#')?'&':'#')+'plan=1'):''};
        const old=byEmail.get(email);
        if(old){old.service=[old.service,row.service].filter(Boolean).filter((v,i,a)=>a.indexOf(v)===i).join(' · ');if(!old.planLink)old.planLink=row.planLink}else byEmail.set(email,row);
      });
    });
  }catch(e){console.warn('Approved supplier list',e)}
  return [...byEmail.values()].sort((a,b)=>String(a.company).localeCompare(String(b.company)));
}
function installButton(){
  const module=$('tendersModule');if(!module)return;
  const head=module.querySelector('.page-head');if(!head)return;
  const newTender=$('newTenderBtn');
  let actions=head.querySelector('.sp-tender-head-actions');
  if(!actions){
    actions=document.createElement('div');actions.className='sp-tender-head-actions';
    if(newTender&&newTender.parentElement===head){head.insertBefore(actions,newTender);actions.appendChild(newTender)}else head.appendChild(actions);
  }
  const existing=head.querySelector('[data-event-brief]');
  if(existing){if(existing.parentElement!==actions)actions.appendChild(existing);return}
  const btn=document.createElement('button');btn.className='btn primary sp-brief-btn';btn.dataset.eventBrief='1';btn.textContent='Email approved suppliers';btn.onclick=openBriefModal;
  actions.appendChild(btn);
}
function openBriefModal(){
  const ev=currentEvent(),rows=awardedRecipients();
  document.querySelector('.sp-brief-bg')?.remove();
  const bg=document.createElement('div');bg.className='sp-brief-bg';
  const eventName=ev?.name||$('eventName')?.value||'Event';
  const date=ev?.eventDate||'';const location=ev?.location||'';
  bg.innerHTML=`<div class="sp-brief-card"><div class="sp-brief-head"><div><h2>Email approved suppliers</h2><p>${safe(eventName)} · send a final brief to all or selected awarded suppliers.</p></div><button class="btn" data-close>×</button></div>${rows.length?`<div class="sp-brief-tools"><strong>${rows.length} approved supplier${rows.length===1?'':'s'}</strong><div><button class="btn" data-all>Select all</button> <button class="btn" data-none>Clear</button></div></div><div class="sp-approved-list">${rows.map((r,i)=>`<label class="sp-approved-row"><input type="checkbox" class="sp-approved-check" data-i="${i}" checked><div><b>${safe(r.company)}</b><small>${safe(r.email)}</small><small>${safe(r.service)}</small></div><span class="pill awarded">Approved</span></label>`).join('')}</div><div class="sp-brief-fields"><div class="field full"><label>Subject</label><input id="spBriefSubject" value="${safe(eventName)} – final event brief"></div><div class="field full"><label>Message</label><textarea id="spBriefMessage">Hi team,\n\nWe’re getting close to the event. Please review the final event information below and the latest site plan, and reply to confirm everything is still on track.\n\nIf anything has changed with timings, access, staffing or equipment, please let us know as soon as possible.</textarea></div><div class="field"><label>Event date</label><input id="spBriefDate" value="${safe(date)}" placeholder="e.g. 5 December 2026"></div><div class="field"><label>Location</label><input id="spBriefLocation" value="${safe(location)}" placeholder="Event venue / address"></div></div><div class="sp-brief-actions"><button class="btn" data-close>Cancel</button><button class="btn primary" id="spSendBrief">Email selected suppliers</button></div>`:`<div class="sp-brief-empty" style="margin-top:16px">No awarded supplier quotes are attached to this event yet. Award a quote first, then those suppliers will appear here automatically.</div><div class="sp-brief-actions"><button class="btn" data-close>Close</button></div>`}</div>`;
  document.body.appendChild(bg);
  bg.addEventListener('click',e=>{if(e.target===bg||e.target.closest('[data-close]'))bg.remove()});
  bg.querySelector('[data-all]')?.addEventListener('click',()=>bg.querySelectorAll('.sp-approved-check').forEach(x=>x.checked=true));
  bg.querySelector('[data-none]')?.addEventListener('click',()=>bg.querySelectorAll('.sp-approved-check').forEach(x=>x.checked=false));
  const send=$('spSendBrief');if(send)send.onclick=async()=>{
    const chosen=[...bg.querySelectorAll('.sp-approved-check:checked')].map(x=>rows[Number(x.dataset.i)]).filter(Boolean);
    if(!chosen.length){toast('Select at least one approved supplier');return}
    if(!confirm(`Email the final brief to ${chosen.length} approved supplier${chosen.length===1?'':'s'}?`))return;
    send.disabled=true;send.textContent='Sending…';
    try{
      const session=(await siteplanCloud.auth.getSession()).data?.session;if(!session)throw new Error('Sign in before emailing suppliers.');
      const r=await timedFetch('/api/send-event-brief',{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${session.access_token}`},body:JSON.stringify({eventName,eventDate:$('spBriefDate')?.value||date,location:$('spBriefLocation')?.value||location,subject:$('spBriefSubject')?.value||`${eventName} – final event brief`,message:$('spBriefMessage')?.value||'',recipients:chosen})});
      const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.error||'Could not send event brief');
      toast(`Brief emailed to ${d.sent} supplier${d.sent===1?'':'s'}`);bg.remove();
    }catch(e){toast(e.message||'Could not send event brief');send.disabled=false;send.textContent='Email selected suppliers'}
  };
}
window.openApprovedSupplierBrief=openBriefModal;

const observer=new MutationObserver(installButton);observer.observe(document.documentElement,{childList:true,subtree:true});
installButton();
})();


// Security placement details: company label and approximate staffing per location.
(()=> {
  const install=()=>{
    if(window.__sitePlanSecurityPlacementInstalled)return;
    if(typeof window.refreshInspector!=='function'||typeof window.updateStats!=='function'||typeof window.addMarker!=='function'||typeof window.serializePlan!=='function')return;
    const selectionCard=document.getElementById('selectionCard');
    const nameInput=document.getElementById('selName');
    const dimensionField=document.getElementById('dimensionField');
    if(!selectionCard||!nameInput||!dimensionField)return;

    const style=document.createElement('style');
    style.textContent='.site-marker.security-placement-marker .ml{max-width:180px!important;font-size:8px!important}.security-guards-field input{font-variant-numeric:tabular-nums}';
    document.head.appendChild(style);

    const guardsField=document.createElement('div');
    guardsField.className='field security-guards-field';
    guardsField.id='securityGuardsField';
    guardsField.style.display='none';
    guardsField.innerHTML='<label for="securityGuardCount">Approx. guards at this location</label><input id="securityGuardCount" type="number" min="1" max="999" step="1" inputmode="numeric" placeholder="e.g. 4">';
    dimensionField.after(guardsField);

    const applyLabel=item=>{
      if(!item||item.type!=='security')return;
      item.content?.classList.add('security-placement-marker');
      const company=String(item.name||'Security').trim()||'Security';
      const count=Number(item.securityCount);
      const hasCount=Number.isFinite(count)&&count>0;
      const label=item.content?.querySelector('.ml');
      if(label)label.textContent=hasCount?company+' · ~'+count:company;
      if(item.marker)item.marker.title=hasCount?company+' · approx. '+count+' guards':company;
    };

    const originalRefreshInspector=window.refreshInspector;
    window.refreshInspector=function(){
      const result=originalRefreshInspector.apply(this,arguments);
      const isSecurity=typeof selected!=='undefined'&&selected?.type==='security';
      guardsField.style.display=isSecurity?'block':'none';
      const nameLabel=nameInput.closest('.field')?.querySelector('label');
      if(nameLabel)nameLabel.textContent=isSecurity?'Company':'Name';
      if(isSecurity)document.getElementById('securityGuardCount').value=selected.securityCount??'';
      return result;
    };

    const originalAddMarker=window.addMarker;
    window.addMarker=function(type,position,data={}){
      const item=originalAddMarker.apply(this,arguments);
      if(item?.type==='security'){
        item.securityCount=data.securityCount??'';
        applyLabel(item);
      }
      return item;
    };

    const originalSerializePlan=window.serializePlan;
    window.serializePlan=function(){
      const plan=originalSerializePlan.apply(this,arguments);
      if(typeof markers!=='undefined')plan.markers=plan.markers.map(row=>{
        const item=markers.find(marker=>marker.id===row.id);
        return item?.type==='security'?{...row,securityCount:item.securityCount??''}:row;
      });
      return plan;
    };

    const originalUpdateStats=window.updateStats;
    window.updateStats=function(){
      const result=originalUpdateStats.apply(this,arguments);
      const rows=document.getElementById('summaryRows');
      if(!rows||typeof markers==='undefined')return result;
      rows.querySelector('.security-coverage-summary')?.remove();
      const locations=markers.filter(item=>item.type==='security');
      if(!locations.length)return result;
      const section=document.createElement('div');
      section.className='security-coverage-summary';
      section.style.cssText='margin-top:14px;padding-top:12px;border-top:1px solid var(--line)';
      const title=document.createElement('div');
      title.style.cssText='font-weight:800;margin-bottom:7px';
      title.textContent='Security coverage';
      section.appendChild(title);
      let total=0;
      locations.forEach(item=>{
        const row=document.createElement('div');
        row.className='summary-row';
        const company=document.createElement('span');
        company.textContent=item.name||'Security';
        const count=document.createElement('strong');
        const n=Number(item.securityCount);
        if(Number.isFinite(n)&&n>0){total+=n;count.textContent='~'+n+' guards'}
        else count.textContent='Count not set';
        row.append(company,count);
        section.appendChild(row);
      });
      const totalRow=document.createElement('div');
      totalRow.className='summary-row';
      const totalLabel=document.createElement('span');
      totalLabel.textContent='Approx. guards across locations';
      const totalValue=document.createElement('strong');
      totalValue.textContent=total?'~'+total:'—';
      totalRow.append(totalLabel,totalValue);
      section.appendChild(totalRow);
      rows.appendChild(section);
      return result;
    };

    document.addEventListener('input',event=>{
      if(event.target===nameInput&&typeof selected!=='undefined'&&selected?.type==='security')applyLabel(selected);
      if(event.target?.id==='securityGuardCount'&&typeof selected!=='undefined'&&selected?.type==='security'){
        selected.securityCount=event.target.value===''?'':Math.max(1,Math.min(999,Math.round(Number(event.target.value))));
        applyLabel(selected);
        window.updateStats();
        if(typeof window.autoSave==='function')window.autoSave();
      }
    });
    window.__sitePlanSecurityPlacementInstalled=true;
    window.updateStats();
  };
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',install,{once:true});
  else install();
})();


// Optional illustrated styling for exported SitePlan PDFs.
(()=> {
  let illustrated=false;
  const install=()=>{
    if(window.__sitePlanIllustratedExportInstalled)return;
    const printButton=document.getElementById('printBtn');
    if(!printButton||typeof window.exportMapPdf!=='function')return;

    const filterDefs=document.createElementNS('http://www.w3.org/2000/svg','svg');
    filterDefs.setAttribute('aria-hidden','true');
    filterDefs.style.cssText='position:absolute;width:0;height:0;overflow:hidden';
    filterDefs.innerHTML='<filter id="spIllustratedMapFilter" x="-2%" y="-2%" width="104%" height="104%" color-interpolation-filters="sRGB"><feTurbulence type="fractalNoise" baseFrequency="0.018 0.026" numOctaves="1" seed="8" result="paperNoise"/><feDisplacementMap in="SourceGraphic" in2="paperNoise" scale="1.15" xChannelSelector="R" yChannelSelector="G" result="softInk"/><feColorMatrix in="softInk" type="saturate" values="0.68" result="mutedMap"/><feComponentTransfer in="mutedMap" result="illustration"><feFuncR type="discrete" tableValues="0 0.18 0.36 0.54 0.72 0.9 1"/><feFuncG type="discrete" tableValues="0 0.18 0.36 0.54 0.72 0.9 1"/><feFuncB type="discrete" tableValues="0 0.18 0.36 0.54 0.72 0.9 1"/></feComponentTransfer><feConvolveMatrix in="illustration" order="3" kernelMatrix="-1 -1 -1 -1 8 -1 -1 -1 -1" divisor="8" bias="0.08" result="linework"/><feBlend in="illustration" in2="linework" mode="multiply"/></filter>';
    document.body.appendChild(filterDefs);

    const style=document.createElement('style');
    style.textContent='body.illustrated-map-export #map{filter:url(#spIllustratedMapFilter) sepia(.12) saturate(.9)} body.illustrated-map-export .map-wrap{background:#e9e3d4!important} #illustratedExportToggle{white-space:nowrap} #illustratedExportToggle[aria-pressed="true"]{background:#e8f5d7!important;border-color:#83b44e!important;color:#233512!important} @media(max-width:760px){.top-actions{max-width:100%;overflow-x:auto}.top-actions #illustratedExportToggle{flex:none}}';
    document.head.appendChild(style);

    let toggle=document.getElementById('illustratedExportToggle');
    if(!toggle){
      toggle=document.createElement('button');
      toggle.type='button';
      toggle.className='btn';
      toggle.id='illustratedExportToggle';
      toggle.setAttribute('role','switch');
      toggle.setAttribute('aria-checked','false');
      toggle.setAttribute('aria-pressed','false');
      toggle.textContent='Illustrated PDF: Off';
      toggle.title='Toggle a simplified, hand-drawn look for the exported PDF';
    }
    toggle.dataset.spSwitchBound='true';
    toggle.addEventListener('click',()=>{
      illustrated=!illustrated;
      toggle.setAttribute('aria-checked',String(illustrated));
      toggle.setAttribute('aria-pressed',String(illustrated));
      toggle.textContent='Illustrated PDF: '+(illustrated?'On':'Off');
    });
    printButton.before(toggle);

    const originalExport=window.exportMapPdf;
    window.exportMapPdf=function(){
      if(!illustrated)return originalExport.apply(this,arguments);
      document.body.classList.add('illustrated-map-export');
      const cleanup=()=>document.body.classList.remove('illustrated-map-export');
      window.addEventListener('afterprint',cleanup,{once:true});
      const fallback=setTimeout(cleanup,120000);
      window.addEventListener('afterprint',()=>clearTimeout(fallback),{once:true});
      return originalExport.apply(this,arguments);
    };
    window.__sitePlanIllustratedExportInstalled=true;
  };
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',install,{once:true});
  else install();
})();


// Mobile-only planner layout refinements. Desktop layout remains unchanged.
(()=> {
  const style=document.createElement('style');
  style.textContent=`
  @media(max-width:760px){
    body:has(#plannerModule:not(.hidden)) .app{
      height:100dvh!important;min-height:100dvh!important;overflow:hidden!important;
      padding-bottom:env(safe-area-inset-bottom)!important;
    }
    body:has(#plannerModule:not(.hidden)) header{
      height:52px!important;min-height:52px!important;padding:5px 8px!important;
      gap:6px!important;overflow:hidden!important;
    }
    body:has(#plannerModule:not(.hidden)) header .cloud-account{
      flex:0 1 auto!important;gap:5px!important;
    }
    body:has(#plannerModule:not(.hidden)) header .cloud-account .cloud-state{
      font-size:8px!important;letter-spacing:.04em!important;
    }
    body:has(#plannerModule:not(.hidden)) header #accountBtn{
      max-width:96px!important;height:34px!important;padding:6px 8px!important;
      font-size:9px!important;
    }
    body:has(#plannerModule:not(.hidden)) header .top-actions{
      min-width:0!important;max-width:calc(100vw - 132px)!important;
      gap:4px!important;overflow-x:auto!important;scrollbar-width:none!important;
    }
    body:has(#plannerModule:not(.hidden)) header .top-actions::-webkit-scrollbar{display:none!important}
    body:has(#plannerModule:not(.hidden)) header .top-actions #printBtn,
    body:has(#plannerModule:not(.hidden)) header .top-actions #illustratedExportToggle{
      height:34px!important;flex:0 0 auto!important;padding:6px 8px!important;
      font-size:9px!important;
    }
    body:has(#plannerModule:not(.hidden)) #plannerModule{
      height:calc(100dvh - 52px - 62px - env(safe-area-inset-bottom))!important;
      grid-template-columns:minmax(0,1fr)!important;
      grid-template-rows:minmax(0,1fr) 216px!important;
      min-height:0!important;
    }
    body:has(#plannerModule:not(.hidden)) #plannerModule>.map-wrap{
      grid-row:1!important;min-height:0!important;
    }
    body:has(#plannerModule:not(.hidden)) #plannerModule .map-toolbar{
      top:7px!important;left:9px!important;right:9px!important;gap:5px!important;
      max-height:40px!important;align-items:center!important;
    }
    body:has(#plannerModule:not(.hidden)) #plannerModule .map-toolbar .btn,
    body:has(#plannerModule:not(.hidden)) #plannerModule .map-toolbar button{
      height:36px!important;min-height:36px!important;padding:6px 10px!important;
      font-size:10px!important;border:1px solid #d8dee8!important;
      box-shadow:0 2px 8px rgba(18,28,45,.12)!important;
    }
    body:has(#plannerModule:not(.hidden)) #plannerModule .planner-map-search{
      top:51px!important;left:9px!important;right:9px!important;width:auto!important;
      height:44px!important;min-height:44px!important;padding:3px 10px!important;
      border:1px solid #d6dce6!important;border-radius:12px!important;
      background:#fff!important;box-shadow:0 2px 10px rgba(18,28,45,.14)!important;
      z-index:61!important;
    }
    body:has(#plannerModule:not(.hidden)) #plannerPlaceHost,
    body:has(#plannerModule:not(.hidden)) #plannerPlaceHost gmp-place-autocomplete{
      display:block!important;width:100%!important;max-width:100%!important;
      min-width:0!important;min-height:36px!important;
    }
    body:has(#plannerModule:not(.hidden)) #plannerModule .planner-map-search input{
      min-width:0!important;width:100%!important;font-size:16px!important;
    }
    body:has(#plannerModule:not(.hidden)) #plannerModule>.sidebar{
      grid-row:2!important;height:216px!important;min-height:216px!important;
      max-height:216px!important;padding:10px 12px 14px!important;
      overflow-x:hidden!important;overflow-y:auto!important;
      -webkit-overflow-scrolling:touch!important;
    }
    body:has(#plannerModule:not(.hidden)) #plannerModule>.sidebar>.section-title:first-child{
      font-size:14px!important;margin:0 0 7px!important;
    }
    body:has(#plannerModule:not(.hidden)) #plannerModule>.sidebar>.icon-search-wrap{
      height:42px!important;margin:0 0 8px!important;
    }
    body:has(#plannerModule:not(.hidden)) #plannerModule>.sidebar>.icon-search-wrap input{
      min-height:42px!important;font-size:16px!important;
    }
    body:has(#plannerModule:not(.hidden)) #plannerModule>.sidebar>.object-grid{
      grid-template-columns:repeat(3,minmax(0,1fr))!important;gap:7px!important;
      margin-bottom:10px!important;
    }
    body:has(#plannerModule:not(.hidden)) #plannerModule>.sidebar .object-btn{
      height:62px!important;min-height:62px!important;padding:5px 4px!important;
      flex-direction:column!important;justify-content:center!important;gap:3px!important;
      border-radius:10px!important;font-size:10px!important;line-height:1.1!important;
      text-align:center!important;
    }
    body:has(#plannerModule:not(.hidden)) #plannerModule>.sidebar .object-btn .ico{
      width:27px!important;height:27px!important;flex:0 0 27px!important;
      font-size:15px!important;border-radius:8px!important;
    }
    body:has(#plannerModule:not(.hidden)) #plannerModule>.sidebar .object-btn>span:last-child{
      width:100%!important;max-width:100%!important;font-size:10px!important;
      line-height:1.1!important;text-align:center!important;
    }
    body:has(#plannerModule:not(.hidden)) #plannerModule .map-stats,
    body:has(#plannerModule:not(.hidden)) #plannerModule .stats{
      left:8px!important;right:8px!important;bottom:8px!important;
      display:flex!important;justify-content:center!important;gap:8px!important;
      padding:8px!important;font-size:10px!important;
    }
    body:has(#plannerModule:not(.hidden)) .sp-app-nav{
      height:calc(62px + env(safe-area-inset-bottom))!important;
      min-height:calc(62px + env(safe-area-inset-bottom))!important;
      padding-bottom:env(safe-area-inset-bottom)!important;
    }
    body:has(#plannerModule:not(.hidden)) .sp-app-nav .sp-nav-main{
      height:62px!important;padding:4px 6px!important;
    }
  }
  @media(max-width:390px){
    body:has(#plannerModule:not(.hidden)) #plannerModule{
      grid-template-rows:minmax(0,1fr) 204px!important;
    }
    body:has(#plannerModule:not(.hidden)) #plannerModule>.sidebar{
      height:204px!important;min-height:204px!important;max-height:204px!important;
    }
    body:has(#plannerModule:not(.hidden)) header #accountBtn{max-width:78px!important}
    body:has(#plannerModule:not(.hidden)) header .top-actions{max-width:calc(100vw - 112px)!important}
  }`;
  document.head.appendChild(style);

  const updateToggleLabel=()=>{
    const toggle=document.getElementById('illustratedExportToggle');
    if(!toggle)return;
    const on=toggle.getAttribute('aria-pressed')==='true';
    toggle.textContent=window.matchMedia('(max-width:760px)').matches
      ?'Drawn '+(on?'On':'Off')
      :'Illustrated PDF: '+(on?'On':'Off');
  };
  document.addEventListener('DOMContentLoaded',updateToggleLabel,{once:true});
  window.addEventListener('resize',updateToggleLabel,{passive:true});
  document.addEventListener('click',event=>{
    if(event.target?.id==='illustratedExportToggle')requestAnimationFrame(updateToggleLabel);
  });
})();


// Keep the illustrated export switch beside whichever PDF action is visible.
(()=> {
  const visibilityStyle=document.createElement('style');
  visibilityStyle.textContent='body:not(:has(#plannerModule:not(.hidden))) #illustratedExportToggle{display:none!important} body:has(#plannerModule:not(.hidden)) #illustratedExportToggle{display:inline-flex!important}';
  document.head.appendChild(visibilityStyle);
  const isPlannerOpen=()=>!!document.querySelector('#plannerModule:not(.hidden)');
  const isVisible=el=>!!el&&el.getClientRects().length>0&&getComputedStyle(el).display!=='none';
  const findExportButton=()=>{
    const candidates=[...document.querySelectorAll('#plannerModule button,.top-actions button')]
      .filter(button=>/export\\s*pdf/i.test((button.textContent||'').trim())&&isVisible(button));
    return candidates.find(button=>button.closest('.map-toolbar'))||
      candidates.find(button=>button.id==='printBtn')||candidates[0]||null;
  };
  const ensureToggle=()=>{
    let toggle=document.getElementById('illustratedExportToggle');
    const exportButton=findExportButton();
    if(!exportButton)return
    if(!toggle){
      toggle=document.createElement('button');
      toggle.type='button';
      toggle.className='btn';
      toggle.id='illustratedExportToggle';
      toggle.setAttribute('role','switch');
      toggle.setAttribute('aria-checked','false');
      toggle.setAttribute('aria-pressed','false');
      toggle.title='Use a simplified illustrated look when exporting the map as a PDF';
    }
    toggle.style.cssText='display:inline-flex!important;align-items:center;justify-content:center;white-space:nowrap;flex:0 0 auto;min-height:36px;padding:7px 10px;font-size:11px';
    const on=toggle.getAttribute('aria-pressed')==='true';
    toggle.textContent=window.matchMedia('(max-width:760px)').matches
      ?'Drawn '+(on?'On':'Off')
      :'Illustrated PDF: '+(on?'On':'Off');
    if(toggle.parentElement!==exportButton.parentElement||toggle.nextElementSibling!==exportButton){
      exportButton.before(toggle);
    }
    if(!toggle.dataset.spSwitchBound){
      toggle.dataset.spSwitchBound='true';
      toggle.addEventListener('click',()=>{
        const enabled=toggle.getAttribute('aria-pressed')!=='true';
        toggle.setAttribute('aria-pressed',String(enabled));
        toggle.setAttribute('aria-checked',String(enabled));
        toggle.textContent=window.matchMedia('(max-width:760px)').matches
          ?'Drawn '+(enabled?'On':'Off')
          :'Illustrated PDF: '+(enabled?'On':'Off');
      });
    }
  };
  const exportClick=event=>{
    const button=event.target?.closest?.('button');
    if(!button||!(/export\\s*pdf/i.test((button.textContent||'').trim())))return;
    const toggle=document.getElementById('illustratedExportToggle');
    if(!toggle||toggle.getAttribute('aria-pressed')!=='true')return;
    document.body.classList.add('illustrated-map-export');
    const cleanup=()=>document.body.classList.remove('illustrated-map-export');
    window.addEventListener('afterprint',cleanup,{once:true});
    setTimeout(cleanup,120000);
  };
  document.addEventListener('click',exportClick,true);
  const observer=new MutationObserver(ensureToggle);
  observer.observe(document.documentElement,{childList:true,subtree:true,attributes:true,attributeFilter:['class']});
  window.addEventListener('resize',ensureToggle,{passive:true});
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',ensureToggle,{once:true});
  else ensureToggle();
})();

// AdvancedMarkerElement uses a map property. Detach footprint badges before
// the legacy plan cleanup calls the classic Marker method on them.
if(typeof window.clearVisualPlan==='function'){
  const clearSitePlan=window.clearVisualPlan;
  window.clearVisualPlan=function(){
    for(const item of markers){
      if(item.marqueeLabel&&typeof item.marqueeLabel.setMap!=='function'){
        item.marqueeLabel.map=null;
        item.marqueeLabel=null;
      }
    }
    return clearSitePlan.apply(this,arguments);
  };
}

// Open an owner-approved shared snapshot as a separate editable event.
(()=>{
  const show=()=>{
    const token=new URLSearchParams(location.hash.slice(1)).get('restoreMap');
    if(!/^[a-f0-9]{44}$/.test(token||'')||document.getElementById('siteplanRestorePanel'))return;
    const panel=document.createElement('div');
    panel.id='siteplanRestorePanel';
    panel.style.cssText='position:fixed;z-index:8500;top:76px;right:16px;width:min(360px,calc(100vw - 32px));background:white;color:#192735;border:1px solid #cfdae4;border-radius:12px;padding:16px;box-shadow:0 5px 30px #19304038';
    const heading=document.createElement('strong');
    heading.textContent='Recover saved site map';
    const status=document.createElement('p');
    status.setAttribute('role','status');
    status.textContent='Sign in to the account that owns the original event, then restore the snapshot as a separate editable event.';
    const button=document.createElement('button');
    button.type='button';
    button.className='btn primary';
    button.textContent='Restore editable copy';
    panel.append(heading,status,button);
    const style=document.createElement('style');
    style.textContent='body:has(#authModal:not(.hidden)) #siteplanRestorePanel{display:none}';
    document.head.append(style);
    document.body.append(panel);

    button.addEventListener('click',async()=>{
      button.disabled=true;
      try{
        const session=await cloudSession();
        if(!session){
          document.getElementById('homeSignIn')?.click();
          status.textContent='Sign in, then select Restore editable copy again.';
          return;
        }
        status.textContent='Checking the saved map…';
        const response=await fetch('/api/public-map-share?token='+encodeURIComponent(token),{cache:'no-store'});
        const {share}=await response.json();
        if(!response.ok||!share?.plan||!Array.isArray(share.plan.markers)||!Array.isArray(share.plan.shapes)){
          throw new Error('This saved map is unavailable.');
        }
        const ownerId=session.user.id;
        const {data:source,error:sourceError}=await siteplanCloud.from('events').select('id').eq('id',share.eventId).eq('owner_id',ownerId).maybeSingle();
        if(sourceError||!source)throw new Error('Sign in to the account that owns the original event.');
        // The same owner and snapshot always use the same recovered event ID.
        const bytes=new TextEncoder().encode([ownerId,share.eventId,share.updatedAt,'siteplan-restore'].join(':'));
        const hex=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))).map(byte=>byte.toString(16).padStart(2,'0')).join('');
        const id=[hex.slice(0,8),hex.slice(8,12),'4'+hex.slice(13,16),'8'+hex.slice(17,20),hex.slice(20,32)].join('-');
        const name=(share.eventName||'Site map')+' (Recovered)';
        let {data:row,error}=await siteplanCloud.from('events').select('*').eq('id',id).eq('owner_id',ownerId).maybeSingle();
        if(error)throw error;
        if(!row){
          const payload={id,owner_id:ownerId,name,venue:share.venue||null,event_date:share.eventDate||null,
            status:'active',plan_data:{...share.plan,eventName:name},budget_data:[{total:0}]};
          const inserted=await siteplanCloud.from('events').insert(payload).select().single();
          if(inserted.error?.code==='23505'){
            const existing=await siteplanCloud.from('events').select('*').eq('id',id).eq('owner_id',ownerId).single();
            if(existing.error)throw existing.error;
            row=existing.data;
          }else{
            if(inserted.error)throw inserted.error;
            row=inserted.data;
          }
        }
        const event=cloudEventToLocal(row);
        if(!events.some(item=>item.id===id))events.unshift(event);
        localStorage.setItem('siteplan_events',JSON.stringify(events));
        status.textContent='Recovered '+event.plan.markers.length+' objects and '+event.plan.shapes.length+' drawings. Open the recovered event from your dashboard.';
        const open=document.createElement('a');
        open.className='btn primary';
        open.href='/?view=planner&event='+encodeURIComponent(id);
        open.textContent='Open recovered map';
        open.addEventListener('click',()=>localStorage.setItem('siteplan_current_event_id',id));
        button.replaceWith(open);
      }catch(error){
        status.textContent=error.message||'Could not restore this map.';
      }finally{
        button.disabled=false;
      }
    });
  };
  window.addEventListener('hashchange',show);
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',show,{once:true});
  else show();
})();
