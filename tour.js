// Coach the live interface. Keep one path through the DOM interactive at a time.
function setupTour(){
  const dialog=$('#walkthrough'), target=$('#tourTarget'), card=$('#tourCard');
  const body=$('#tourBody'), next=$('#tourNext'), back=$('#tourBack');
  let step, selected, sample, locating, fromSettings, frame, timer, request=0;
  let cheer=false, detail, active, wasExpanded, guideTopic, seeded, phase=0, mapView;
  const locked=new Set();
  const currentCard=()=>state.cards?.get(selected?.key)?.el;
  const marker=()=>M.pins.get(selected?.key);
  const pinElement=()=>marker()?.getElement();
  const name=()=>esc(bestVersion(selected).v.title);
  const icon=selector=>$(selector+' svg')?.outerHTML || '';
  const tip=(selector,title,text)=>'<div class="tour-tip"><span aria-hidden="true">'+icon(selector)+'</span><div><b>'+title+'</b><br>'+text+'</div></div>';
  function holdPin(){
    if(!selected || !currentCard() || state.introRows) return;
    state.introRows=state.nearby.slice();
    if(!M.map || !marker()) return;
    M.map.stop();
    if(!visiblePin(marker())){
      mapView={center:M.map.getCenter(),zoom:M.map.getZoom()};
      const zoom=Math.max(18,mapView.zoom);
      M.map.setView(exploreLayout.centreAt(marker().getLatLng(),zoom),zoom,{animate:false});
    }
    marker().setZIndexOffset(5000);
  }
  function releasePin(){
    if(!state.introRows) return;
    marker()?.setZIndexOffset(-marker().num);
    delete state.introRows;
    if(mapView && M.map) M.map.setView(mapView.center,mapView.zoom,{animate:false});
    mapView=null;
    render();
  }
  function unlock(){
    for(const el of locked) el.inert=false;
    locked.clear();
    active=null;
  }
  function allow(el){
    // Inert also blocks tabbing to, or activating, an unrelated control.
    const keep=new Set();
    active=el;
    let path=el;
    while(true){
      const parent=path?.parentElement || document.body;
      for(const child of parent.children){
        if(child===path || child===dialog || child.matches('script,style,link')) continue;
        if(!child.inert){child.inert=true;locked.add(child);}
        keep.add(child);
      }
      if(parent===document.body) break;
      path=parent;
    }
    for(const item of locked){
      if(!keep.has(item)){item.inert=false;locked.delete(item);}
    }
  }
  function visiblePin(pin){
    const el=pin?.getElement();
    if(!el?.offsetWidth) return false;
    const r=el.getBoundingClientRect(), bounds=$('#map').getBoundingClientRect();
    const panel=exploreLayout.wide ? $('main').getBoundingClientRect() : null;
    return r.left>12 && r.right<innerWidth-12 && r.top>Math.max(100,bounds.top+16)
      && r.bottom<Math.min(innerHeight-90,bounds.bottom-16)
      && (!panel || r.left>panel.right+12 || r.bottom<panel.top);
  }
  function cleanPlace(){
    releasePin();
    if(!selected) return;
    if(wasExpanded) state.expanded.add(selected.key);
    else state.expanded.delete(selected.key);
    if(seeded) state.items.delete('tour-bath');
    seeded=false;
    selected=null;
    render();
  }
  function choosePlace(){
    const rows=(state.nearby||[]).filter(r=>r.it.versions && bestVersion(r.it).v?.title && state.cards.has(r.it.key));
    selected=(rows.find(r=>visiblePin(M.pins.get(r.it.key))) || rows[0])?.it;
    if(!selected && sample){
      // Only at the explicit Bath demo location, never on a user's local map.
      selected={key:'tour-bath',lat:51.3814,lon:-2.3587,src:'Tour example',versions:{[state.userLang]:{
        title:'Bath Abbey',url:'https://en.wikipedia.org/wiki/Bath_Abbey',
        extract:'Look up at the west front of Bath Abbey. Angels climb stone ladders on either side of the great window. The ladders recall a dream traditionally attributed to Oliver King, the bishop who began rebuilding the church around 1500. Inside, look overhead for the delicate fan vaulting that spreads out from the columns like the branches of a tree.'
      }}};
      seeded=true;
      state.items.set(selected.key,selected);
      render();
    }
    if(selected){
      wasExpanded=state.expanded.has(selected.key);
      if(wasExpanded){ state.expanded.delete(selected.key); render(); }
    }
  }
  function action(){
    switch(step){
      case 0:return $('#gpsBtn');
      case 1:return detail ? $('#map .leaflet-popup [data-goto]') : visiblePin(marker()) ? pinElement() : null;
      case 3:return $('#nearbyRange').hidden ? null : $('#nearbyRadius');
      case 4:return currentCard()?.querySelector('[data-act="more"]');
      case 7:return phase ? null : currentCard()?.querySelector('[data-ai="gpt"]');
      case 9:return $('#guideBtn');
      case 10:
        if(phase===1) return $('#gOpenGpt').parentElement;
        if(phase===2) return $('#gPaste');
        if(phase===3) return $('#gFileBtn');
        return $('#gFocusRow').hidden ? null : $('#gFocus');
    }
  }
  function highlight(){
    if(step===2 || step===5) return currentCard();
    if(step===6) return currentCard()?.querySelector('.actions');
    if(step===7 && phase) return currentCard()?.querySelector('.ask-ai');
    if(step===3 && !$('#nearbyRange').hidden) return $('#nearbyRange label');
    if(step===8) return $('#herePop');
    if(step===11) return $('#modeBtn .mt-n');
    if(step===10 && !phase) return $('#gFocusRow').hidden ? $('#gCreateBtn') : $('#gFocusRow');
    return action();
  }
  function layout(){
    if(!dialog.open) return;
    if(selected && step>=2 && step<=7 && step!==3 && !currentCard()){
      cleanPlace();
      waiting=false;
      return draw(1);
    }
    if(step===1 && selected && !detail && currentCard()){
      const n=marker()?.num;
      if(n && visiblePin(marker()) && $('#tourTitle').textContent!=='Tap the glowing '+n) return draw(1);
    }
    const el=highlight();
    allow(action());
    const w=dialog.clientWidth,h=dialog.clientHeight,pad=14,gap=18,cw=card.offsetWidth;
    let box=el?.getBoundingClientRect();
    if(box?.width && step===10){
      const sheet=$('#guide .sheet-body');
      const wanted=sheet.getBoundingClientRect().top+$('#guide .sheet-head').offsetHeight+16;
      if(Math.abs(box.top-wanted)>1) sheet.scrollBy({top:box.top-wanted,behavior:'instant'});
      box=el.getBoundingClientRect();
    }
    if(box?.width && step>=2 && step<=7){
      const sc=pageScroller(), wide=sc!==window;
      const top=wide ? $('#panelGrab').getBoundingClientRect().bottom+16 : 26;
      const room=wide ? sc.getBoundingClientRect().bottom-top-12 : Math.max(74,h-(step===7 ? 418 : 344));
      const clip=Math.min(box.height,room);
      const aligned=top+Math.max(0,room-clip);
      const desired=wide ? top+Math.max(0,(room-clip)/2) :
        [4,6,7].includes(step) ? Math.min(aligned,h*.47) : top+Math.max(0,Math.min(84,(room-clip)/2));
      const delta=box.top-desired;
      if(Math.abs(delta)>1) sc.scrollBy({top:delta,behavior:'instant'});
      box=el.getBoundingClientRect();
      box={left:box.left,right:box.right,width:box.width,top:box.top,height:clip};
    }
    let x=(w-cw)/2, y=pad, space=h-2*pad, mode='center';
    if(box?.width && box.top>=0 && box.top+box.height<=h){
      const bottom=box.top+box.height;
      const panelRight=exploreLayout.wide && step>=2 && step<=7 ? $('main').getBoundingClientRect().right : 0;
      if(step===1 && exploreLayout.wide && box.left>=cw+gap+pad){
        x=pad; mode='side';
      }else if(panelRight && panelRight+gap+cw+pad<=w){
        x=panelRight+gap; mode='side';
      }else if(box.right+gap+cw+pad<=w || box.left>=cw+gap+pad){
        x=box.right+gap+cw+pad<=w ? box.right+gap : box.left-gap-cw;
        mode='side';
      }else if(box.top>h-bottom){
        space=box.top-gap-pad; mode='above';
      }else{
        y=bottom+gap; space=h-y-pad; mode='below';
      }
      const extra=box.width<44 ? 8 : 3;
      Object.assign(target.style,{left:box.left-extra+'px',top:box.top-extra+'px',width:box.width+2*extra+'px',height:box.height+2*extra+'px'});
    }else Object.assign(target.style,{left:'-100px',top:'0',width:'1px',height:'1px'});
    card.style.maxHeight=space+'px';
    if(mode==='above') y=pad+space-card.offsetHeight;
    if(mode==='center') y=(h-card.offsetHeight)/2;
    if(mode==='side') y=Math.max(pad,Math.min(h-pad-card.offsetHeight,box.top+box.height/2-card.offsetHeight/2));
    Object.assign(card.style,{left:x+'px',top:y+'px'});
  }
  function position(){
    if(!dialog.open) return;
    cancelAnimationFrame(frame);
    frame=requestAnimationFrame(layout);
  }
  function waitForPin(){
    const deadline=Date.now()+4000;
    function check(){
      if(!dialog.open || step!==1) return;
      if(state.nearby?.length || !state.loading || Date.now()>=deadline){
        choosePlace();
        draw(1);
      }else timer=setTimeout(check,180);
    }
    timer=setTimeout(check,350);
  }
  function closeGuide(){
    $('#guide').open=false;
    if(guideTopic){guideTopic.checked=true;guideTopic=null;}
    delete state.introFocus;
    focusOptions();
  }
  function draw(i,part=0){
    clearTimeout(timer);
    if(step===10 && i!==10) closeGuide();
    if(step===8 && i!==8) hereClose();
    if(i!==1 && i!==2) releasePin();
    if(i===1 && selected) holdPin();
    if(i===4 && !currentCard()){
      cleanPlace();
      choosePlace();
      if(!currentCard()){ waiting=false; return draw(1); }
    }
    step=i;
    phase=part;
    if(i===8 && $('#herePop').hidden) hereOpen();
    if(i===1) pageScroller().scrollTo({top:0,behavior:'instant'});
    if(i===2 && exploreLayout.wide) exploreLayout.open('full');
    if(i===4 && selected && state.expanded.delete(selected.key)) render();
    if(i===10 && !$('#guide').open){
      state.introFocus='';
      guideTopic=$('input[name="gTopic"]:checked');
      $('input[name="gTopic"][value="land"]').checked=true;
      openGuide();
      $('#guide .sheet-body').scrollTop=0;
    }
    const number=marker()?.num || currentCard()?.querySelector('.num')?.textContent;
    const gpt=ASK_AI.gpt.icon;
    let title,text,label='Next',doIt=false,extra='';   // doIt: the reader must tap the glowing thing; no button does it for them (3.81.2, the owner)
    switch(i){
      case 0:
        title='Welcome, explorer';
        text='<p>Wander finds the history hiding around you. Learn the basics in about two minutes by trying them yourself: just tap whatever glows.</p>'+
          (state.pos?'<button data-choice="current">Use the spot already on my map</button>':'')+
          '<button data-choice="sample">Try it in Bath, England</button><p role="status" id="tourMsg"></p>';
        label='Use my location';
        break;
      case 1:
        if(!selected || !currentCard()){
          title='Looking for places nearby…';
          text='<p>Every number on the map is a place worth a look.</p>';
          if(!selected && !waiting){
            waiting=true; waitForPin();
          }else{
            text+='<p>Nothing turned up here yet. Try Bath instead.</p>';
          }
          label=sample?'Choose a spot':'Try Bath instead';
        }else if(detail){
          title='Open its card';
          text='<p>Tap <b>Show details</b> to see '+name()+' in the list.</p>';
          doIt=true;;
        }else if(visiblePin(marker())){
          title='Tap the glowing '+number;
          text='<p>Each number on the map is a place. This one is <b>'+name()+'</b>.</p>';
          doIt=true;;
        }else{
          title='Meet place '+number;
          text='<p>Each number on the map is a place. This one is <b>'+name()+'</b>.</p>';
          label='Show me';
        }
        break;
      case 2:
        title='This is its card';
        text='<p>Same number as on the map. The arrow points the way and shows how far it is.</p>';
        break;
      case 3:
        title='How far to look';
        text=action()?'<p>Tap the distance to search a wider or smaller area. Wider means more places.</p>':'<p>The distance above the list sets how far Wander looks.</p>';
        break;
      case 4:
        title='Read the story';
        text='<p>Tap <b>More</b> to open the full card for '+name()+'.</p>';
        doIt=true;;
        break;
      case 5:   // 3.81.3, the owner: after More, a moment to see what it opened
        title='The full story';
        text='<p>Here’s everything Wander knows about '+name()+'. <b>Less</b> folds it away again.</p>';
        break;
      case 6:
        title='Handy buttons';
        text='<p><b>Map</b> finds it on the map, <b>Google Maps</b> gives walking directions and <b>Seen</b> ticks it off in your journal.</p>';
        label='Next: the best part';
        break;
      case 7:
        if(!phase){
          title='Unlock the full story';
          text='<p>Wander’s best trick: tap <span class="tour-ico">'+gpt+'</span> <b>ChatGPT</b> for an illustrated guide to '+name()+'.</p><p class="tour-free">Free · no paid plan needed</p>';
          doIt=true;;
        }else{
          const chip=(svg,t)=>'<li><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+svg+'</svg>'+t+'</li>';
          title='One tap gets you';
          text='<ul class="tour-gets">'+
            chip('<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="11" r="2"/><path d="m21 17-5-5-8 7"/>','Old and new photos')+
            chip('<path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2z"/><path d="M9 4v14M15 6v14"/>','A map of nearby sights')+
            chip('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>','A timeline')+
            chip('<path d="M4 5h16v11H8l-4 4z"/>','Stories and legends')+
            '</ul><p>Plus things to look for, and you can keep asking questions. Nothing to set up. The little arrow beside the icon picks a quick look or a deeper dive.</p>';
          extra='<a class="tour-try" data-act="ask" data-ai="gpt" data-key="'+esc(selected.key)+'" href="https://chatgpt.com/" target="_blank" rel="noopener">'+gpt+'Try it for real</a>';
          label='Keep going';
        }
        break;
      case 8:
        title='No card? Ask anyway';
        text='<p>This button asks ChatGPT about exactly where you’re standing: a sign, an old building, anything. You can add a photo too.</p><p>To ask about somewhere else, press and hold the map.</p>';
        break;
      case 9:
        title='Want even more places?';
        text='<p>The <b>AI guide</b> (the sparkles) researches a whole area and adds new pins to your map.</p>'+
          '<button data-choice="guide">Show me now</button><p class="tour-free">Or tap Next to finish the tour.</p>';
        break;
      case 10:   // the AI guide, a bonus branch from 9 (3.81.2, the owner); practice taps here open and import nothing
        if(phase===0){
          title='1. Pick what to research';
          text='<p>Leave <b>Focus</b> on Everything, or pick a topic'+(state.mode==='history'?' like <b>Ghost towns &amp; lost places</b>':'')+'. Wander writes the whole request for you.</p>';
        }else if(phase===1){
          title='2. Send it to ChatGPT';
          text='<p>Tap <b>Open in ChatGPT</b>. The chat opens with the request already typed: press Send and wait for the full reply.</p><p class="tour-free">Claude works too. In the tour nothing is sent.</p>';
          doIt=true;
        }else if(phase===2){
          title='3. Bring the reply back';
          text='<p>In the chat, tap <b>Copy</b> on the reply’s code block. Come back here, open the sparkles and tap <b>Paste guide</b>.</p><p class="tour-free">Long replies come in parts: type any message in the chat for the next one and paste each.</p>';
          doIt=true;
        }else{
          title='4. Or use a file';
          text='<p>If the chat gives you a file to download, save it, then tap <b>Import file</b> and pick it.</p><p>New places appear on your map, and <b>My guides</b> keeps them for next time.</p>';
          label='Finish';
        }
        break;
      case 11:
        title='You’re ready to wander!';
        text='<div class="tour-done" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12 5 5 9-10"/></svg></div>'+
          tip('#modeBtn .mt-n','Nature mode','Tap the leaf for wildlife, rocks and landscapes.')+
          tip('[data-tool="then"]','Then and now','The clock finds places that have vanished.')+
          tip('#layerBtn','Map styles','Satellite, terrain and old maps.')+
          tip('#settingsBtn','Settings','Take this tour again any time.');
        label='Start exploring';
    }
    if(cheer) text='<p class="tour-cheer" role="status">Nice! You did it.</p>'+text;
    cheer=false;
    const order=['0','1','2','3','4','5','6','7.0','7.1','8','9','11'];
    const bonus=i===10, steps=bonus?['','','','']:order;
    const at=bonus?part+1:order.indexOf(i===7?'7.'+part:String(i))+1;
    $('#tourDots').innerHTML=steps.map((_,k)=>'<i'+(k<at?' class="on"':'')+'></i>').join('');
    $('#tourCount').textContent=(bonus?'AI guide · ':'')+at+' of '+steps.length;
    $('#tourExtra').innerHTML=extra;
    next.hidden=doIt;
    $('#tourWait').hidden=!doIt;
    $('#tourWait').textContent=doIt?'Your turn: tap the glow':'';
    target.classList.toggle('pulse',doIt);
    $('#tourTitle').textContent=title;
    body.innerHTML=text;
    next.textContent=label;
    next.disabled=false;
    back.hidden=i===0;
    $('#tourText').scrollTop=0;
    layout();
    $('#tourTitle').focus({preventScroll:true});
    position();
  }
  function select(lat,lon,isSample){
    ++request;
    locating=false;
    sample=isSample;
    state.place='';
    setManual(lat,lon);
    render();
    begin();
  }
  function locate(){
    if(locating) return;
    const token=++request;
    const failed=()=>{
      if(token!==request) return;
      locating=next.disabled=false;
      $('#tourMsg').textContent='Location unavailable. Try Bath instead, or allow location access and try again.';
      position();
    };
    locating=next.disabled=true;
    $('#tourMsg').textContent='Finding your location…';
    position();
    if(!navigator.geolocation) return failed();
    navigator.geolocation.getCurrentPosition(p=>{
      if(token===request) select(p.coords.latitude,p.coords.longitude,false);
    },failed,{timeout:12000,maximumAge:30000});
  }
  let waiting=false;
  function start(settings){
    fromSettings=settings;
    store.set('tourSeen',1);
    $('#settings').open=false;
    selected=null;
    detail=sample=locating=false;
    dialog.show();
    draw(0);
  }
  function begin(){
    detail=waiting=false;
    draw(1);
  }
  function pinTap(){
    if(!exploreLayout.wide && !detail && visiblePin(marker())){
      marker().fire('click');
      detail=true;
      draw(1);
    }else{
      M.map?.closePopup();
      detail=false;
      draw(2);
    }
  }
  function finish(done){
    ++request;
    clearTimeout(timer);
    cancelAnimationFrame(frame);
    dialog.close();
    if(location.hash==='#tour') history.replaceState(history.state,'',location.pathname+location.search);
    unlock();
    if(step===10) closeGuide();
    if(step===8) hereClose();
    M.map?.closePopup();
    cleanPlace();
    if(done===true && store.set('tourDone',Date.now())) badgeCheck();   // the Tour complete badge pops up
    if(fromSettings){$('#settings').open=true;$('#tourAgain').focus();}
  }
  $('#tourStart').onclick=()=>start(false);
  $('#tourAgain').onclick=()=>start(true);
  $('#tourExit').onclick=finish;
  next.onclick=()=>{
    if(step===0) return locate();
    if(step===1){
      if(!selected || !currentCard()){
        if(!selected && state.nearby?.length){choosePlace();if(selected) return draw(1);}
        cleanPlace();
        if(sample) return draw(0);
        return select(51.3814,-2.3595,true);
      }
      return pinTap();
    }
    if(step===7 && !phase) return draw(7,1);
    if(step===9) return draw(11);
    if(step===10) return phase<3 ? draw(10,phase+1) : draw(11);
    if(step===11) return finish(true);
    draw(step+1);
  };
  back.onclick=()=>{
    if(phase) return draw(step,phase-1);
    if(step===8) return draw(7,1);
    if(step===10 && !phase) return draw(9);
    if(step===11) return draw(9);
    if(step===5) return draw(4);
    if(step===1 && detail){M.map?.closePopup();detail=false;return draw(1);}
    if(step===1) cleanPlace();
    draw(step-1);
  };
  body.onclick=e=>{
    const {choice}=e.target.dataset;
    if(choice==='sample') select(51.3814,-2.3595,true);
    if(choice==='current'){++request;locating=false;begin();}
    if(choice==='guide') draw(10);
  };
  // Intercept outbound links before the app prepares them. Let More run its
  // regular handler, then locate the expanded card again after the DOM changes.
  function gate(e){
    if(!dialog.open || dialog.contains(e.target)) return;
    const allowed=active?.contains(e.target);
    if(allowed && (step===3 || (step===10 && !phase))) return;
    if(allowed && step===4){
      if(e.type==='click') queueMicrotask(()=>{ if(dialog.open && step===4){ cheer=true; draw(5); } });   // 3.81.3: a pause on the opened card
      return;
    }
    e.stopImmediatePropagation();
    if(e.type!=='pointerdown' || !allowed) e.preventDefault();
    if(allowed && e.type==='click'){ if(step===9) return draw(10); cheer=true; next.click(); }   // the sparkles at 9 open the AI guide branch
  }
  for(const kind of ['pointerdown','click','auxclick','contextmenu']) window.addEventListener(kind,gate,true);
  window.addEventListener('keydown',e=>{
    if(!dialog.open) return;
    if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();finish();}
    else if(active?.contains(e.target) && (step===1 || step===7) && ['Enter',' '].includes(e.key)){
      e.preventDefault();e.stopImmediatePropagation();next.click();
    }
  },true);
  window.addEventListener('change',e=>{
    if(!dialog.open || e.target!==active || step!==10 || phase) return;
    e.stopImmediatePropagation();
    state.introFocus=active.value;
    updateGuideSheet();
    body.textContent='You chose '+active.selectedOptions[0].textContent+'. Wander prepares the research request for you. Next, see where to send it.';
    position();
  },true);
  new ResizeObserver(position).observe(card);
  const trackMap=()=>M.map?.on('move zoomend',position);
  if(M.map) trackMap();
  else new MutationObserver((_,watch)=>{if(M.map){trackMap();watch.disconnect();}}).observe($('#map'),{childList:true});
  const observer=new MutationObserver(position);
  for(const el of [$('#listWrap'),$('#areaWrap'),$('#map'),$('#guide')]){
    observer.observe(el,{childList:true,subtree:true});
  }
  window.addEventListener('resize',position);
  window.addEventListener('scroll',position,true);
  // A first visit (nothing seen, no saved place, never toured) opens the tour's welcome by itself. Not under automation
  // (navigator.webdriver) unless the address asks with ?firsttour, or every test would open on it.
  const firstTime=()=>!store.get('tourSeen') && !store.get('tourDone') && !state.pos && $('#heroTitle') && !SEEN.length && !location.hash
    && (!navigator.webdriver || /[?&]firsttour\b/.test(location.search));
  if(location.hash==='#tour' || firstTime()) start(false);
}
