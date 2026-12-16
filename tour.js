// Coach the live interface. Keep one path through the DOM interactive at a time.
function setupTour(){
  const dialog=$('#walkthrough'), target=$('#tourTarget'), card=$('#tourCard');
  const body=$('#tourBody'), next=$('#tourNext'), back=$('#tourBack');
  let step, selected, sample, locating, fromSettings, frame, timer, request=0;
  let detail, active, wasExpanded, guideTopic, seeded, phase=0, mapView;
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
        if(phase===2) return $('#gPaste').parentElement;
        if(phase===3) return $('#gImportBtn');
        return $('#gFocusRow').hidden ? null : $('#gFocus');
    }
  }
  function highlight(){
    if(step===2 || step===5) return currentCard();
    if(step===6) return currentCard()?.querySelector('.actions');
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
      if(n && visiblePin(marker()) && $('#tourTitle').textContent!=='Tap number '+n) return draw(1);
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
    let title,text,label='Next';
    switch(i){
      case 0:
        title='Start where you are';
        text='<p>Use your location once, or practice in Bath, England. Follow the highlights. Other buttons unlock when you finish or exit.</p><p>Wander looks up nearby places. Nothing goes to AI during the tour.</p>'+
          (state.pos?'<button data-choice="current">Use the spot already on my map</button>':'')+
          '<button data-choice="sample">Try Bath, England instead</button><p role="status" id="tourMsg"></p>';
        label='Use my location';
        break;
      case 1:
        if(!selected || !currentCard()){
          title='Finding a nearby card';
          text='<p>Every map number matches a place in the list.</p>';
          if(!selected && !waiting){
            waiting=true; waitForPin();
          }else{
            text+='<p>No matching card is ready. Try a different spot or review your filters.</p>';
          }
          label=sample?'Choose a spot':'Try Bath instead';
        }else if(detail){
          title='Open the place card';
          text='<p>Tap <b>Show details</b> under '+name()+' to jump to its card.</p>';
          label='Show details';
        }else{
          title=visiblePin(marker())?'Tap number '+number:'Find the matching card';
          text='<p>Look for <b>'+name()+'</b>. The same number appears on the map and in the list, starting with the closest place.</p>';
          label='Show card '+number;
        }
        break;
      case 2:
        title='Here’s card '+number;
        text='<p>See the number next to <b>'+name()+'</b>? The arrow points toward it. The distance tells you how far it is from your starting point.</p>';
        break;
      case 3:
        title='Look farther away';
        text=action()?'<p>Tap the distance above the list to change how far Wander searches. Choose a larger distance to see more places. You can change it here anytime.</p>':'<p>In Nearby, the distance above the list controls how far you search. Your current search covers the map area.</p>';
        break;
      case 4:
        title='Take a closer look';
        text='<p>Tap <b>More</b> on the card for '+name()+'. It opens extra details, facts and photos when available.</p>';
        label='Show more';
        break;
      case 5:
        title='The card has opened';
        text='<p>You’re still in the same list. Some places have a longer story than others. <b>Less</b> folds the card back up.</p>';
        label='Show the other buttons';
        break;
      case 6:
        title='Where the buttons take you';
        text='<p><b>Article</b> opens the original source. Some cards say <b>Listing</b> instead.</p><p><b>Map</b> finds the pin in Wander. <b>Google Maps</b> opens directions. <b>Seen</b> marks a visit.</p>';
        label='Discover ChatGPT';
        break;
      case 7:
        if(!phase){
          title='Your own guide to '+name();
          text='<p>Tap the highlighted <b>ChatGPT</b> icon. Wander asks for stories, photos, maps and details to look for, using this place’s name and location.</p><p><b>No paid subscription required.</b> Free limits apply. This tour only previews the request.</p>';
          label='See what it can do';
        }else{
          title='What would you like to discover?';
          text='<p>The arrow next to ChatGPT offers two choices. <b>Quick look</b> gives you highlights and details to spot. <b>Explore</b> asks for a richer illustrated guide.</p>'+
            '<ul><li>Surprising stories, local names, key facts and links to original sources.</li><li>Photo galleries, then-and-now views and an illustrated timeline.</li><li>Interactive maps, diagrams, nearby stops and walking times.</li><li>Easy-to-miss details and follow-up questions you can keep asking in chat.</li></ul>'+
            '<p>Photos and interactive features depend on available sources and chat support. Use Instant if offered. Press Send if asked. Read the answer right there, with no file to import.</p>'+
            '<p>The orange icon asks Claude for a text guide. Try asking about a vanished place once you’ve added one!</p>';
          label='What about unmarked spots?';
        }
        break;
      case 8:
        title='What’s here?';
        text=tip('#hereBtn','No card? Try this pin.','This menu asks about the spot you’re exploring. Hold the map or right-click to pick another spot.')+
          '<p>Ask a question or leave it blank. Choose ChatGPT or Claude, use the camera to ask about a photo, or try <b>What was here before?</b></p>';
        label='Discover more places';
        break;
      case 9:
        title='Add discoveries to your map';
        text='<p>Tap <b>AI guide</b> to research an entire area. Find overlooked landmarks, local stories, walking routes and vanished places.</p><p>A guide can add new pins and fill in details on places already in your list. Revisit it anytime in <b>My guides</b>.</p>';
        label='Open AI guide';
        break;
      case 10:
        if(phase===0){
          title='Choose what to research';
          text='<p>Leave <b>Focus</b> on Everything, or choose a topic'+(state.mode==='history'?' such as <b>Vanished places</b>':'')+'. Wander writes the request for you.</p><p>Start with Quick for a shorter search. Pick Deep dive for more research.</p>';
          label='Show how to send it';
        }else if(phase===1){
          title='Send the request';
          text='<p>Choose <b>Open in ChatGPT</b> or <b>Open in Claude</b>. If the request appears, press Send. If the chat is blank, return to Wander, tap <b>Copy prompt</b>, paste it into your preferred service and send it.</p><p>Wait for the reply. Here, tapping either button only previews the next step.</p>';
          label='How to bring it back';
        }else if(phase===2){
          title='Bring the guide into Wander';
          text='<p>Return to this menu. If you chose <b>Parts to paste</b>, copy each reply block and tap <b>Paste guide</b> for each one.</p><p>For <b>File to download</b>, save the file from the chat, tap <b>Import file</b> and select it. Both options add places directly.</p>';
          label='Show manual paste';
        }else{
          title='Another way to paste';
          text='<p>If your browser blocks pasting, paste a reply block into the box above <b>Add guide</b>, then tap that button. Repeat for each part.</p><p>Your places appear on the map. Find the guide again under <b>My guides</b>.</p>';
        }
        break;
      case 11:
        title='Wander also has a Nature mode!';
        text=tip('#modeBtn .mt-n','Explore with the leaf','Switch from History to local wildlife, geology and landscapes. Tap again to return.')+
          tip('.lg-filtbtn','Filters','Narrow the list to the kinds of places you like.')+
          tip('[data-tool="then"]','Then and now','In History, use the clock to find vanished places. Dates appear on their cards.')+
          tip('#layerBtn','Map layers','Try satellite or terrain views and show saved guide places as you pan.')+
          tip('#lookBtn','Look','Point your phone toward a place to see what’s ahead.')+
          tip('#guideBtn','My guides','Revisit past research, including longer outings and walking tours.')+
          '<p><b>Day trips</b> show places farther away, beyond your nearby search.</p>'+
          tip('#settingsBtn','Settings','Adjust your preferences or take this tour again.');
        label='Finish tour';
    }
    $('#tourCount').textContent='WANDER  ·  '+(i+1)+' of 12';
    $('#tourTrack').style.setProperty('--progress',(i+1)*100/12+'%');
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
  function finish(){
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
    if(step===4 && action()) return action().click();
    if(step===7 && !phase) return draw(7,1);
    if(step===10 && phase<3) return draw(10,phase+1);
    if(step===11) return finish();
    draw(step+1);
  };
  back.onclick=()=>{
    if(phase) return draw(step,phase-1);
    if(step===8) return draw(7,1);
    if(step===11) return draw(10,3);
    if(step===1 && detail){M.map?.closePopup();detail=false;return draw(1);}
    if(step===1) cleanPlace();
    draw(step-1);
  };
  body.onclick=e=>{
    const {choice}=e.target.dataset;
    if(choice==='sample') select(51.3814,-2.3595,true);
    if(choice==='current'){++request;locating=false;begin();}
  };
  // Intercept outbound links before the app prepares them. Let More run its
  // regular handler, then locate the expanded card again after the DOM changes.
  function gate(e){
    if(!dialog.open || dialog.contains(e.target)) return;
    const allowed=active?.contains(e.target);
    if(allowed && (step===3 || (step===10 && !phase))) return;
    if(allowed && step===4){
      if(e.type==='click') queueMicrotask(()=>{ if(dialog.open && step===4) draw(5); });
      return;
    }
    e.stopImmediatePropagation();
    if(e.type!=='pointerdown' || !allowed) e.preventDefault();
    if(allowed && e.type==='click') next.click();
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
  if(location.hash==='#tour') start(false);
}
