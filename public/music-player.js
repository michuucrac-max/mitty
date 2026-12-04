(()=>{
"use strict";
const $=id=>document.getElementById(id);
const tracks=[
 {title:"Slow Tide",artist:"WSOS Team",style:"Ambient · instrumental",season:"winter",icon:"❄️",url:"https://wsos.app/media/music/slow-tide.m4a",page:"https://wsos.app/music/slow-tide"},
 {title:"Night Garden Nocturne",artist:"WSOS Team",style:"Piano · instrumental",season:"spring",icon:"🌸",url:"https://wsos.app/media/music/night-garden-nocturne.m4a",page:"https://wsos.app/music/night-garden-nocturne"},
 {title:"Headphones and Haze",artist:"WSOS Team",style:"Lo-fi · instrumental",season:"autumn",icon:"🍂",url:"https://wsos.app/media/music/headphones-and-haze.m4a",page:"https://wsos.app/music/headphones-and-haze"},
 {title:"Afro Dawn Ballad",artist:"WSOS Team",style:"Afrobeats · instrumental",season:"summer",icon:"☀️",url:"https://wsos.app/media/music/afro-dawn-ballad.m4a",page:"https://wsos.app/music/afro-dawn-ballad"},
 {title:"Harbor Lights Lounge",artist:"WSOS Team",style:"Jazz · instrumental",season:"ambient",icon:"🌙",url:"https://wsos.app/media/music/harbor-lights-lounge.m4a",page:"https://wsos.app/music/harbor-lights-lounge"}
];
const labels={winter:"Invierno",spring:"Primavera",summer:"Verano",autumn:"Otoño",ambient:"Ambiental y especial"};
let season=localStorage.getItem("molly_current_season")||"winter";
if(!labels[season])season="winter";
let playlist=[],index=0,playing=false;
const audio=new Audio();audio.preload="metadata";audio.volume=.55;
let order=[];
function shuffle(a){const x=[...a];for(let i=x.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[x[i],x[j]]=[x[j],x[i]];}return x;}
function announce(type,data={}){try{const c=new BroadcastChannel("molly-music-state");c.postMessage({type,...data});c.close();}catch{}}
function setStatus(t){$("status").textContent=t;}
function fmt(v){if(!Number.isFinite(v))return"0:00";return Math.floor(v/60)+":"+String(Math.floor(v%60)).padStart(2,"0");}
function update(){const duration=Number.isFinite(audio.duration)?audio.duration:0;const current=audio.currentTime||0;$("elapsed").textContent=fmt(current);$("duration").textContent=fmt(duration);$("progress").style.width=(duration?current/duration*100:0)+"%";}
function build(){playlist=season==="ambient"?tracks:tracks.filter(t=>t.season===season||t.season==="ambient");if(playlist.length<2)playlist=tracks;order=shuffle(playlist.map((_,i)=>i));index=0;}
function load(i,autoplay=false){if(!playlist.length)build();index=(i+playlist.length)%playlist.length;const t=playlist[order[index]];$("season").textContent=labels[season].toUpperCase()+" · "+String(index+1).padStart(2,"0")+" / "+playlist.length;$("track").textContent=t.title;$("subtitle").textContent=t.style+" · CC0 / dominio público";$("artIcon").textContent=t.icon;$("count").textContent=playlist.length+" pistas CC0";audio.src=t.url;audio.load();update();announce("track",{title:t.title});if(autoplay)play();else setStatus("Lista para reproducir");}
async function play(){try{await audio.play();playing=true;$("toggle").textContent="Ⅱ";setStatus("Reproduciendo · CC0");announce("playing",{playing:true});}catch(e){playing=false;$("toggle").textContent="▶";setStatus("Pulsa reproducir para activar el audio");}}
function pause(){audio.pause();playing=false;$("toggle").textContent="▶";setStatus("En pausa");announce("playing",{playing:false});}
function next(){if(index===playlist.length-1){order=shuffle(playlist.map((_,i)=>i));index=-1;}load(index+1,true);}
function previous(){if(audio.currentTime>4){audio.currentTime=0;return;}load(index-1,true);}
$("seasonSelect").value=season;
$("seasonSelect").addEventListener("change",e=>{pause();season=e.target.value;localStorage.setItem("molly_current_season",season);build();load(0,true);});
$("toggle").addEventListener("click",()=>playing?pause():play());
$("next").addEventListener("click",next);$("previous").addEventListener("click",previous);
$("volume").addEventListener("input",e=>{audio.volume=Number(e.target.value)/100;$("volumeValue").textContent=e.target.value+"%";});
audio.addEventListener("timeupdate",update);audio.addEventListener("loadedmetadata",update);audio.addEventListener("ended",next);
audio.addEventListener("error",()=>{setStatus("No se pudo cargar esta pista; pasando a la siguiente…");setTimeout(next,900);});
window.addEventListener("storage",e=>{if(e.key==="molly_current_season"&&labels[e.newValue]){$("seasonSelect").value=e.newValue;season=e.newValue;build();load(0,false);}});
window.addEventListener("beforeunload",pause);
build();load(0,false);
})();