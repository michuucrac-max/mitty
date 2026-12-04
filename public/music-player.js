(()=>{
"use strict";
const $=id=>document.getElementById(id);
let tracks=[{"title":"Moonlight Sonata · I. Adagio sostenuto","artist":"Ludwig van Beethoven","style":"Piano · nocturno","url":"https://commons.wikimedia.org/wiki/Special:Redirect/file/Moonlight_Sonata.ogg","license":"Public Domain Mark 1.0","source":"https://commons.wikimedia.org/wiki/File:Moonlight_Sonata.ogg","season":"all","icon":"❄️"},{"title":"Air on the G String","artist":"Johann Sebastian Bach","style":"Cuerdas · sereno","url":"https://commons.wikimedia.org/wiki/Special:Redirect/file/Air_(Bach).ogg","license":"Public Domain Mark 1.0","source":"https://commons.wikimedia.org/wiki/File:Air_(Bach).ogg","season":"all","icon":"🌸"},{"title":"Toccata and Fugue in D minor","artist":"Johann Sebastian Bach","style":"Órgano · dramático","url":"https://commons.wikimedia.org/wiki/Special:Redirect/file/Toccata_et_Fugue_BWV565.ogg","license":"Public Domain Mark 1.0","source":"https://commons.wikimedia.org/wiki/File:Toccata_et_Fugue_BWV565.ogg","season":"all","icon":"☀️"},{"title":"The Art of Fugue · Contrapunctus I","artist":"Johann Sebastian Bach","style":"Contrapunto · calmado","url":"https://commons.wikimedia.org/wiki/Special:Redirect/file/The_Art_of_Fugue,_Contrapunctus_I.ogg","license":"Dominio público","source":"https://commons.wikimedia.org/wiki/File:The_Art_of_Fugue,_Contrapunctus_I.ogg","season":"all","icon":"🍂"},{"title":"Partita No. 3 · Preludio","artist":"Johann Sebastian Bach","style":"Violín · brillante","url":"https://commons.wikimedia.org/wiki/Special:Redirect/file/Johann_Sebastian_Bach_-_partita_no._3_in_e_major,_bwv_1006_-_1._preludio.ogg","license":"Dominio público / CC0","source":"https://commons.wikimedia.org/wiki/File:Johann_Sebastian_Bach_-_partita_no._3_in_e_major,_bwv_1006_-_1._preludio.ogg","season":"all","icon":"🌙"},{"title":"Goldberg Variations · Aria","artist":"Johann Sebastian Bach","style":"Clavecín · contemplativo","url":"https://commons.wikimedia.org/wiki/Special:Redirect/file/Goldberg_Variations_01_Aria.ogg","license":"Composición PD; grabación CC0","source":"https://commons.wikimedia.org/wiki/File:Goldberg_Variations_01_Aria.ogg","season":"all","icon":"❄️"},{"title":"Goldberg Variations · Variation 2","artist":"Johann Sebastian Bach","style":"Clavecín · ligero","url":"https://commons.wikimedia.org/wiki/Special:Redirect/file/Goldberg_Variations_03_Variatio_2_a_1_Clav.ogg","license":"CC0","source":"https://commons.wikimedia.org/wiki/File:Goldberg_Variations_03_Variatio_2_a_1_Clav.ogg","season":"all","icon":"🌸"},{"title":"Goldberg Variations · Variation 4","artist":"Johann Sebastian Bach","style":"Clavecín · vivaz","url":"https://commons.wikimedia.org/wiki/Special:Redirect/file/Goldberg_Variations_05_Variatio_4_a_1_Clav.ogg","license":"Licencia indicada en Commons","source":"https://commons.wikimedia.org/wiki/File:Goldberg_Variations_05_Variatio_4_a_1_Clav.ogg","season":"all","icon":"☀️"},{"title":"Goldberg Variations · Variation 17","artist":"Johann Sebastian Bach","style":"Clavecín · virtuoso","url":"https://commons.wikimedia.org/wiki/Special:Redirect/file/Goldberg_Variations_18_Variatio_17_a_2_Clav.ogg","license":"CC0","source":"https://commons.wikimedia.org/wiki/File:Goldberg_Variations_18_Variatio_17_a_2_Clav.ogg","season":"all","icon":"🍂"},{"title":"Serenade No. 10 · Grand Partita","artist":"Wolfgang Amadeus Mozart","style":"Vientos · festivo","url":"https://commons.wikimedia.org/wiki/Special:Redirect/file/Mozart%27s_Serenade_No._10_%22Grand_Partita%22_-_I._Largo._Molto_Allegro_-_United_States_Marine_Band.mp3","license":"Dominio público · obra del gobierno de EE. UU.","source":"https://commons.wikimedia.org/wiki/File:Mozart%27s_Serenade_No._10_%22Grand_Partita%22_-_I._Largo._Molto_Allegro_-_United_States_Marine_Band.mp3","season":"all","icon":"🌙"}];
tracks.push(...[{"title":"Suite para orquesta n.º 3 · Aria","artist":"Johann Sebastian Bach","style":"Cuerdas · sereno","url":"https://commons.wikimedia.org/wiki/Special:Redirect/file/Johann_Sebastian_Bach,_Suite_n%C2%B0_3_in_re_maggiore_BWV_1068_(secondo_movimento,_Aria).ogg","license":"Dominio público · grabación liberada por su autor","source":"https://commons.wikimedia.org/wiki/File:Johann_Sebastian_Bach,_Suite_n%C2%B0_3_in_re_maggiore_BWV_1068_(secondo_movimento,_Aria).ogg","season":"all","icon":"🌸"},{"title":"Fuga en sol menor BWV 578","artist":"Johann Sebastian Bach","style":"Órgano · majestuoso","url":"https://commons.wikimedia.org/wiki/Special:Redirect/file/J.S.Bach_%E2%80%93_BWV_578.oga","license":"Dominio público · grabación liberada por su autor","source":"https://commons.wikimedia.org/wiki/File:J.S.Bach_%E2%80%93_BWV_578.oga","season":"all","icon":"❄️"},{"title":"Preludio en mi bemol menor BWV 853","artist":"Johann Sebastian Bach","style":"Clavecín · contemplativo","url":"https://commons.wikimedia.org/wiki/Special:Redirect/file/Johann_Sebastian_Bach_-_book_i-_prelude_and_fugue_no._8_in_e_flat_minor,_bwv_853_-_prelude.ogg","license":"Public Domain Mark 1.0 · Musopen","source":"https://commons.wikimedia.org/wiki/File:Johann_Sebastian_Bach_-_book_i-_prelude_and_fugue_no._8_in_e_flat_minor,_bwv_853_-_prelude.ogg","season":"all","icon":"🍂"},{"title":"Partita n.º 3 · Preludio","artist":"Johann Sebastian Bach","style":"Violín · brillante","url":"https://commons.wikimedia.org/wiki/Special:Redirect/file/Johann_Sebastian_Bach_-_partita_no._3_in_e_major,_bwv_1006_-_1._preludio.ogg","license":"Public Domain Mark 1.0 · Musopen","source":"https://commons.wikimedia.org/wiki/File:Johann_Sebastian_Bach_-_partita_no._3_in_e_major,_bwv_1006_-_1._preludio.ogg","season":"all","icon":"☀️"},{"title":"Nocturno n.º 1 en si bemol menor, Op. 9 n.º 1","artist":"Frédéric Chopin","style":"Piano · nocturno","url":"https://commons.wikimedia.org/wiki/Special:Redirect/file/Chopin_-_Nocturne_No._1_in_B-flat_minor,_Op._9_No._1_(Olga_Gurevich).flac","license":"Dominio público · grabación liberada por su titular","source":"https://commons.wikimedia.org/wiki/File:Chopin_-_Nocturne_No._1_in_B-flat_minor,_Op._9_No._1_(Olga_Gurevich).flac","season":"all","icon":"🌙"},{"title":"Polonesa en la bemol mayor, Op. 53","artist":"Frédéric Chopin","style":"Piano · brillante","url":"https://commons.wikimedia.org/wiki/Special:Redirect/file/Chopin_-_Polonaise_Op._53.oga","license":"Dominio público · grabación liberada por su autor","source":"https://commons.wikimedia.org/wiki/File:Chopin_-_Polonaise_Op._53.oga","season":"all","icon":"🌷"}]);

async function loadCommonsInstrumentals(){
 const api="https://commons.wikimedia.org/w/api.php";
 const allowed=license=>/public domain|public domain mark|cc0|cc by(?:-sa)?\\s*[1234](?:\\.\\d)?/i.test(license||"")&&!/non.?commercial|no derivatives|\\bNC\\b|\\bND\\b/i.test(license||"");
 const clean=value=>{const box=document.createElement("textarea");box.innerHTML=String(value||"");return box.value.replace(/<[^>]*>/g,"").trim();};
 const seen=new Set(tracks.map(t=>t.source));
 const added=[];
 try{
  let cmcontinue="";
  for(let page=0;page<3&&added.length<100;page++){
   const listUrl=new URL(api);listUrl.search=new URLSearchParams({action:"query",list:"categorymembers",cmtitle:"Category:Audio files of instrumental music",cmtype:"file",cmlimit:"500",format:"json",origin:"*"});
   if(cmcontinue)listUrl.searchParams.set("cmcontinue",cmcontinue);
   const listing=await fetch(listUrl,{mode:"cors"}).then(r=>{if(!r.ok)throw Error("Commons category unavailable");return r.json();});
   const titles=(listing.query?.categorymembers||[]).map(x=>x.title).filter(Boolean);
   for(let start=0;start<titles.length&&added.length<100;start+=50){
    const batch=titles.slice(start,start+50);
    const metaUrl=new URL(api);metaUrl.search=new URLSearchParams({action:"query",prop:"imageinfo",iiprop:"url|mime|extmetadata",iiurlwidth:"1",titles:batch.join("|"),format:"json",origin:"*"});
    const metadata=await fetch(metaUrl,{mode:"cors"}).then(r=>{if(!r.ok)throw Error("Commons metadata unavailable");return r.json();});
    for(const file of Object.values(metadata.query?.pages||{})){
     const info=file.imageinfo?.[0],meta=info?.extmetadata||{},license=clean(meta.LicenseShortName?.value),mime=info?.mime||"";
     if(!info?.url||!mime.startsWith("audio/")||!allowed(license)||seen.has(file.title))continue;
     const artist=clean(meta.Artist?.value)||"Autor indicado en Wikimedia Commons";
     const source="https://commons.wikimedia.org/wiki/"+encodeURIComponent(file.title).replace(/%3A/gi,":").replace(/%20/g,"_");
     added.push({title:file.title.replace(/^File:/,"").replace(/\\.(ogg|oga|mp3|flac|wav|opus)$/i,"").replace(/_/g," "),artist,style:"Instrumental · Wikimedia Commons",url:info.url,license,source,season:"all",icon:["🎹","🎻","🎼","🎷","🪈","🎸"][added.length%6]});
     seen.add(file.title);
     if(added.length>=100)break;
    }
   }
   cmcontinue=listing.continue?.cmcontinue||"";
   if(!cmcontinue)break;
  }
 }catch(error){console.warn("[MOLLY RADIO][COMMONS]",error);}
 if(added.length){
  tracks.push(...added);
  build();
  load(0,false);
  $("count").textContent=tracks.length+" pistas · "+added.length+" instrumentales añadidas";
  $("status").textContent=added.length>=100?"100 instrumentales públicas añadidas":"Se cargaron "+added.length+" instrumentales verificadas";
 }else{
  $("status").textContent="No se pudieron cargar pistas adicionales; se conserva la biblioteca disponible";
 }
}

const labels={"winter":"Invierno","spring":"Primavera","summer":"Verano","autumn":"Otoño","ambient":"Ambiental y especial"};
const month=new Date().getMonth();
const dateSeason=month===11||month<=1?"winter":month<=4?"spring":month<=7?"summer":"autumn";
let season=localStorage.getItem("molly_current_season")||dateSeason;
if(!labels[season])season="winter";
let playlist=[...tracks],index=0,playing=false,order=[];
const seasonalOrder={winter:[0,1,5,8,9,6,3,4,7,2,10,11,12,13,14,15],spring:[4,9,6,7,5,1,3,8,0,2,10,11,12,13,14,15],summer:[9,4,6,7,8,1,5,3,2,0,10,11,12,13,14,15],autumn:[0,2,3,8,5,7,1,6,4,9,10,11,12,13,14,15],ambient:[1,0,5,8,3,6,4,9,7,2,10,11,12,13,14,15]};
const audio=new Audio();audio.preload="metadata";audio.volume=.55;
function shuffle(a){const x=[...a];for(let i=x.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[x[i],x[j]]=[x[j],x[i]];}return x;}
function setStatus(t){$("status").textContent=t;}
function fmt(v){if(!Number.isFinite(v))return"0:00";return Math.floor(v/60)+":"+String(Math.floor(v%60)).padStart(2,"0");}
function update(){const d=Number.isFinite(audio.duration)?audio.duration:0,c=audio.currentTime||0;$("elapsed").textContent=fmt(c);$("duration").textContent=fmt(d);$("progress").style.width=(d?c/d*100:0)+"%";}
function build(){playlist=[...tracks];const preferred=seasonalOrder[season]||seasonalOrder.winter;const first=preferred.filter(i=>i>=0&&i<tracks.length);const rest=playlist.map((_,i)=>i).filter(i=>!first.includes(i));order=[...first,...shuffle(rest)];index=0;}
function load(i,autoplay=false){if(!playlist.length)build();index=(i+playlist.length)%playlist.length;const t=playlist[order[index]];$("season").textContent=labels[season].toUpperCase()+" · "+String(index+1).padStart(2,"0")+" / "+playlist.length;$("track").textContent=t.title;$("subtitle").textContent=t.artist+" · "+t.style+" · "+t.license;$("artIcon").textContent=t.icon;$("count").textContent=playlist.length+" pistas en Radio Molly";audio.src=t.url;audio.load();update();if(autoplay)play();else setStatus("Lista para reproducir");}
async function play(){try{await audio.play();playing=true;$("toggle").textContent="Ⅱ";setStatus("Reproduciendo · Radio Molly");}catch{playing=false;$("toggle").textContent="▶";setStatus("Pulsa reproducir para activar el audio");}}
function pause(){audio.pause();playing=false;$("toggle").textContent="▶";setStatus("En pausa");}
function next(){if(index===playlist.length-1){order=shuffle(playlist.map((_,i)=>i));index=-1;}load(index+1,true);}
function previous(){if(audio.currentTime>4){audio.currentTime=0;return;}load(index-1,true);}
$("seasonSelect").value=season;
$("seasonSelect").addEventListener("change",e=>{pause();season=e.target.value;localStorage.setItem("molly_current_season",season);build();load(0,true);});
$("toggle").addEventListener("click",()=>playing?pause():play());$("next").addEventListener("click",next);$("previous").addEventListener("click",previous);
$("volume").addEventListener("input",e=>{audio.volume=Number(e.target.value)/100;$("volumeValue").textContent=e.target.value+"%";});
audio.addEventListener("timeupdate",update);audio.addEventListener("loadedmetadata",update);audio.addEventListener("ended",next);
audio.addEventListener("error",()=>{setStatus("No se pudo cargar esta grabación; probando la siguiente…");setTimeout(next,1200);});
window.addEventListener("storage",e=>{if(e.key==="molly_current_season"&&labels[e.newValue]){$("seasonSelect").value=e.newValue;season=e.newValue;build();load(0,false);}});
window.addEventListener("beforeunload",pause);build();load(0,false);loadCommonsInstrumentals();
})();