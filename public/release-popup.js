(()=>{
"use strict";
const VERSION="0.38.30";
const KEY="molly_release_seen_"+VERSION;
let latestData={version:VERSION,title:"Novedades de Molly",description:"Hay mejoras nuevas disponibles."};
function show(data,force=false){
 if(document.getElementById("molly-release-backdrop"))return;
 let seen=false;try{seen=localStorage.getItem(KEY)==="1";}catch{}
 if(seen&&!force)return;
 const backdrop=document.createElement("div");backdrop.id="molly-release-backdrop";
 backdrop.setAttribute("role","dialog");backdrop.setAttribute("aria-modal","true");
 backdrop.style.cssText="position:fixed;inset:0;z-index:2147483647;display:flex;align-items:center;justify-content:center;overflow-x:hidden;overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;box-sizing:border-box;padding:16px;background:#08040bdc;backdrop-filter:blur(9px)";
 const card=document.createElement("section");card.style.cssText="width:min(520px,100%);max-height:calc(100dvh - 32px);min-height:0;display:flex;flex-direction:column;overflow:hidden;overscroll-behavior:contain;box-sizing:border-box;flex:0 1 auto;margin:auto;padding:clamp(18px,4vw,28px);border:1px solid #ff9ed277;border-radius:24px;background:linear-gradient(145deg,#2a1b3b,#160f23);color:#fff5ff;box-shadow:0 28px 100px #0009;font:inherit";
 const eyebrow=document.createElement("div");eyebrow.textContent="♡ MOLLY SE ACTUALIZÓ";eyebrow.style.cssText="color:#ffacd9;font-size:.76rem;font-weight:900;letter-spacing:.13em";
 const title=document.createElement("h2");title.textContent=data.title||"Novedades de Molly";title.style.cssText="margin:12px 0 8px;font-size:1.8rem;line-height:1.2";
 const version=document.createElement("div");version.textContent="Versión "+data.version;version.style.cssText="display:inline-block;margin:4px 0 12px;padding:6px 10px;border:1px solid #c69aff55;border-radius:999px;color:#d7c2ff;font-size:.8rem;font-weight:800";
 const description=document.createElement("div");description.style.cssText="flex:1 1 auto;min-height:0;max-height:none;margin:8px 0 18px;padding:0 10px 8px 0;color:#e3d5ec;line-height:1.7;overflow-y:auto;overflow-x:hidden;overflow-wrap:anywhere;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;scrollbar-width:thin;scrollbar-color:#d98fc4 #ffffff18;touch-action:pan-y";
 const pinned=document.createElement("aside");pinned.setAttribute("role","note");pinned.style.cssText="margin:0 0 14px;padding:13px 14px;border:1px solid #ff9ed277;border-left:4px solid #ff9ed2;border-radius:14px;background:#ff9ed214;color:#ffe3f3;line-height:1.55";
 const pinnedTitle=document.createElement("strong");pinnedTitle.textContent="📌 Mitty ahora es Molly";pinnedTitle.style.cssText="display:block;margin-bottom:5px;color:#ffb9dc;font-size:1rem";
 const pinnedText=document.createElement("span");pinnedText.textContent="Mitty evolucionó y adoptó el nombre Molly para representar la identidad actual del proyecto. Este aviso es permanente y seguirá formando parte de las novedades en futuras actualizaciones.";
 pinned.append(pinnedTitle,pinnedText);
 const releaseMessage=document.createElement("div");releaseMessage.textContent=data.description||"Hay mejoras nuevas disponibles.";releaseMessage.style.cssText="padding:0 0 8px;white-space:pre-line";
 description.append(pinned,releaseMessage);
 const close=document.createElement("button");close.type="button";close.textContent="¡Entendido!";close.style.cssText="flex:0 0 auto;width:100%;min-height:46px;border:0;border-radius:13px;background:linear-gradient(110deg,#d96db4,#9473ec);color:white;font:inherit;font-weight:850;cursor:pointer";
 close.addEventListener("click",()=>{try{localStorage.setItem(KEY,"1");}catch{}backdrop.remove();});
 backdrop.addEventListener("click",e=>{if(e.target===backdrop)close.click();});
 card.append(eyebrow,title,version,description,close);backdrop.append(card);document.body.append(backdrop);
}
async function init(){
 let data={version:VERSION,title:"Insignia de moderador y permisos avanzados",description:"• Los desarrolladores verificados pueden asignar y retirar moderadores desde el centro de moderación de Social usando sus IDs de Discord.\n• La insignia oficial «Moderador» aparece en el perfil público y activa los permisos avanzados de moderación social.\n• Los moderadores pueden revisar reportes, retirar publicaciones y comentarios, y destacar anuncios.\n• Solo los desarrolladores verificados pueden administrar las asignaciones; los moderadores no pueden modificar el equipo ni concederse permisos.\n• Las asignaciones y revocaciones se guardan en PostgreSQL y quedan registradas en la auditoría de moderación."};
 try{const r=await fetch("/api/public-release?v="+VERSION,{cache:"no-store",headers:{"Cache-Control":"no-cache"}});if(r.ok){const d=await r.json();if(d&&d.version===VERSION)data=d;}}catch{}
 latestData=data;show(data);installNewsLauncher();
}
function installNewsLauncher(){
 if(document.getElementById("molly-news-launcher"))return;
 const style=document.createElement("style");
 style.textContent="#molly-news-launcher{position:fixed;right:18px;bottom:86px;z-index:2147482000;display:flex;align-items:center;gap:8px;padding:11px 15px;border:1px solid #ff9ed288;border-radius:999px;background:linear-gradient(120deg,#392348f5,#171020f5);color:#fff5ff;box-shadow:0 8px 28px #0008;font:800 13px system-ui;cursor:pointer;backdrop-filter:blur(12px)}#molly-news-launcher:hover{transform:translateY(-2px);box-shadow:0 12px 32px #c66cba55}#molly-news-launcher .dot{width:8px;height:8px;border-radius:50%;background:#ff9ed2;box-shadow:0 0 12px #ff9ed2}@media(max-width:600px){#molly-news-launcher{right:12px;bottom:76px;padding:10px 12px}}";
 document.head.append(style);
 const button=document.createElement("button");button.id="molly-news-launcher";button.type="button";button.innerHTML='<span class="dot"></span><span>📌 Novedades</span>';button.setAttribute("aria-label","Abrir novedades de Molly");button.addEventListener("click",()=>show(latestData,true));document.body.append(button);
}
window.MollyReleaseNews={open(){show(latestData,true);}};
document.addEventListener("click",event=>{const trigger=event.target instanceof Element?event.target.closest("#molly-open-news"):null;if(trigger){event.preventDefault();window.MollyReleaseNews.open();}});
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",()=>setTimeout(init,350),{once:true});else setTimeout(init,350);
})();