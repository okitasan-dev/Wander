// Optional guided introduction. The dialog keeps the app inert while practice taps
// on highlighted controls advance the tour without opening a chat or creating a guide.
function setupTour(){
  const dialog = $('#walkthrough'), target = $('#tourTarget'), card = $('#tourCard');
  const body = $('#tourBody'), next = $('#tourNext'), back = $('#tourBack');
  let step, request=0, sample, locating, fromSettings, frame, timer, selected, pin, number, detail;
  const example = (label,text) => '<div class="example"><small>'+label+'</small>'+text+'</div>';
  const name = () => esc(bestVersion(selected).v.title);
  const excerpt = () => selected.ai?.summary || bestVersion(selected).v.extract || selected.summary || '';
  const pinElement = () => pin?.getElement()?.querySelector('.pin');
  function visiblePin(marker){
    const el=marker?.getElement()?.querySelector('.pin');
    if(!el || !el.isConnected || !el.offsetWidth) return false;
    const r=el.getBoundingClientRect(), bounds=$('#map').getBoundingClientRect();
    const panel=exploreLayout.wide ? $('main').getBoundingClientRect() : null;
    return r.left>12 && r.right<innerWidth-12 && r.top>Math.max(100,bounds.top+16)
      && r.bottom<Math.min(innerHeight-90,bounds.bottom-16)
      && (!panel || r.left>panel.right+12 || r.bottom<panel.top);
  }
  function choosePlace(){
    const rows=(state.nearby || []).filter(r=>r.it.versions && bestVersion(r.it).v?.title);
    const row=rows.find(r=>visiblePin(M.pins.get(r.it.key))) || rows[0];
    if(row){
      selected=row.it;
      pin=M.pins.get(selected.key);
      number=pin?.num || state.nearby.indexOf(row)+1;
    }else{
      // Never insert a fictional local record into the map, history or saved guides.
      pin=null;
      number=1;
      selected={key:'tour-bath',lat:51.3814,lon:-2.3587,versions:{[state.userLang]:{
        title:'Bath Abbey',url:'https://en.wikipedia.org/wiki/Bath_Abbey',
        extract:'Look up at the west front of Bath Abbey. Angels climb stone ladders on either side of the great window. The ladders recall a dream traditionally attributed to Oliver King, the bishop who began rebuilding the church around 1500. Inside, look overhead for the delicate fan vaulting that spreads out from the columns like the branches of a tree.'
      }}};
    }
  }
  // Use the real card renderer, but keep practice actions isolated from live links,
  // the Seen list, map searches and the user's expanded cards.
  function practiceCard(expanded,focus){
    const box=document.createElement('div');
    box.className='practice';
    box.innerHTML=cardHTML(selected,{num:number,expanded});
    const more=box.querySelector('[data-act="more"]'), gpt=box.querySelector('[data-ai="gpt"]');
    const active=focus==='more'?more:focus==='chat'?gpt:null;
    if(selected.key==='tour-bath' && !sample) box.querySelector('.meta').textContent='Example distance · 300 ft north';
    if(focus==='chat'){
      const actions=box.querySelector('.actions');
      box.replaceChildren(actions);
    }
    for(const el of box.querySelectorAll('[data-key],[id]')){
      el.removeAttribute('data-key'); el.removeAttribute('id');
    }
    for(const el of box.querySelectorAll('a,button,input,select,summary')){
      el.removeAttribute('href'); el.removeAttribute('target');
      el.removeAttribute('data-act'); el.removeAttribute('data-seen');
      if(el!==active) el.inert=true;
    }
    if(active){
      active.classList.add('try-it');
      active.dataset.practice=focus;
      if(active===gpt){
        const btn=document.createElement('button');
        btn.className=gpt.className;
        btn.dataset.ai='gpt'; btn.dataset.practice=focus;
        btn.setAttribute('aria-label','Preview ChatGPT for this place');
        btn.innerHTML=gpt.innerHTML;
        gpt.replaceWith(btn);
      }
    }
    if(expanded && !excerpt()){
      const note=document.createElement('p');
      note.textContent='This entry has a short listing. More shows extra facts and photos when available.';
      box.querySelector('.actions').before(note);
    }
    return box.outerHTML;
  }
  function layout(){
    if(!dialog.open) return;
    const w=dialog.clientWidth,h=dialog.clientHeight,pad=14,gap=18,cw=card.offsetWidth;
    const el=step===0?$('#gpsBtn'):step===1 && !detail && visiblePin(pin)?pinElement():step===7?$('#guideBtn'):null;
    const box=el?.getBoundingClientRect();
    let x = (w-cw)/2, y = pad, space = h-2*pad, mode = 'center';
    if(box && box.width && box.top >= 0 && box.top+box.height <= h){
      const r = box.left+box.width, b = box.top+box.height;
      const avoid = box;
      const top = avoid.top, right = avoid.right || r, left = avoid.left;
      if(right+gap+cw+pad <= w || left >= cw+gap+pad){
        x = right+gap+cw+pad <= w ? right+gap : left-gap-cw;
        mode = 'side';
      }else if(top > h-b){
        space = top-gap-pad; mode = 'above';
      }else{
        y = b+gap; space = h-y-pad; mode = 'below';
      }
      Object.assign(target.style,{left:box.left-3+'px',top:box.top-3+'px',width:box.width+6+'px',height:box.height+6+'px'});
    }else Object.assign(target.style,{left:'-100px',top:'0',width:'1px',height:'1px'});
    if(space<212){space=h-2*pad; y=pad; mode='center';}
    card.style.maxHeight=space+'px';
    if(mode==='above') y=pad+space-card.offsetHeight;
    if(mode==='center') y=(h-card.offsetHeight)/2;
    if(mode==='side') y=Math.max(pad,Math.min(h-pad-card.offsetHeight,box.top+box.height/2-card.offsetHeight/2));
    Object.assign(card.style,{left:x+'px',top:y+'px'});
  }
  function position(){
    cancelAnimationFrame(frame);
    frame=requestAnimationFrame(layout);
  }
  function findPin(){
    const deadline=Date.now()+3500;
    function check(){
      if(!dialog.open || step!==1) return;
      if(state.nearby?.length || !state.loading || Date.now()>=deadline){
        choosePlace();
        draw(1);
      }else timer=setTimeout(check,180);
    }
    timer=setTimeout(check,350);
  }
  function draw(i){
    clearTimeout(timer);
    step=i;
    const fallback=selected?.key==='tour-bath' && !sample;
    const badge=fallback?'<small>PRACTICE PLACE · BATH, ENGLAND</small>':'';
    let title, text, action='Next';
    switch(i){
      case 0:
        title='Start where you are';
        text='<p>Use your location once to explore nearby places, or practice in Bath, England.</p><p>Wander will search its usual map and place services. Nothing goes to AI during the tour.</p>'+
          (state.pos?'<button data-choice="current">Use the spot already on my map</button>':'')+
          '<button data-choice="sample">Try Bath, England instead</button><p role="status" id="tourMsg"></p>';
        action='Use my location';
        break;
      case 1:
        pageScroller().scrollTo({top:0});
        if(!selected){
          title='Finding a place to try…';
          text='<p>Each number on the map matches a place in your list.</p>';
          action='Use a practice pin now';
          findPin();
        }else if(detail){
          title='Open the place card';
          text=badge+example('PIN '+number,name()+'<button data-practice="details" class="try-it">Show details</button>')+
            '<p>On a phone, tap <b>Show details</b> to jump to the matching card.</p>';
          action='Show details';
        }else{
          title='Tap a number to find its card';
          text=(visiblePin(pin)?'':(fallback?'<p>No nearby pin is ready yet. Try this example from Bath.</p>':'<p>Here’s a practice pin like the ones on the map.</p>')+
            '<div class="pin-demo"><button class="try-it" data-practice="pin" aria-label="Open pin '+number+'">'+number+'</button></div>')+
            '<p>Tap <b>'+number+'</b> for <b>'+name()+'</b>. Numbers start with the nearest place.</p>';
          action='Open pin '+number;
        }
        break;
      case 2:
        title='You found card '+number;
        text=badge+'<p>See <b>'+number+'</b> beside the name? The arrow points toward the place. The distance tells you how far away it is.</p>'+
          '<p>Choose a larger distance above the list to look farther away.</p>'+
          '<label class="range-demo">Search <select aria-label="Practice search distance" class="try-it">'+
          [...$('#radius').options].map(o=>'<option value="'+o.value+'" '+(Number(o.value)===state.radius?'selected':'')+'>within '+esc(o.textContent)+'</option>').join('')+
          '</select></label><small id="rangeNote" role="status">Practice only · Your settings stay the same.</small>'+practiceCard(false);
        break;
      case 3:
        title='Take a closer look';
        text=badge+'<p>Tap <b>More</b> on the card to see the longer description, facts or photos available for this place.</p>'+practiceCard(false,'more');
        action='Show more';
        break;
      case 4:
        title='Explore the expanded card';
        text=badge+'<p><b>Less</b> folds the card back up. <b>Article</b> opens the original source. Some cards say <b>Listing</b> instead.</p>'+
          '<p><b>Map</b> finds the pin in Wander. <b>Google Maps</b> opens the place for directions. <b>Seen</b> marks a visit.</p>'+practiceCard(true);
        action='What else can I learn?';
        break;
      case 5:
        title='What did it look like back then?';
        text='<p>Tap <b>ChatGPT</b> to uncover stories, surprising details and even old photos when available.</p>'+
          '<p><b>No paid subscription required.</b> Free usage limits apply.</p>'+practiceCard(false,'chat')+
          '<p>It’s especially fun with places that have vanished. We’ll find those in a moment!</p>';
        action='Preview ChatGPT';
        break;
      case 6:
        title='Ask for the story behind it';
        text=example('PRACTICE QUESTION','What should I look for at '+name()+'? Can you show me photos from different years?')+
          example('SAMPLE · NO CHAT SENT',esc(trimText(excerpt(),230)) || 'Try asking which details survive today and where to find historical photos.')+
          '<p>Wander sends the place details to ChatGPT when you open it outside the tour. Press Send if asked. Read the answer right there. No file to import.</p>'+
          '<p>Choose Instant if available. Use the arrow on the card for <b>Quick look</b> or <b>Explore</b>. Explore can include photos and maps when available. The orange icon opens Claude.</p>';
        action='Find vanished places';
        break;
      case 7:
        title='What stood here before?';
        text='<p>Imagine finding a theater where a parking lot stands today. Tap <b>AI guide</b> to see how to add lost places to your map.</p>'+
          '<details><summary>Show me the steps</summary><ol><li>Choose <b>Vanished places</b> and your area in Create guide.</li><li>Open the request in ChatGPT and send it.</li><li>Download the guide file it creates.</li><li>Return to Wander and choose <b>Import file</b>. Find your guide again in My guides.</li></ol></details>'+
          '<p>In History, tap the clock and choose <b>Vanished</b> to see only lost places. Check the dates on each card.</p>';
        break;
      case 8:
        title='Keep exploring';
        text='<p><b>What’s here?</b><br>Use the question-mark pin for a spot without a card. Hold the map or right-click to pick a different spot.</p><p><b>Nature</b><br>Switch from history to the landscape and wildlife nearby.</p><p><b>Map layers</b><br>Try satellite imagery or show saved guide places.</p><p><b>Day trips</b><br>Look a little farther away.</p><p>Replay this tour at the end of Settings.</p>';
        action='Finish tour';
    }
    $('#tourCount').textContent='WANDER  ·  '+(i+1)+' of 9';
    $('#tourTrack').style.setProperty('--progress',(i+1)*100/9+'%');
    $('#tourTitle').textContent=title;
    body.innerHTML=text;
    next.textContent=action;
    next.disabled=false;
    back.hidden=i===0;
    target.disabled=!(i===0 || (i===1 && selected && !detail) || i===7);
    target.setAttribute('aria-label',i===7?'Show guide steps':action);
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
  function start(settings){
    fromSettings=settings;
    $('#settings').open=false;
    selected=pin=null; detail=false;
    sample=locating=false;
    dialog.showModal();
    draw(0);
  }
  $('#tourStart').onclick=()=>start(false);
  $('#tourAgain').onclick=()=>start(true);
  $('#tourExit').onclick=()=>dialog.close();
  function begin(){
    selected=pin=null;
    detail=false;
    draw(1);
  }
  next.onclick=()=>{
    if(step===0) return locate();
    if(step===1 && !selected){ choosePlace(); return draw(1); }
    if(step===1 && !detail && !exploreLayout.wide){detail=true;return draw(1);}
    if(step===8) return dialog.close();
    draw(step+1);
  };
  back.onclick=()=>{
    if(step===1 && detail){detail=false;return draw(1);}
    detail=false;
    draw(step-1);
  };
  target.onclick=()=>step===7?body.querySelector('summary').click():next.click();
  body.onchange=e=>{
    if(e.target.matches('.range-demo select')) $('#rangeNote').textContent='Now looking '+e.target.selectedOptions[0].textContent+' in this example. Your real search stays the same.';
  };
  body.onclick=e=>{
    if(e.target.closest('[data-practice]')){ e.stopPropagation(); return next.click(); }
    const {choice}=e.target.dataset;
    if(choice==='sample') select(51.3814,-2.3587,true);
    if(choice==='current'){++request;locating=false;begin();}
  };
  dialog.onclose=()=>{
    ++request;
    clearTimeout(timer);
    if(fromSettings){$('#settings').open=true;$('#tourAgain').focus();}
  };
  if(location.hash==="#tour") start(false);
  new ResizeObserver(position).observe(card);
  window.addEventListener('resize',position);
}
