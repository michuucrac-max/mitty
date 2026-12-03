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
    root.dataset.optimization=p.optimization?"true":"false";root.dataset.secretReward=p.secretReward?"true":"false";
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
  function initButtonSounds(){
    const key="molly_button_sounds_v1";
    const enabled=()=>{try{return localStorage.getItem(key)!=="off";}catch{return true;}};
    document.addEventListener("click",event=>{
      const target=event.target.closest("button,a,[role=button],input[type=button],input[type=submit]");
      if(!target||target.disabled||target.getAttribute("aria-disabled")==="true"||target.closest("[data-no-sound]" )||!enabled())return;
      try{
        const AudioContext=window.AudioContext||window.webkitAudioContext;
        if(!AudioContext)return;
        const ctx=new AudioContext();
        const oscillator=ctx.createOscillator(),gain=ctx.createGain();
        oscillator.type="sine";oscillator.frequency.setValueAtTime(620,ctx.currentTime);oscillator.frequency.exponentialRampToValueAtTime(440,ctx.currentTime+.055);
        gain.gain.setValueAtTime(.0001,ctx.currentTime);gain.gain.exponentialRampToValueAtTime(.035,ctx.currentTime+.008);gain.gain.exponentialRampToValueAtTime(.0001,ctx.currentTime+.065);
        oscillator.connect(gain);gain.connect(ctx.destination);oscillator.start();oscillator.stop(ctx.currentTime+.07);oscillator.onended=()=>ctx.close().catch(()=>{});
      }catch{}
    },true);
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
      const backdrop=document.createElement("div");backdrop.id="molly-release-backdrop";backdrop.setAttribute("role","dialog");backdrop.setAttribute("aria-modal","true");
      const card=document.createElement("section");card.id="molly-release-card";
      const eyebrow=document.createElement("div");eyebrow.className="eyebrow";eyebrow.textContent="♡ MOLLY SE ACTUALIZÓ";
      const title=document.createElement("h2");title.textContent=release.title||"Novedades de Molly";
      const version=document.createElement("div");version.className="version";version.textContent="Versión "+release.version;
      const description=document.createElement("p");description.id="molly-release-description";description.textContent=release.description||"Hay mejoras nuevas disponibles.";
      const close=document.createElement("button");close.id="molly-release-close";close.type="button";close.textContent="¡Entendido!";
      close.addEventListener("click",()=>{try{localStorage.setItem("molly_release_seen_version",release.version);localStorage.setItem(key,"1");}catch{}backdrop.remove();});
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

    initButtonSounds();
    loadPrefs();
  showRelease();
})();