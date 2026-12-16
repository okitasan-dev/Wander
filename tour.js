// Optional guided introduction. The dialog keeps the app inert while practice taps
// on highlighted controls advance the tour without opening a chat or creating a guide.
function setupTour(){
  const dialog = $('#walkthrough'), target = $('#tourTarget'), card = $('#tourCard');
  const body = $('#tourBody'), next = $('#tourNext'), back = $('#tourBack');
  const questions = ['What’s interesting near me?', 'What can I see on a five-minute walk?', 'What was here 100 years ago?'];
  let step, request = 0, question, sample, gps, locating, fromSettings, frame;
  const spot = () => sample ? 'Bath Abbey, England' : state.place || (gps || !state.manual ? 'Your location' : 'Your selected spot');
  const example = (label, text) => '<div class="example"><small>'+label+'</small>'+text+'</div>';
  function practiceReply(){
    const nearest = state.nearby?.find(row=>seenName(row.it) && row.d<=400);
    if(question===2) return 'I’d start with an old street map and compare the street names and building outlines with today’s map. Can you see a street name or a date on a building?';
    if(nearest){
      const name = esc(seenName(nearest.it));
      return name+' is about '+esc(fmtDist(nearest.d))+' away in a straight line. Would you like to know more about it?';
    }
    if(sample) return 'Bath Abbey is beside the Roman Baths. Look up at the west front of the abbey to see angels climbing stone ladders.';
    return question===1 ? 'A five-minute walk usually covers about a quarter of a mile. What street or landmark can you see nearby?' : 'Tell me what catches your eye. A street sign, a building name or a photo can help me identify it.';
  }
  function layout(){
    if(!dialog.open) return;
    const w = dialog.clientWidth, h = dialog.clientHeight;
    const pad = 14, gap = 18, cw = card.offsetWidth;
    let el = [$('#gpsBtn'),$('#map'),$('#hereBtn'),$('#herePop .spot-ai[data-ai="gpt"]'),null,$('#guideBtn'),null][step];
    if(step === 1 && (!M.map || !el.offsetHeight)) el = $('#placeForm');
    let box = el?.getBoundingClientRect();
    if(step === 1 && M.map && el === $('#map')){
      const p = M.map.latLngToContainerPoint([state.pos.lat,state.pos.lon]);
      box = {left:box.left+p.x-36, top:box.top+p.y-36,width:72,height:72};
    }
    let x = (w-cw)/2, y = pad, space = h-2*pad, mode = 'center';
    if(box && box.width && box.top >= 0 && box.top+box.height <= h){
      const r = box.left+box.width, b = box.top+box.height;
      const avoid = step === 3 ? $('#herePop').getBoundingClientRect() : box;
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
  function draw(i){
    step=i;
    if(i===1) pageScroller().scrollTo({top:0});
    if(!$('#herePop').hidden) hereClose();
    const locationName=esc(spot());
    const steps=[
      ['Start where you are', '<p>The highlighted button finds your location. Allow one location check to see nearby places on the map.</p><p>Your choice opens a map and searches nearby sources. Nothing goes to AI during the tour.</p>'+
        (state.pos?'<button data-choice="current">Use the spot already on my map</button>':'')+
        '<button data-choice="sample">Try Bath, England instead</button><p role="status" id="tourMsg"></p>', 'Use my location'],
      ['Read the map',example('YOUR STARTING POINT',locationName)+
        '<p>The dot marks your starting point. Numbered pins match the list below or beside the map. The nearest places come first.</p><p>Tap a number to find its card. Change the distance above the list to look farther away.</p>', 'Next'],
      ['What’s here?', '<p>Curious about a building or a view? Tap the highlighted <b>pin with a question mark</b> to ask about your spot, even if it has no numbered pin.</p>'+
        '<p>Press and hold a spot on the map (or right-click on a computer) to ask about it. You can also tap ChatGPT on a place card.</p>', 'Try What’s here?'],
      ['Ask about this spot', '<p>Choose a practice question. Wander adds the location for you. In the app you can also leave the question blank.</p>'+
        questions.map((q,j)=>'<button data-q="'+j+'" aria-pressed="'+(j===question)+'">'+q+'</button>').join('')+
        '<p>Tap the highlighted ChatGPT symbol to preview a chat.</p>', 'Preview chat'],
      ['Keep the conversation going',example('YOU · '+locationName,questions[question])+
        example('SAMPLE REPLY · NO AI CALLED',i===4 ? practiceReply() : '')+
        '<p>ChatGPT opens with your question and the spot’s location. Press Send if asked. Read the answer there or ask a follow-up. There’s no file to bring back.</p>'+
        '<p>You can use free ChatGPT, subject to usage limits. Choose Instant if available.</p>'+
        '<p>In Wander, opening ChatGPT shares the selected spot and your question with it. This preview stays here.</p>', 'Next'],
      ['Save a whole area', '<p>Use <b>AI guide</b> when you want discoveries saved on the map. Try a Quick search for a neighborhood you know.</p>'+
        '<details><summary>How do I make a guide?</summary><ol><li>Choose the area and a subject in Create guide.</li><li>Open the request in ChatGPT and send it.</li><li>Download the guide file it creates.</li><li>Return to Wander and choose Import file. Find it again in My guides.</li></ol></details>', 'Next'],
      ['More to explore', '<p><b>History and Nature</b><br>Switch between local stories and the natural world.</p><p><b>Then and now</b><br>Tap the clock in History to find vanished places.</p><p><b>Map layers</b><br>Try satellite imagery or show saved guide places.</p><p><b>Day trips</b><br>Browse places a little farther away.</p><p>Replay this tour at the end of Settings.</p>', 'Finish tour']
    ];
    if(i===3){
      hereOpen();
      $('#herePop .spot-q').value=questions[question];
    }
    $('#tourCount').textContent='WANDER  ·  '+(i+1)+' of '+steps.length;
    $('#tourTrack').style.setProperty('--progress',(i+1)*100/steps.length+'%');
    $('#tourTitle').textContent=steps[i][0];
    body.innerHTML=steps[i][1];
    next.textContent=steps[i][2];
    next.disabled=false;
    back.hidden=i===0;
    target.disabled=![0,2,3,5].includes(i);
    target.setAttribute('aria-label',i===5?'Show guide steps':next.textContent);
    $('#tourText').scrollTop=0;
    layout();
    $('#tourTitle').focus({preventScroll:true});
    position();
  }
  function select(lat,lon,isSample){
    ++request;
    locating=false;
    sample=isSample;
    gps=!sample;
    state.place='';
    setManual(lat,lon);
    render();
    draw(1);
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
    question=0;
    sample=gps=locating=false;
    dialog.showModal();
    draw(0);
  }
  $('#tourStart').onclick=()=>start(false);
  $('#tourAgain').onclick=()=>start(true);
  $('#tourExit').onclick=()=>dialog.close();
  next.onclick=()=>step===0?locate():step===6?dialog.close():draw(step+1);
  back.onclick=()=>draw(step-1);
  target.onclick=()=>step===5?body.querySelector('summary').click():next.click();
  body.onclick=e=>{
    const {choice,q}=e.target.dataset;
    if(choice==='sample') select(51.3814,-2.3587,true);
    if(choice==='current'){++request;locating=false;draw(1);}
    if(q!=null){
      question=Number(q);
      body.querySelectorAll('[data-q]').forEach(b=>b.setAttribute('aria-pressed',String(b===e.target)));
      $('#herePop .spot-q').value=questions[question];
    }
  };
  dialog.onclose=()=>{
    ++request;
    hereClose();
    if(fromSettings){$('#settings').open=true;$('#tourAgain').focus();}
  };
  new ResizeObserver(position).observe(card);
  window.addEventListener('resize',position);
}
