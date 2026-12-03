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
    root.dataset.optimization=p.optimization?"true":"false";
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
    try{const me=await fetch("/api/auth/me",{credentials:"same-origin",cache:"no-store"}).then(r=>r.json());if(me.authenticated){const p=await fetch("/api/preferences",{credentials:"same-origin",cache:"no-store"}).then(r=>r.json());applyPrefs(p);}}
    catch{}
    makeParticles();
    makeTicker();
  }
  function makeTicker(){if(location.pathname!=="/"||root.dataset.ticker==="false")return;const ticker=document.createElement("div");ticker.className="molly-home-ticker";ticker.setAttribute("aria-hidden","true");const line=document.createElement("span");ticker.append(line);document.body.append(ticker);const messages=["♡ Molly · Una compañera para tu comunidad · ¡Que tengas un día increíble! · ✨","Cada pequeño paso ayuda a construir una gran comunidad. ♡","¡Gracias por visitar Molly! Que tengas un día precioso. ✨","Tu comunidad, tus ideas y un mundo de posibilidades. ♡"];let username="";let index=Math.floor(Math.random()*messages.length);function rotate(){line.style.animation="none";void line.offsetWidth;line.textContent=username&&Math.random()<.45?"♡ ¡Hola, "+username+"! Molly está lista para ayudarte. ✨":messages[index++%messages.length];line.style.animation="";}rotate();setInterval(rotate,21000);fetch("/api/auth/me",{credentials:"same-origin",cache:"no-store"}).then(r=>r.json()).then(d=>{if(d?.authenticated&&d.user){username=d.user.globalName||d.user.username||"";rotate();}}).catch(()=>{});}
  function makeParticles(){
    let mode=root.dataset.animation||"seasonal";
    if(mode==="none"||root.dataset.optimization==="true"||root.dataset.particles==="none")return;
    const kind=root.dataset.particles==="rgb"?"sparkles":root.dataset.particles==="soft"?"sparkles":mode==="seasonal"?season:mode;
    const glyphs=kind==="snow"?symbols.winter:kind==="petals"?symbols.spring:kind==="sparkles"?symbols.summer:(symbols[kind]||symbols[season]);
    const optimized=root.dataset.optimization==="true";
    const count=optimized?8:24;
    const host=document.createElement("div");host.id="molly-season-particles";host.setAttribute("aria-hidden","true");
    for(let i=0;i<count;i++){
      const item=document.createElement("span");item.className="molly-season-particle";
      item.textContent=glyphs[i%glyphs.length];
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
  loadPrefs();
  showRelease();
})();