(()=> {
  "use strict";
  const config=window.MOLLY_ADS_CONFIG||{};
  if(config.enabled!==true||!/^ca-pub-[0-9]{16}$/.test(String(config.publisherId||"")))return;
  const page=location.pathname;
  const allowed=new Set(["/","/help","/help.html","/fanarts","/fanarts.html"]);
  if(!allowed.has(page))return;
  const slots=config.slots||{};
  const containers=[...document.querySelectorAll("[data-molly-ad]")];
  const valid=containers.map(el=>({el,id:String(slots[el.dataset.mollyAd]||"")})).filter(x=>/^[0-9]{8,20}$/.test(x.id));
  if(!valid.length)return;
  valid.forEach(({el})=>{el.hidden=false;});
  const label=document.createElement("script");
  label.async=true;
  label.src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client="+encodeURIComponent(config.publisherId);
  label.crossOrigin="anonymous";
  label.onload=()=>{
    for(const {el,id} of valid){
      if(el.dataset.adInitialized==="true")continue;
      el.dataset.adInitialized="true";
      const heading=document.createElement("div");
      heading.className="molly-ad-label";
      heading.textContent="Publicidad";
      const unit=document.createElement("ins");
      unit.className="adsbygoogle";
      unit.style.cssText="display:block;min-height:90px;width:100%;";
      unit.dataset.adClient=config.publisherId;
      unit.dataset.adSlot=id;
      unit.dataset.adFormat="auto";
      unit.dataset.fullWidthResponsive="true";
      el.replaceChildren(heading,unit);
      try{(window.adsbygoogle=window.adsbygoogle||[]).push({});}catch(error){console.warn("[Molly ads]",error);}
    }
  };
  document.head.append(label);
  const style=document.createElement("style");
  style.textContent=".molly-ad-slot{width:min(100%,980px);margin:26px auto;padding:12px 16px;border:1px solid #ffffff18;border-radius:16px;background:#ffffff06;min-height:120px;overflow:hidden}.molly-ad-label{margin-bottom:8px;color:#bbaac8;font:700 10px/1.3 system-ui;letter-spacing:.12em;text-transform:uppercase;text-align:center}.molly-ad-slot ins{min-height:90px}";
  document.head.append(style);
})();
