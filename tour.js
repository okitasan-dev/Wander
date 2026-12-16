// Coach the live interface. Keep one path through the DOM interactive at a time.
function setupTour(){
  const dialog=$('#walkthrough'), target=$('#tourTarget'), card=$('#tourCard');
  const body=$('#tourBody'), next=$('#tourNext'), back=$('#tourBack');
  const example=(label,text)=>'<div class="example"><small>'+label+'</small>'+text+'</div>';
  let step, selected, sample, locating, fromSettings, frame, timer, request=0;
  let detail, active, wasExpanded, guideTopic, originalRadius, seeded;
  const locked=new Set();
  const currentCard=()=>state.cards?.get(selected?.key)?.el;
  const marker=()=>M.pins.get(selected?.key);
  const pinElement=()=>marker()?.getElement();
  const name=()=>esc(bestVersion(selected).v.title);
  const excerpt=()=>selected.ai?.summary || bestVersion(selected).v.extract || selected.summary || '';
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
      case 7:return currentCard()?.querySelector('[data-ai="gpt"]');
      case 9:return $('#guideBtn');
      case 10:return $('#gFocusRow').hidden ? null : $('#gFocus');
    }
  }
  function highlight(){
    if(step===2 || step===5) return currentCard();
    if(step===6) return currentCard()?.querySelector('.actions');
    if(step===3 && !$('#nearbyRange').hidden) return $('#nearbyRange label');
    if(step===10) return $('#gFocusRow').hidden ? $('#gCreateBtn') : $('#gFocusRow');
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
      if(panelRight && panelRight+gap+cw+pad<=w){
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
    if(space<190){space=h-2*pad; y=pad; mode='center';}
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
    focusOptions();
  }
  function draw(i){
    clearTimeout(timer);
    if(step===10 && i!==10) closeGuide();
    if(step===3 && originalRadius!=null){
      state.radius=originalRadius;
      $('#nearbyRadius').value=String(originalRadius);
      originalRadius=null;
      render();
    }
    step=i;
    if(i===1) pageScroller().scrollTo({top:0,behavior:'instant'});
    if(i===2 && exploreLayout.wide) exploreLayout.open('full');
    if(i===3) originalRadius=state.radius;
    if(i===4 && selected && state.expanded.delete(selected.key)) render();
    if(i===10){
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
        label='Show search distance';
        break;
      case 3:
        title='Look farther away';
        text=action()?'<p>Tap the highlighted distance above the list. Try a larger one to see more of the area. Your original distance returns on the next step.</p>':'<p>In Nearby, the distance above the list controls how far you search. Your current search covers the map area.</p>';
        label='Find More on the card';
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
        title='Travel back in time';
        text='<p>Tap <b>ChatGPT</b> for stories and historic photos when available.</p><p><b>No paid subscription required.</b> Free limits apply.</p><p>Coming up next — discover places that vanished!</p>';
        label='Preview ChatGPT';
        break;
      case 8:
        title='Keep asking questions';
        text=example('PRACTICE QUESTION','What should I look for at '+name()+'? Can you show me old photos?')+
          example('SAMPLE · NOTHING SENT',esc(trimText(excerpt(),180)) || 'Ask about what survives today and where to find old photographs.')+
          '<p>Outside the tour, the icon sends place details to ChatGPT. Press Send if asked and read the answer there. No file to import.</p><p>The small arrow offers Quick look or Explore. Choose Explore for photos and maps when available. The orange icon opens Claude.</p>';
        label='Find vanished places';
        break;
      case 9:
        title='What stood here before?';
        text='<p>Imagine finding a theater where a parking lot stands today. Tap <b>AI guide</b> to see how to add lost places to your map.</p>';
        label='Open AI guide';
        break;
      case 10:
        title='Choose a guide topic';
        text=state.mode==='history'?'<p>Open <b>Focus</b> and choose <b>Vanished places</b>. You can practice here without saving a guide.</p>':'<p>Focus narrows your guide to a topic. In History you can choose Vanished places.</p>';
        text+='<p>For a real guide, send the request to ChatGPT, download its file, then choose <b>Import file</b> in Wander.</p>';
        break;
      case 11:
        title='Keep exploring';
        text='<p><b>Then and now</b><br>Tap the clock in History and choose Vanished to see lost places and their dates.</p><p><b>What’s here?</b><br>Use the question-mark pin for a spot without a card.</p><p><b>Nature</b><br>Explore the landscape and wildlife nearby.</p><p><b>Map layers</b><br>Try satellite imagery or show saved guide places.</p><p>Replay the tour at the end of Settings.</p>';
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
    unlock();
    if(step===10) closeGuide();
    if(originalRadius!=null){
      state.radius=originalRadius;
      $('#nearbyRadius').value=String(originalRadius);
      originalRadius=null;
    }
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
    if(step===11) return finish();
    draw(step+1);
  };
  back.onclick=()=>{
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
    if(allowed && (step===3 || step===10)) return;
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
    if(!dialog.open || e.target!==active || ![3,10].includes(step)) return;
    e.stopImmediatePropagation();
    if(step===3){
      state.radius=Number(active.value);
      render();
      body.textContent='The list now shows loaded places within '+radiusLabel()+'. Next returns to your original distance.';
    }else{
      body.textContent='You chose '+active.selectedOptions[0].textContent+'. In a real search, send the request to ChatGPT, download its guide and choose Import file in Wander. This practice choice won’t be saved.';
    }
    position();
  },true);
  new ResizeObserver(position).observe(card);
  const observer=new MutationObserver(position);
  for(const el of [$('#listWrap'),$('#areaWrap'),$('#map'),$('#guide')]){
    observer.observe(el,{childList:true,subtree:true});
  }
  window.addEventListener('resize',position);
  window.addEventListener('scroll',position,true);
  if(location.hash==='#tour') start(false);
}
