(function(){
  const month=new Date().getMonth();
  const season=month===11||month<=1?"winter":month>=2&&month<=4?"spring":month>=5&&month<=7?"summer":"autumn";
  const root=document.documentElement;
  root.dataset.season=season;
  const symbols={winter:["❄","✧","❅"],spring:["✿","❀","❁"],summer:["✦","✧","☼"],autumn:["🍂","🍁","✧"]};
  function applyPrefs(p){
    if(!p)return;
    if(/^#[0-9a-f]{6}$/i.test(p.accent||""))root.style.setProperty("--accent",p.accent);
    root.dataset.animation=p.animation||"seasonal";
    root.dataset.buttonAnimation=p.buttonAnimation||"glow";
    root.dataset.layout=p.layout||"default";root.dataset.background=p.background||"seasonal";root.dataset.particles=p.particles||"seasonal";root.dataset.ticker=p.ticker===false?"false":"true";root.dataset.rgb=p.particles==="rgb"?"true":"false";
    root.dataset.optimization=p.optimization?"true":"false";root.dataset.secretReward=p.secretReward?"true":"false";root.dataset.style=p.visualStyle||"default";root.dataset.programLanguage=p.programLanguage||"javascript";const audioSettings={buttons:p.buttonSounds!==false,keys:p.keySounds===true,music:p.seasonMusic===true,volume:Number(p.soundVolume??.55),style:p.visualStyle||"default",language:p.programLanguage||"javascript"};try{localStorage.setItem("molly_audio_preferences_v2",JSON.stringify(audioSettings));}catch{}window.dispatchEvent(new CustomEvent("molly:preferences",{detail:audioSettings}));
    const light=p.theme==="light";
    if(root.style.getPropertyValue("--bg")||document.querySelector("meta[name='theme-color']")){
      root.style.colorScheme=light?"light":"dark";
      root.style.setProperty("--bg",light?"#f5f1fa":"#140d20");
      root.style.setProperty("--panel",light?"#fff":"#21152f");
      root.style.setProperty("--ink",light?"#24182d":"#fff5ff");
      root.style.setProperty("--muted",light?"#695b73":"#c7b4d2");
      root.style.setProperty("--line",light?"#35204425":"#ffffff20");
    }
  }
  async function loadPrefs(){
    try{const me=await fetch("/api/auth/me",{credentials:"same-origin",cache:"no-store"}).then(r=>r.json());if(me.authenticated){window.mollyCsrfToken=me.csrfToken;try{if(localStorage.getItem("molly_secret_reward_pending")==="1"){const claim=await fetch("/api/preferences/claim-secret-reward",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json","x-csrf-token":me.csrfToken||""},body:JSON.stringify({score:100})});if(claim.ok){const result=await claim.json();if(result.secretReward)localStorage.removeItem("molly_secret_reward_pending");}}}catch{}const p=await fetch("/api/preferences",{credentials:"same-origin",cache:"no-store"}).then(r=>r.json());applyPrefs(p);}}
    catch{}
    applySiteLayout();makeParticles();makeTicker();
  }
  function applySiteLayout(){const style=document.createElement("style");style.id="molly-live-layout";style.textContent='html[data-layout="compact"] .hero{padding-top:36px;padding-bottom:36px}html[data-layout="compact"] section{padding-top:42px;padding-bottom:42px}html[data-layout="wide"] .wrap{width:min(1320px,calc(100% - 40px))}html[data-layout="centered"] .hero-grid{grid-template-columns:1fr;text-align:center}html[data-layout="centered"] .hero-grid .showcase{margin:28px auto 0}html[data-layout="centered"] .features{grid-template-columns:repeat(2,minmax(0,1fr));max-width:900px;margin-inline:auto}html[data-layout="classic"] .feature{border-radius:14px;background:#21152f}html[data-layout="secret"] .hero-grid{grid-template-columns:1fr 1fr;gap:70px}html[data-layout="secret"] .feature{border:1px solid #ff9ed288;box-shadow:0 0 24px #ff4bd833}html[data-layout="secret"] .wrap{width:min(1180px,calc(100% - 34px))}html[data-background="solid"] body::before{background-image:none!important;background:#171020!important}html[data-background="special"] body::before{background-image:linear-gradient(180deg,rgba(12,8,20,.48),rgba(12,8,20,.72)),url(https://cdn.discordapp.com/attachments/1578097808995782769/1578131068559564933/molly-image-1796326166349.jpg?ex=6b131497&is=6b11c317&hm=a564fcfaf6629b2cf2d64ca29d595e95b69c9ec6dcc453dda92b03f32783a3e0&)!important;background-position:center;background-size:cover;background-repeat:no-repeat}html[data-rgb="true"] #molly-season-particles .molly-season-particle{animation-name:molly-season-fall,molly-rgb-hue;animation-duration:var(--duration),5s;animation-timing-function:linear,ease-in-out;animation-iteration-count:infinite,infinite}html[data-optimization="true"] .molly-home-ticker{display:none!important}@keyframes molly-rgb-hue{0%,100%{color:#ff4bd8;text-shadow:0 0 9px #ff4bd8}33%{color:#48e8ff;text-shadow:0 0 9px #48e8ff}66%{color:#8bff69;text-shadow:0 0 9px #8bff69}}';document.head.append(style);}
  function makeTicker(){if(location.pathname!=="/"||root.dataset.ticker==="false"||root.dataset.optimization==="true")return;const ticker=document.createElement("div");ticker.className="molly-home-ticker";ticker.setAttribute("aria-hidden","true");const line=document.createElement("span");ticker.append(line);document.body.append(ticker);const messages=["♡ Molly · Una compañera para tu comunidad · ¡Que tengas un día increíble! · ✨","Cada pequeño paso ayuda a construir una gran comunidad. ♡","¡Gracias por visitar Molly! Que tengas un día precioso. ✨","Tu comunidad, tus ideas y un mundo de posibilidades. ♡"];let username="";let index=Math.floor(Math.random()*messages.length);function rotate(){line.style.animation="none";void line.offsetWidth;line.textContent=username&&Math.random()<.45?"♡ ¡Hola, "+username+"! Molly está lista para ayudarte. ✨":messages[index++%messages.length];line.style.animation="";}rotate();setInterval(rotate,21000);fetch("/api/auth/me",{credentials:"same-origin",cache:"no-store"}).then(r=>r.json()).then(d=>{if(d?.authenticated&&d.user){username=d.user.globalName||d.user.username||"";rotate();}}).catch(()=>{});}
  function makeParticles(){
    let mode=root.dataset.animation||"seasonal";
    if(mode==="none"||root.dataset.optimization==="true"||root.dataset.particles==="none")return;
    const kind=root.dataset.particles==="rgb"?"sparkles":root.dataset.particles==="soft"?"sparkles":mode==="seasonal"?season:mode;
    const glyphs=kind==="snow"?symbols.winter:kind==="petals"?symbols.spring:kind==="sparkles"?symbols.summer:(symbols[kind]||symbols[season]);
    const optimized=root.dataset.optimization==="true";
    const count=root.dataset.particles==="rgb"?32:optimized?8:24;
    const host=document.createElement("div");host.id="molly-season-particles";host.setAttribute("aria-hidden","true");
    for(let i=0;i<count;i++){
      const item=document.createElement("span");item.className="molly-season-particle";
      item.textContent=root.dataset.particles==="rgb"?["✦","◆","✧","●"][i%4]:glyphs[i%glyphs.length];
      item.style.setProperty("--x",(Math.random()*100)+"%");
      item.style.setProperty("--size",(optimized?8+Math.random()*6:10+Math.random()*12)+"px");
      item.style.setProperty("--duration",(optimized?22+Math.random()*18:13+Math.random()*18)+"s");
      item.style.setProperty("--delay",(-Math.random()*30)+"s");
      item.style.setProperty("--drift",(-70+Math.random()*140)+"px");
      item.style.setProperty("--spin",(Math.random()*540-270)+"deg");
      item.style.setProperty("--alpha",String(optimized ? .35 : .7));
      host.append(item);
    }
    document.body.append(host);
  }

  function initMollyCompanion(){
    if(location.pathname!=="/")return;
    const image=document.querySelector(".bot-art");if(!image)return;const fallbackSrc=image.currentSrc||image.src;
    const stage=document.createElement("div");stage.className="molly-sprite-stage";
    stage.innerHTML='<div class="molly-sprite idle" role="img" aria-label="Molly, mascota animada"></div><div class="molly-3d-bubble" aria-live="polite"></div>';
    image.replaceWith(stage);
    const idleProbe=new Image();idleProbe.onload=()=>{};idleProbe.onerror=()=>{spriteFallback();};idleProbe.src="/assets/molly/idle-breathing.webp";
    function spriteFallback(){if(stage.querySelector(".molly-sprite-fallback"))return;const fallback=document.createElement("img");fallback.className="molly-sprite-fallback idle";fallback.src=fallbackSrc;fallback.alt="Molly";fallback.style.cssText="width:246px;height:384px;max-width:100%;object-fit:contain;object-position:center bottom;filter:drop-shadow(0 14px 20px #12081935);transform-origin:50% 90%";stage.querySelector(".molly-sprite").hidden=true;stage.append(fallback);style.textContent+=".molly-sprite-fallback{animation:molly-fallback-breathe 3.2s ease-in-out infinite}@keyframes molly-fallback-breathe{0%,100%{transform:translateY(0) scale(1)}50%{transform:translateY(-5px) scale(1.015)}}.molly-sprite-fallback.reaction{animation:molly-fallback-reaction .55s ease-in-out 2}@keyframes molly-fallback-reaction{0%,100%{transform:scale(1)}50%{transform:translateY(-12px) scale(1.06)}}.molly-sprite-fallback.dancing{animation:molly-fallback-dance .48s ease-in-out infinite alternate}@keyframes molly-fallback-dance{from{transform:translateY(0) rotate(-3deg)}to{transform:translateY(-12px) rotate(3deg)}}";}
    const style=document.createElement("style");
    style.textContent=`.molly-sprite-stage{position:relative;width:min(340px,82vw);height:430px;z-index:2;display:grid;place-items:end center;overflow:visible;touch-action:pan-y}.molly-sprite{display:block;width:min(246px,72vw);height:auto;aspect-ratio:9/14;max-width:100%;max-height:none;flex:none;background-repeat:no-repeat;background-position:0 0;background-size:700% 100%;image-rendering:auto;filter:drop-shadow(0 14px 20px #12081935);transform-origin:50% 88%;will-change:transform}.molly-sprite.idle{background-image:url('/assets/molly/idle-breathing.webp');background-size:700% 100%;background-position:0 0;animation:molly-idle-breathe 3.6s ease-in-out infinite}.molly-sprite.reaction{background-image:url('/assets/molly/reactions.webp');background-size:700% 100%;animation:molly-sprite-frames .95s steps(7,end) 1,molly-idle-breathe 3.6s ease-in-out infinite}.molly-sprite.dancing{background-image:url('/assets/molly/music-dance.webp');background-size:700% 100%;animation:molly-sprite-frames .9s steps(7,end) infinite,molly-dance-bob 1.1s ease-in-out infinite}.molly-sprite-fallback{object-fit:contain;object-position:center bottom}.molly-sprite-fallback.idle{animation:molly-fallback-breathe 3.6s ease-in-out infinite}.@keyframes molly-sprite-frames{from{background-position:0 0}to{background-position:100% 0}}@keyframes molly-idle-breathe{0%,100%{transform:translateY(0) scale(1)}50%{transform:translateY(-3px) scale(1.012)}}@keyframes molly-dance-bob{0%,100%{transform:translateY(0) rotate(-1deg)}50%{transform:translateY(-5px) rotate(1deg)}}.molly-3d-bubble{position:absolute;top:3%;right:0;max-width:205px;padding:11px 15px;border:1px solid #ffb6d9;border-radius:17px 17px 17px 5px;background:linear-gradient(135deg,#fff9fc,#ffe4f1);color:#8d456a;font:800 13px/1.4 system-ui;box-shadow:0 12px 30px #08031145;opacity:0;transform:translateY(7px);transition:.25s;pointer-events:none}.molly-3d-bubble.show{opacity:1;transform:translateY(0)}@media(max-width:700px){.molly-sprite-stage{height:360px;width:min(300px,90vw)}.molly-sprite{width:min(210px,68vw);height:auto;aspect-ratio:9/14;max-height:none}.molly-3d-bubble{font-size:12px;max-width:165px}}@media(prefers-reduced-motion:reduce){.molly-sprite,.molly-sprite-fallback{animation:none!important}.molly-3d-bubble{transition:none}}`;
    document.head.append(style);
    const sprite=stage.querySelector(".molly-sprite"),bubble=stage.querySelector(".molly-3d-bubble");
    let timer,reactionTimer;
    const greet=message=>{bubble.textContent=message;bubble.classList.add("show");clearTimeout(timer);timer=setTimeout(()=>bubble.classList.remove("show"),3600);};
    const react=()=>{sprite.className="molly-sprite reaction";const fallback=stage.querySelector(".molly-sprite-fallback");if(fallback)fallback.className="molly-sprite-fallback reaction";clearTimeout(reactionTimer);reactionTimer=setTimeout(()=>{sprite.className="molly-sprite idle";if(fallback)fallback.className="molly-sprite-fallback idle";},1050);};
    setTimeout(()=>greet(["¡Holaaa! Qué alegría verte ♡","¡Bienvenido a Molly! ✨","¡Vamos a crear algo bonito!"][Math.floor(Math.random()*3)]),800);
    stage.addEventListener("click",()=>{greet(["¡Hola! ♡","¡Qué gusto verte!","¡Vamos, vamos! ✨"][Math.floor(Math.random()*3)]);react();});
    const channel=(()=>{try{return new BroadcastChannel("molly-music-state")}catch{return null}})();
    if(channel)channel.addEventListener("message",e=>{if(e.data?.type==="playing"){sprite.className=e.data.playing?"molly-sprite dancing":"molly-sprite idle";const fallback=stage.querySelector(".molly-sprite-fallback");if(fallback)fallback.className=e.data.playing?"molly-sprite-fallback dancing":"molly-sprite-fallback idle";}if(e.data?.type==="track")greet("♫ "+(e.data.title||"¡Qué bonita canción!"));});
  }
  function initAudioAndStyles(){
    const root=document.documentElement;
    const audioKey="molly_audio_preferences_v2";
    const readAudio=()=>{try{return JSON.parse(localStorage.getItem(audioKey)||"{}");}catch{return {};}};
    let prefs={buttons:true,keys:false,music:false,volume:.55,style:"default",language:"javascript",...readAudio()};
    prefs.volume=Math.max(0,Math.min(1,Number(prefs.volume??.55)));
    let audio=null,musicTimer=null,musicStarted=false,userInteracted=false,musicStep=0,musicNodes=[];
    const AudioContext=window.AudioContext||window.webkitAudioContext;
    function getAudio(){
      if(!AudioContext)return null;
      if(!audio)audio=new AudioContext();
      if(audio.state==="suspended")audio.resume().catch(()=>{});
      return audio;
    }
    function playTone(frequency,duration=.07,volume=.018,wave="sine"){
      const ac=getAudio();if(!ac)return;
      const oscillator=ac.createOscillator(),gain=ac.createGain(),now=ac.currentTime;
      oscillator.type=wave;oscillator.frequency.setValueAtTime(frequency,now);
      gain.gain.setValueAtTime(.0001,now);
      gain.gain.exponentialRampToValueAtTime(Math.max(.0002,volume*prefs.volume),now+.012);
      gain.gain.exponentialRampToValueAtTime(.0001,now+duration);
      oscillator.connect(gain);gain.connect(ac.destination);
      oscillator.start(now);oscillator.stop(now+duration+.02);
    }
    const melodies={
      winter:[392,493.88,587.33,493.88,440,392,329.63,392,440,493.88,587.33,659.25],
      spring:[523.25,587.33,659.25,783.99,659.25,587.33,523.25,440,493.88,587.33,659.25,587.33],
      summer:[523.25,659.25,783.99,659.25,587.33,698.46,880,698.46,659.25,783.99,987.77,783.99],
      autumn:[392,440,493.88,587.33,493.88,440,392,329.63,349.23,392,440,493.88]
    };
    const pads={
      winter:[[196,246.94,293.66],[174.61,220,261.63],[164.81,207.65,246.94],[146.83,196,220]],
      spring:[[220,277.18,329.63],[196,246.94,293.66],[174.61,220,261.63],[196,246.94,293.66]],
      summer:[[261.63,329.63,392],[220,277.18,329.63],[246.94,311.13,369.99],[196,246.94,293.66]],
      autumn:[[196,246.94,293.66],[164.81,207.65,246.94],[174.61,220,261.63],[146.83,185,220]]
    };
    function stopMusic(){
      if(musicTimer)clearInterval(musicTimer);
      musicTimer=null;
      musicNodes.forEach(node=>{try{node.stop();}catch{}});
      musicNodes=[];
    }
    function note(ac,hz,duration,volume,wave="sine"){
      const osc=ac.createOscillator(),gain=ac.createGain(),now=ac.currentTime;
      osc.type=wave;osc.frequency.setValueAtTime(hz,now);
      gain.gain.setValueAtTime(.0001,now);
      gain.gain.exponentialRampToValueAtTime(volume,now+.045);
      gain.gain.exponentialRampToValueAtTime(.0001,now+duration);
      osc.connect(gain);gain.connect(ac.destination);osc.start(now);osc.stop(now+duration+.04);
      musicNodes.push(osc);osc.onended=()=>{musicNodes=musicNodes.filter(n=>n!==osc);};
    }
    function musicTick(){
      if(!prefs.music||document.hidden){stopMusic();return;}
      const ac=getAudio();if(!ac)return;
      const season=root.dataset.season||"winter";
      const tune=melodies[season]||melodies.winter;
      const chords=pads[season]||pads.winter;
      if(musicStep%12===0){
        const chord=chords[Math.floor(musicStep/12)%chords.length];
        chord.forEach((hz,index)=>note(ac,hz*(index===2?2:1),5.4,.0045,"sine"));
      }
      note(ac,tune[musicStep%tune.length],.52,.012,"triangle");
      if(musicStep%3===0)note(ac,tune[(musicStep+4)%tune.length]/2,.9,.004,"sine");
      musicStep++;
    }
    // La música vive en una ventana independiente para sobrevivir a la navegación entre páginas.
    // Este reproductor local queda como único responsable de la música ambiental.
    function startMusic(){ musicStarted=Boolean(prefs.music); }
    function updateAudioPreferences(next){
      prefs={...prefs,...next};
      try{localStorage.setItem(audioKey,JSON.stringify(prefs));}catch{}
      root.dataset.style=prefs.style||"default";
      root.dataset.programLanguage=prefs.language||"javascript";
      applyProgrammerControls();
      if(prefs.style==="symbolic")applySymbolic();else restoreSymbolic();
      if(!prefs.music)stopMusic();
      else if(userInteracted)startMusic();
    }
    window.addEventListener("molly:preferences",event=>updateAudioPreferences(event.detail||{}));
    function playSound(name="click"){
      if(!prefs.buttons||prefs.volume<=0)return;
      const sounds={
        click:[[660,.045,.014,"sine"],[494,.04,.008,"sine"]],
        hover:[[880,.035,.005,"sine"]],
        open:[[523.25,.07,.012,"sine"],[659.25,.09,.009,"sine"]],
        close:[[659.25,.06,.01,"sine"],[440,.08,.008,"sine"]],
        success:[[523.25,.07,.012,"sine"],[659.25,.07,.012,"sine"],[783.99,.12,.012,"sine"]],
        error:[[220,.11,.014,"triangle"],[164.81,.14,.01,"triangle"]],
        toggle:[[587.33,.045,.01,"sine"],[783.99,.055,.008,"sine"]]
      };
      (sounds[name]||sounds.click).forEach((tone,index)=>setTimeout(()=>playTone(...tone),index*42));
    }
    window.MollySounds={play:playSound,setVolume(value){prefs.volume=Math.max(0,Math.min(1,Number(value)||0));try{localStorage.setItem(audioKey,JSON.stringify(prefs));}catch{}},getVolume(){return prefs.volume;}};
    function soundClick(event){
      const target=event.target instanceof Element?event.target.closest("button,a,[role=button],input[type=button],input[type=submit],summary"):null;
      if(target&&!target.disabled&&target.getAttribute("aria-disabled")!=="true"&&!target.closest("[data-no-sound]")){
        if(target.matches("button[aria-expanded='false'],[data-sound='open']"))playSound("open");
        else if(target.matches("button[aria-expanded='true'],[data-sound='close']"))playSound("close");
        else if(target.matches("[data-sound]"))playSound(target.dataset.sound);
        else if(!target.matches("input[type=checkbox],input[type=radio],select"))playSound("click");
      }
      if(prefs.music)startMusic();
    }
    document.addEventListener("click",soundClick,true);
    document.addEventListener("pointerover",event=>{
      if(!prefs.buttons||!event.isTrusted||!(event.target instanceof Element))return;
      const target=event.target.closest("button,a,[role=button],summary");
      if(target&&!target.disabled&&!target.closest("[data-no-sound]")&&target!==event.relatedTarget&&!target.contains(event.relatedTarget))playSound("hover");
    },{capture:true,passive:true});
    document.addEventListener("change",event=>{
      const target=event.target;
      if(target instanceof Element&&target.matches("input[type=checkbox],input[type=radio],select")&&!target.closest("[data-no-sound]"))playSound("toggle");
    },true);
    document.addEventListener("toggle",event=>{if(event.target instanceof HTMLDetailsElement)playSound(event.target.open?"open":"close");},true);
    document.addEventListener("molly:sound",event=>playSound(event.detail?.name||"click"));
    const originalFetch=window.fetch.bind(window);
    window.fetch=async function(input,init={}){
      const method=String(init.method||(input instanceof Request?input.method:"GET")).toUpperCase();
      const response=await originalFetch(input,init);
      if(["POST","PUT","PATCH","DELETE"].includes(method)){
        try{const requestUrl=new URL(input instanceof Request?input.url:input,location.href);if(requestUrl.origin===location.origin)playSound(response.ok?"success":"error");}catch{}
      }
      return response;
    };
    document.addEventListener("keydown",event=>{
      if(event.repeat||event.ctrlKey||event.metaKey||event.altKey||event.key.length!==1)return;
      if(!(event.target instanceof Element)||event.target.closest("input[type=password],[data-no-key-sound]"))return;
      if(prefs.keys)playTone(790,.035,.008,"triangle");
      if(prefs.music)startMusic();
    },true);
    document.addEventListener("visibilitychange",()=>{
      if(document.hidden)stopMusic();
      else if(prefs.music&&musicStarted)startMusic();
    });
    document.addEventListener("pointerdown",()=>{userInteracted=true;if(prefs.music)startMusic();},{passive:true});
    document.addEventListener("keydown",()=>{userInteracted=true;if(prefs.music)startMusic();},{passive:true});
    const originals=new WeakMap();
    const glyphs=["⌘","⌬","⟡","⟁","⟢","⟣","⧫","⧬","◈","◇","※","⁂","⦿","⌖","⍟","⧖","⋆","⊹"];
    function visitText(rootNode,replace){
      const walker=document.createTreeWalker(rootNode,NodeFilter.SHOW_TEXT,{
        acceptNode(node){
          const parent=node.parentElement;
          if(!parent||!node.nodeValue.trim()||parent.closest("script,style,textarea,input,select,option,[aria-label],[data-no-symbol]"))return NodeFilter.FILTER_REJECT;
          return NodeFilter.FILTER_ACCEPT;
        }
      });
      const nodes=[];while(walker.nextNode())nodes.push(walker.currentNode);
      nodes.forEach(node=>{
        if(replace){
          if(!originals.has(node))originals.set(node,node.nodeValue);
          const source=originals.get(node);
          const length=Math.max(2,Math.min(22,source.trim().length));
          let result="";
          for(let i=0;i<length;i++)result+=glyphs[Math.floor(Math.random()*glyphs.length)]+" ";
          node.nodeValue=result.trim();
        }else if(originals.has(node)){node.nodeValue=originals.get(node);originals.delete(node);}
      });
    }
    function applySymbolic(){visitText(document.body,true);}
    function restoreSymbolic(){visitText(document.body,false);}
    function applyProgrammerControls(){
      const enabled=prefs.style==="programmer";
      const prefix=prefs.language==="python"?">>>":prefs.language==="cpp"?"::":">";
      document.querySelectorAll("button,.btn,[role=button]").forEach(el=>{
        if(enabled)el.setAttribute("data-command-prefix",prefix);
        else el.removeAttribute("data-command-prefix");
      });
    }
    const dynamicObserver=new MutationObserver(records=>{
      for(const record of records)for(const node of record.addedNodes){
        if(node.nodeType===Node.ELEMENT_NODE){
          if(prefs.style==="programmer"){
            if(node.matches?.("button,.btn,[role=button]"))node.setAttribute("data-command-prefix",prefs.language==="python"?">>>":prefs.language==="cpp"?"::":">");
            node.querySelectorAll?.("button,.btn,[role=button]").forEach(el=>el.setAttribute("data-command-prefix",prefs.language==="python"?">>>":prefs.language==="cpp"?"::":">"));
          }
          if(prefs.style==="symbolic")visitText(node,true);
        }else if(node.nodeType===Node.TEXT_NODE&&prefs.style==="symbolic"&&node.parentElement)visitText(node.parentElement,true);
      }
    });
    if(document.body)dynamicObserver.observe(document.body,{childList:true,subtree:true});
    const visualStyle=document.createElement("style");
    visualStyle.id="molly-global-visual-styles";
    visualStyle.textContent=`
      html[data-style="minimal"]{color-scheme:light!important;--bg:#f5eee8;--panel:#fff8f1;--ink:#282321;--muted:#665b55;--line:#282321;--accent:#d9a9b5}
      html[data-style="minimal"] body,html[data-style="minimal"] body::before{background:#f5eee8!important;background-image:none!important;color:#282321!important}
      html[data-style="minimal"] header,html[data-style="minimal"] nav,html[data-style="minimal"] main,html[data-style="minimal"] footer{color:#282321!important}
      html[data-style="minimal"] .panel,html[data-style="minimal"] .card,html[data-style="minimal"] .tile,html[data-style="minimal"] .server-card,html[data-style="minimal"] .post,html[data-style="minimal"] .section,html[data-style="minimal"] .preview,html[data-style="minimal"] aside,html[data-style="minimal"] .feature,html[data-style="minimal"] .hero-card,html[data-style="minimal"] .showcase,html[data-style="minimal"] .dev,html[data-style="minimal"] .stat-card,html[data-style="minimal"] .composer,html[data-style="minimal"] .side,html[data-style="minimal"] .info-card,html[data-style="minimal"] .setting-card,html[data-style="minimal"] .modal,html[data-style="minimal"] .dropdown{background:#fff8f1!important;color:#282321!important;border:2px solid #282321!important;box-shadow:none!important}
      html[data-style="minimal"] button,html[data-style="minimal"] .btn,html[data-style="minimal"] [role=button],html[data-style="minimal"] input,html[data-style="minimal"] select,html[data-style="minimal"] textarea{background:#f6dfe5!important;color:#282321!important;border:2px solid #282321!important;box-shadow:none!important}
      html[data-style="minimal"] p,html[data-style="minimal"] small,html[data-style="minimal"] .muted,html[data-style="minimal"] .meta{color:#665b55!important}
      html[data-style="rgb"] body,html[data-style="rgb"] body::before{background:#050505!important;background-image:none!important;color:#f5f5f5!important}
      html[data-style="rgb"] .panel,html[data-style="rgb"] .card,html[data-style="rgb"] .tile,html[data-style="rgb"] .server-card,html[data-style="rgb"] .post,html[data-style="rgb"] .section,html[data-style="rgb"] .preview,html[data-style="rgb"] aside,html[data-style="rgb"] .feature,html[data-style="rgb"] .hero-card,html[data-style="rgb"] .showcase,html[data-style="rgb"] .dev,html[data-style="rgb"] .stat-card,html[data-style="rgb"] .composer,html[data-style="rgb"] .side,html[data-style="rgb"] .info-card,html[data-style="rgb"] .setting-card,html[data-style="rgb"] .modal,html[data-style="rgb"] .dropdown,html[data-style="rgb"] button,html[data-style="rgb"] .btn,html[data-style="rgb"] [role=button],html[data-style="rgb"] input,html[data-style="rgb"] select,html[data-style="rgb"] textarea{background:linear-gradient(#090909,#090909) padding-box,conic-gradient(from var(--molly-rgb-angle,0deg),#ff38d1,#42eaff,#8cff65,#ffb347,#ff38d1) border-box!important;color:#f5f5f5!important;border:2px solid transparent!important;box-shadow:none!important;animation:molly-rgb-border 7s linear infinite}
      html[data-style="programmer"] body,html[data-style="programmer"] body::before{background:#071426!important;background-image:none!important;color:#d7e8ff!important}
      html[data-style="programmer"] header,html[data-style="programmer"] nav,html[data-style="programmer"] main,html[data-style="programmer"] footer{color:#d7e8ff!important}
      html[data-style="programmer"] .panel,html[data-style="programmer"] .card,html[data-style="programmer"] .tile,html[data-style="programmer"] .server-card,html[data-style="programmer"] .post,html[data-style="programmer"] .section,html[data-style="programmer"] .preview,html[data-style="programmer"] aside,html[data-style="programmer"] .feature,html[data-style="programmer"] .hero-card,html[data-style="programmer"] .showcase,html[data-style="programmer"] .dev,html[data-style="programmer"] .stat-card,html[data-style="programmer"] .composer,html[data-style="programmer"] .side,html[data-style="programmer"] .info-card,html[data-style="programmer"] .setting-card,html[data-style="programmer"] .modal,html[data-style="programmer"] .dropdown{background:#0c2038!important;border:1px solid #244b70!important;box-shadow:none!important}
      html[data-style="programmer"] label::before{content:"// ";color:#62d5a8;font-family:ui-monospace,monospace}html[data-style="programmer"] button::before,html[data-style="programmer"] .btn::before,html[data-style="programmer"] [role=button]::before{content:attr(data-command-prefix);color:#62d5a8;margin-right:8px;font-family:ui-monospace,monospace}
      html[data-style="programmer"] button,html[data-style="programmer"] .btn,html[data-style="programmer"] [role=button]{background:#102b49!important;color:#8ee7ff!important;border:1px solid #3979a8!important;border-radius:6px!important;font-family:ui-monospace,monospace!important;box-shadow:none!important}
      html[data-style="programmer"] input,html[data-style="programmer"] select,html[data-style="programmer"] textarea{background:#06101d!important;color:#b8e8ff!important;border:1px solid #3979a8!important;font-family:ui-monospace,monospace!important}
      html[data-style="symbolic"] body{font-family:ui-monospace,monospace!important}
      html[data-layout="small"] main,html[data-layout="small"] .wrap,html[data-layout="small"] body>main{width:min(900px,calc(100% - 28px))!important;max-width:900px!important;margin-left:auto!important;margin-right:auto!important}
      html[data-layout="large"] main,html[data-layout="large"] .wrap,html[data-layout="large"] body>main{width:min(1480px,calc(100% - 32px))!important;max-width:1480px!important;margin-left:auto!important;margin-right:auto!important}
      html[data-layout="wide"] .wrap,html[data-layout="wide"] main{width:min(1320px,calc(100% - 32px))!important;max-width:1320px!important}
      html[data-layout="centered"] main,html[data-layout="centered"] .wrap{text-align:center}
      html[data-layout="centered"] .panel,html[data-layout="centered"] .card,html[data-layout="centered"] .post{margin-inline:auto}
      @property --molly-rgb-angle{syntax:"<angle>";inherits:false;initial-value:0deg}@keyframes molly-rgb-border{to{--molly-rgb-angle:360deg}}
      @media(prefers-reduced-motion:reduce){html[data-style="rgb"] *{animation:none!important}}
    `;
    document.head.append(visualStyle);
    root.dataset.style=prefs.style||"default";
    root.dataset.programLanguage=prefs.language||"javascript";
    applyProgrammerControls();
    if(prefs.style==="symbolic")applySymbolic();
    if(prefs.music)document.addEventListener("pointerdown",startMusic,{once:true});
    installMusicLauncher();
  }

  function installMusicLauncher(){
    if(document.getElementById("molly-music-launcher"))return;
    const style=document.createElement("style");
    style.id="molly-music-launcher-style";
    style.textContent=`
      #molly-music-launcher{position:fixed;right:18px;bottom:18px;z-index:99990;display:flex;align-items:center;gap:9px;padding:11px 15px;border:1px solid #ff9ed277;border-radius:999px;background:linear-gradient(120deg,#2b1a3dF2,#171020F2);color:#fff5ff;box-shadow:0 10px 32px #08051080;font:800 13px system-ui;cursor:pointer;backdrop-filter:blur(12px);transition:transform .2s,box-shadow .2s}
      #molly-music-launcher:hover{transform:translateY(-3px);box-shadow:0 14px 38px #c66cba55}
      #molly-music-launcher .music-dot{width:8px;height:8px;border-radius:50%;background:#ff9ed2;box-shadow:0 0 12px #ff9ed2}
      @media(max-width:600px){#molly-music-launcher{right:12px;bottom:12px;padding:10px 12px}}
    `;
    document.head.append(style);
    const button=document.createElement("button");
    button.id="molly-music-launcher";button.type="button";button.setAttribute("aria-label","Abrir reproductor musical de Molly");
    button.innerHTML='<span class="music-dot"></span><span>♫ Música de Molly</span>';
    button.addEventListener("click",()=>{
      try{
        const key="molly_audio_preferences_v2";
        let prefs={};try{prefs=JSON.parse(localStorage.getItem(key)||"{}");}catch{}
        prefs.music=true;localStorage.setItem(key,JSON.stringify(prefs));
        localStorage.setItem("molly_current_season",root.dataset.season||"winter");
        const player=window.open("/music-player.html?autoplay=1","mollyMusicPlayer","popup=yes,width=390,height=650,resizable=yes,scrollbars=no");
        if(!player){button.querySelector("span:last-child").textContent="Permití la ventana emergente";return;}
        player.focus();
        button.querySelector("span:last-child").textContent="Reproductor abierto";
      }catch{button.querySelector("span:last-child").textContent="No se pudo abrir";}
    });
    document.body.append(button);
  }
  async function showRelease(){
    try{
      const response=await fetch("/api/public-release",{cache:"no-store"});
      if(!response.ok)return;
      const release=await response.json();
      if(!release.version)return;
      const key="molly_release_seen_"+release.version;
      if(localStorage.getItem("molly_release_seen_version")===release.version)return;
      if(localStorage.getItem(key)==="1")return;
      const style=document.createElement("style");
      style.id="molly-release-styles";
      style.textContent=`
        #molly-release-backdrop{position:fixed;inset:0;z-index:2147483000;display:grid;place-items:center;padding:22px;background:rgba(8,5,15,.76);backdrop-filter:blur(10px);animation:molly-release-fade .22s ease both}
        #molly-release-card{width:min(520px,100%);padding:clamp(24px,5vw,36px);border:1px solid #ff9ed277;border-radius:26px;background:linear-gradient(145deg,#2a1b3b,#160f23);color:#fff5ff;box-shadow:0 28px 100px #0009;text-align:left;animation:molly-release-rise .28s cubic-bezier(.2,.8,.2,1) both}
        #molly-release-card .eyebrow{color:#ffacd9;font-size:.76rem;font-weight:900;letter-spacing:.13em}
        #molly-release-card h2{margin:12px 0 8px;font-size:clamp(1.6rem,5vw,2.1rem);line-height:1.15;letter-spacing:-.04em}
        #molly-release-card .version{display:inline-flex;margin:4px 0 12px;padding:6px 10px;border:1px solid #c69aff55;border-radius:999px;background:#b99aff18;color:#d7c2ff;font-size:.8rem;font-weight:800}
        #molly-release-description{margin:8px 0 22px;color:#d8c9e2;line-height:1.75;white-space:pre-line}
        #molly-release-close{width:100%;min-height:46px;border:0;border-radius:13px;background:linear-gradient(110deg,#d96db4,#9473ec);color:white;font:inherit;font-weight:850;cursor:pointer}
        #molly-release-close:hover{filter:brightness(1.08);transform:translateY(-1px)}
        @keyframes molly-release-fade{from{opacity:0}to{opacity:1}}@keyframes molly-release-rise{from{opacity:0;transform:translateY(14px) scale(.98)}to{opacity:1;transform:translateY(0) scale(1)}}
        @media(prefers-reduced-motion:reduce){#molly-release-backdrop,#molly-release-card{animation:none}}
      `;
      document.head.append(style);
      const backdrop=document.createElement("div");backdrop.id="molly-release-backdrop";backdrop.setAttribute("role","dialog");backdrop.setAttribute("aria-modal","true");backdrop.setAttribute("aria-labelledby","molly-release-title");
      const card=document.createElement("section");card.id="molly-release-card";
      const eyebrow=document.createElement("div");eyebrow.className="eyebrow";eyebrow.textContent="♡ MOLLY SE ACTUALIZÓ";
      const title=document.createElement("h2");title.id="molly-release-title";title.textContent=release.title||"Novedades de Molly";
      const version=document.createElement("div");version.className="version";version.textContent="Versión "+release.version;
      const description=document.createElement("p");description.id="molly-release-description";description.textContent=release.description||"Hay mejoras nuevas disponibles.";
      const close=document.createElement("button");close.id="molly-release-close";close.type="button";close.textContent="¡Entendido!";
      close.addEventListener("click",()=>{try{localStorage.setItem("molly_release_seen_version",release.version);localStorage.setItem(key,"1");}catch{}backdrop.remove();style.remove();});
      backdrop.addEventListener("click",event=>{if(event.target===backdrop)close.click();});
      const onEscape=event=>{if(event.key==="Escape"&&document.getElementById("molly-release-backdrop"))close.click();};
      document.addEventListener("keydown",onEscape,{once:false});
      close.addEventListener("click",()=>document.removeEventListener("keydown",onEscape),{once:true});
      card.append(eyebrow,title,version,description,close);backdrop.append(card);document.body.append(backdrop);
    }catch{}
  }

  // Easter egg route progress is tracked globally, including pages other than the home page.
  (function(){
    const key="molly_web_secret_route_v3";
    const defaults={stage:0,info:0,nachi:0,ellie:0,serversAt:0,homeRequested:false};
    const read=()=>{try{return {...defaults,...JSON.parse(localStorage.getItem(key)||"{}")};}catch{return {...defaults};}};
    const save=s=>{try{localStorage.setItem(key,JSON.stringify(s));}catch{}};
    const path=location.pathname.replace(/\/$/,"")||"/";
    let state=read();
    const isHome=el=>Boolean(el?.closest?.(".molly-global-brand,.molly-global-links a[href=\"/\"]"));
    if(path==="/servers"&&state.stage===1){state.stage=2;state.serversAt=Date.now();state.homeRequested=false;save(state);}
    if(path==="/"&&state.stage===2&&state.homeRequested){
      const remaining=Math.max(0,5000-(Date.now()-(state.serversAt||0)));
      const complete=()=>{const current=read();if(current.stage===2&&current.homeRequested&&Date.now()-(current.serversAt||0)>=5000){current.stage=3;current.info=0;save(current);}};
      if(remaining===0)complete();else setTimeout(complete,remaining);
    }
    document.addEventListener("click",event=>{
      const target=event.target.closest(".molly-global-brand,.molly-global-links a[href=\"/\"]");
      if(!target)return;
      const current=read();
      if(path==="/servers"&&current.stage===2){current.homeRequested=true;save(current);}
      else if(path==="/"&&current.stage===2&&current.homeRequested){
        const remaining=Math.max(0,5000-(Date.now()-(current.serversAt||0)));
        if(remaining===0){current.stage=3;current.info=0;save(current);}
      }
    },true);
    if(path==="/info"&&state.stage===3){
      const order=["embeds","economia","novedades"];
      let last="";
      const scan=()=>{
        const current=read(),id=order[Number(current.info||0)],el=id&&document.getElementById(id);
        if(!el)return;
        const rect=el.getBoundingClientRect();
        if(rect.top<innerHeight*.78&&rect.bottom>innerHeight*.18&&last!==id){
          last=id;current.info=Number(current.info||0)+1;
          if(current.info>=order.length)current.stage=4;
          save(current);
        }
      };
      addEventListener("scroll",scan,{passive:true});addEventListener("resize",scan);scan();
    }
  })();

    initMollyCompanion();
    initAudioAndStyles();
    loadPrefs();
  showRelease();
})();