(()=>{
"use strict";
const VERSION="0.38.10";
const KEY="molly_release_seen_"+VERSION;
function show(data){
 if(document.getElementById("molly-release-backdrop"))return;
 let seen=false;try{seen=localStorage.getItem(KEY)==="1";}catch{}
 if(seen)return;
 const backdrop=document.createElement("div");backdrop.id="molly-release-backdrop";
 backdrop.setAttribute("role","dialog");backdrop.setAttribute("aria-modal","true");
 backdrop.style.cssText="position:fixed;inset:0;z-index:2147483647;display:flex;align-items:flex-start;justify-content:center;overflow-x:hidden;overflow-y:auto;overscroll-behavior:auto;-webkit-overflow-scrolling:touch;box-sizing:border-box;padding:clamp(16px,5vh,48px) 16px;background:#08040bdc;backdrop-filter:blur(9px)";
 const card=document.createElement("section");card.style.cssText="width:min(520px,100%);max-height:none;overflow:visible;overscroll-behavior:auto;box-sizing:border-box;flex:0 0 auto;margin:auto;padding:28px;border:1px solid #ff9ed277;border-radius:24px;background:linear-gradient(145deg,#2a1b3b,#160f23);color:#fff5ff;box-shadow:0 28px 100px #0009;font:inherit";
 const eyebrow=document.createElement("div");eyebrow.textContent="♡ MOLLY SE ACTUALIZÓ";eyebrow.style.cssText="color:#ffacd9;font-size:.76rem;font-weight:900;letter-spacing:.13em";
 const title=document.createElement("h2");title.textContent=data.title||"Novedades de Molly";title.style.cssText="margin:12px 0 8px;font-size:1.8rem;line-height:1.2";
 const version=document.createElement("div");version.textContent="Versión "+data.version;version.style.cssText="display:inline-block;margin:4px 0 12px;padding:6px 10px;border:1px solid #c69aff55;border-radius:999px;color:#d7c2ff;font-size:.8rem;font-weight:800";
 const description=document.createElement("p");description.textContent=data.description||"Hay mejoras nuevas disponibles.";description.style.cssText="margin:8px 0 22px;color:#e3d5ec;line-height:1.7;white-space:pre-line;overflow-wrap:anywhere";
 const close=document.createElement("button");close.type="button";close.textContent="¡Entendido!";close.style.cssText="width:100%;min-height:46px;border:0;border-radius:13px;background:linear-gradient(110deg,#d96db4,#9473ec);color:white;font:inherit;font-weight:850;cursor:pointer";
 close.addEventListener("click",()=>{try{localStorage.setItem(KEY,"1");}catch{}backdrop.remove();});
 backdrop.addEventListener("click",e=>{if(e.target===backdrop)close.click();});
 card.append(eyebrow,title,version,description,close);backdrop.append(card);document.body.append(backdrop);
}
async function init(){
 let data={version:VERSION,title:"Molly se ha actualizado",description:"• Se amplió la biblioteca musical con grabaciones clásicas de dominio público.\n• Se ajustó la imagen principal y el banner.\n• Se corrigió la ventana de novedades."};
 try{const r=await fetch("/api/public-release?v="+VERSION,{cache:"no-store"});if(r.ok){const d=await r.json();if(d&&d.version===VERSION)data=d;}}catch{}
 show(data);
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",()=>setTimeout(init,350),{once:true});else setTimeout(init,350);
})();