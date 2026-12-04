(()=>{
"use strict";
const $=id=>document.getElementById(id);
const seasons={
 winter:{label:"Invierno",icon:"❄️",root:48,names:["Copos de cristal","Ventana nevada","Luz de diciembre","Taza de canela","Noche de aurora","Bosque dormido","Estrellas de hielo","Hogar cálido","Vals de escarcha","Primer amanecer","Nieve sobre el jardín","Caminata de invierno","Luces en la ventana","Noche de chocolate","Estrella polar","Pinos silenciosos","Sueño de diciembre","Campanas lejanas","Cielo de invierno","Navidad en casa"],instruments:["Piano","Campanas","Cuerdas","Flauta","Marimba","Piano y cello","Campanas y arpa","Flauta y cuerdas","Marimba y piano","Arpa y cello","Piano y campanas","Flauta y bajo","Cuerdas y piano","Arpa y campanas","Marimba y cello","Piano y flauta","Cuerdas suaves","Campanas y cello","Arpa y piano","Piano y cuerdas"]},
 spring:{label:"Primavera",icon:"🌸",root:55,names:["Jardín despierto","Lluvia de pétalos","Brisa de abril","Flores al sol","Pequeño colibrí","Río de colores","Mañana brillante","Danza de magnolias","Prado secreto","Día de nuevos comienzos","Pétalos al viento","Tarde de cerezo","Lluvia tibia","Mariposas de abril","Jardín de campanas","Despertar del bosque","Rosa de primavera","Camino florido","Sol entre nubes","Fiesta de los jardines"],instruments:["Piano","Marimba","Flauta","Arpa","Campanas","Piano y flauta","Cuerdas y arpa","Marimba y campanas","Flauta y cello","Piano y cuerdas","Arpa y marimba","Flauta y piano","Campanas y cello","Cuerdas y flauta","Piano y marimba","Arpa y cello","Flauta y campanas","Piano y bajo","Cuerdas suaves","Marimba y arpa"]},
 summer:{label:"Verano",icon:"☀️",root:57,names:["Sol de verano","Costa dorada","Días de sandía","Cielo turquesa","Brisa del mar","Isla tranquila","Tarde luminosa","Danza tropical","Nubes de algodón","Atardecer infinito","Olas de cristal","Paseo junto al mar","Fruta bajo el sol","Palmeras al viento","Tarde de vacaciones","Cielo de verano","Arena dorada","Barcos lejanos","Noche estrellada","Verano sin prisa"],instruments:["Marimba","Piano","Flauta","Campanas","Guitarra suave","Marimba y bajo","Flauta y arpa","Piano y percusión","Cuerdas y marimba","Arpa y flauta","Marimba y piano","Guitarra y flauta","Campanas y bajo","Piano y cello","Arpa y marimba","Flauta y cuerdas","Piano y campanas","Marimba y cello","Arpa y piano","Flauta y marimba"]},
 autumn:{label:"Otoño",icon:"🍂",root:50,names:["Hojas que bailan","Café y lluvia","Camino ámbar","Bosque de cobre","Viento tranquilo","Cartas de otoño","Luz entre ramas","Danza de hojas","Tarde dorada","Última hoja","Calabazas al atardecer","Noche de faroles","Bosque encantado","Luna de octubre","Dulce misterio","Lluvia sobre el tejado","Sendero de hojas","Niebla dorada","Hogar de otoño","Pequeño Halloween"],instruments:["Piano","Cello","Marimba","Cuerdas","Flauta","Piano y cello","Arpa y cuerdas","Campanas y piano","Cello y flauta","Piano y marimba","Piano y campanas","Cello y arpa","Flauta y cuerdas","Marimba y cello","Campanas y bajo","Piano y flauta","Arpa y piano","Cuerdas suaves","Cello y campanas","Marimba y flauta"]},
 ambient:{label:"Ambiental y especial",icon:"🌙",root:52,names:["Luz de habitación","Ventana bajo la lluvia","Nubes lentas","Jardín nocturno","Té entre estrellas","Rincón tranquilo","Luna de papel","Sueño despierto","Biblioteca silenciosa","Pequeña constelación"],instruments:["Piano y arpa","Flauta y cuerdas","Campanas suaves","Arpa y cello","Piano y marimba","Flauta y piano","Celesta y cuerdas","Guitarra suave","Piano ambiental","Arpa y campanas"]}
};
const motifs=[
[0,2,4,7,4,2,1,2,0,4,7,9,7,4,2,0],
[0,4,3,5,7,5,3,2,0,2,5,9,7,5,4,2],
[0,2,5,4,2,7,5,4,3,2,4,7,11,9,7,4],
[7,9,11,9,7,5,4,2,0,2,4,5,7,4,2,0],
[0,3,5,8,7,5,3,2,0,5,8,10,8,5,3,2],
[0,2,4,5,4,7,9,7,5,4,2,4,7,5,2,0],
[4,7,9,11,9,7,5,4,2,5,7,9,7,5,4,2],
[0,5,4,2,7,9,7,5,4,2,0,2,5,7,5,2],
[0,2,7,5,4,9,7,5,2,4,7,11,9,7,4,0],
[7,5,4,2,0,2,4,7,9,7,5,4,2,4,5,7]
];
const arrangements=[
{bpm:76,voice:"piano",pad:"strings",bass:"bass"},{bpm:82,voice:"bell",pad:"piano",bass:"bass"},
{bpm:88,voice:"flute",pad:"strings",bass:"bass"},{bpm:94,voice:"marimba",pad:"piano",bass:"bass"},
{bpm:101,voice:"harp",pad:"strings",bass:"bass"},{bpm:108,voice:"celesta",pad:"flute",bass:"bass"},
{bpm:72,voice:"guitar",pad:"strings",bass:"bass"},{bpm:115,voice:"marimba",pad:"flute",bass:"bass"},
{bpm:90,voice:"pluck",pad:"bell",bass:"bass"},{bpm:98,voice:"oboe",pad:"strings",bass:"bass"},
{bpm:79,voice:"piano",pad:"flute",bass:"bass"},{bpm:105,voice:"celesta",pad:"strings",bass:"bass"},
{bpm:120,voice:"marimba",pad:"piano",bass:"bass"},{bpm:86,voice:"harp",pad:"bell",bass:"bass"},
{bpm:112,voice:"guitar",pad:"flute",bass:"bass"},{bpm:68,voice:"oboe",pad:"strings",bass:"bass"},
{bpm:92,voice:"bell",pad:"harp",bass:"bass"},{bpm:124,voice:"pluck",pad:"strings",bass:"bass"},
{bpm:84,voice:"flute",pad:"piano",bass:"bass"},{bpm:100,voice:"celesta",pad:"marimba",bass:"bass"}
];
const scales=[[0,2,4,7,9,12,14,16,19,21,24,26],[0,2,3,5,7,9,10,12,14,15,17,19],[0,2,4,5,7,9,11,12,14,16,17,19],[0,2,3,5,7,8,10,12,14,15,17,19]];
const chordSets=[[0,5,3,4],[0,3,5,4],[0,4,5,3],[0,5,4,0]];
let musicChannel=null;try{musicChannel=new BroadcastChannel("molly-music-state");}catch{}
function announceMusic(playing){try{musicChannel?.postMessage({type:"playing",playing});}catch{}}
let season=localStorage.getItem("molly_current_season")||seasonFromDate();
if(!seasons[season])season=seasonFromDate();
let order=[],orderIndex=0,track=null,step=0,playing=false,timer=null,startedAt=0,elapsedBase=0,context=null,master=null,trackDuration=0,volume=.55;
const acClass=window.AudioContext||window.webkitAudioContext;
function seasonFromDate(){const m=new Date().getMonth();return m===11||m<=1?"winter":m<=4?"spring":m<=7?"summer":"autumn";}
function shuffle(items){const a=[...items];for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}
function buildOrder(){order=shuffle(Array.from({length:seasons[season].names.length},(_,i)=>i));orderIndex=0;}
function audio(){if(!acClass)return null;if(!context){context=new acClass();master=context.createGain();master.gain.value=volume;master.connect(context.destination);}return context;}
function hz(midi){return 440*Math.pow(2,(midi-69)/12);}
function voice(freq,duration,level,type){
 const ac=audio();if(!ac||!master)return;
 const now=ac.currentTime,osc=ac.createOscillator(),gain=ac.createGain(),filter=ac.createBiquadFilter();
 osc.type=type==="flute"||type==="celesta"||type==="harp"||type==="bell"?"sine":type==="strings"?"sawtooth":type==="oboe"?"triangle":type==="guitar"||type==="pluck"||type==="marimba"?"triangle":type==="bass"?"triangle":"triangle";
 osc.frequency.setValueAtTime(freq,now);
 filter.type="lowpass";filter.frequency.setValueAtTime(type==="strings"?1700:type==="flute"||type==="oboe"?2400:type==="bass"?420:5000,now);
 gain.gain.setValueAtTime(.0001,now);
 const peak=level*(type==="strings"?.32:type==="flute"?.7:type==="oboe"?.58:type==="bass"?.55:type==="harp"?.82:1);
 gain.gain.exponentialRampToValueAtTime(Math.max(.0002,peak),now+(type==="bell"?.008:.025));
 gain.gain.exponentialRampToValueAtTime(.0001,now+duration);
 osc.connect(filter);filter.connect(gain);gain.connect(master);osc.start(now);osc.stop(now+duration+.04);
 if(type==="bell"||type==="piano"||type==="marimba"||type==="celesta"||type==="harp"||type==="guitar"||type==="pluck"){
  const overtone=ac.createOscillator(),og=ac.createGain();overtone.type="sine";overtone.frequency.value=freq*(type==="bell"||type==="celesta"?2.76:type==="harp"?3.01:type==="guitar"?2.02:2);
  og.gain.setValueAtTime(.0001,now);og.gain.exponentialRampToValueAtTime(Math.max(.0001,peak*.22),now+.008);og.gain.exponentialRampToValueAtTime(.0001,now+duration*.55);
  overtone.connect(og);og.connect(master);overtone.start(now);overtone.stop(now+duration*.6);
 }
}
function seeded(seed){let x=seed>>>0;return ()=>{x=(x+0x6D2B79F5)>>>0;let t=x;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return ((t^(t>>>14))>>>0)/4294967296;};}
function currentTrack(){
 const meta=seasons[season],index=order[orderIndex],seasonSeed={winter:17,spring:53,summer:89,autumn:131,ambient:173}[season]||17;
 const rand=seeded((seasonSeed+1)*1009+(index+1)*7919),scale=scales[["winter","spring","summer","autumn"].indexOf(season)];
 const motif=[];let degree=Math.floor(rand()*5);
 for(let i=0;i<32;i++){
  if(i%8===0)degree=Math.floor(rand()*5);
  else {const roll=rand();degree+=roll<.22?-2:roll<.48?-1:roll<.78?1:roll<.93?2:(rand()<.5?-4:4);}
  degree=Math.max(0,Math.min(11,degree));
  motif.push(degree);
 }
 const rhythm=Array.from({length:32},(_,i)=>{const r=rand();return r<.12?1.5:r<.25?.75:1;});
 const progression=Array.from({length:8},(_,i)=>i===0?0:Math.floor(rand()*6));
 const arr=arrangements[index];
 return {index,name:meta.names[index],instrument:meta.instruments[index],arr,motif,rhythm,progression,meta};
}
function startTrack(index){
 stopTimer();if(index!==undefined)orderIndex=(index+seasons[season].names.length)%seasons[season].names.length;
 if(!order.length)buildOrder();
 track=currentTrack();step=0;elapsedBase=0;trackDuration=64*60/track.arr.bpm;
 $("season").textContent=track.meta.label.toUpperCase()+" · "+String(track.index+1).padStart(2,"0")+" / 20";
 $("track").textContent=track.name;$("subtitle").textContent=track.instrument+" · composición original";
 $("artIcon").textContent=track.meta.icon;$("duration").textContent=time(trackDuration);
 $("count").textContent=season==="ambient"?"10 pistas ambientales · 90 composiciones totales":"20 pistas por estación · festividades incluidas";
 if(playing){startedAt=performance.now();tick();}
}
function stopTimer(){if(timer){clearTimeout(timer);timer=null;}}
function tick(){
 if(!playing||!track)return;
 const ac=audio();if(!ac)return;
 const beat=60/track.arr.bpm/2,pattern=track.motif,idx=step%pattern.length;
 const scale=scales[Math.max(0,["winter","spring","summer","autumn"].indexOf(season))];
 const chord=track.progression[Math.floor(step/4)%track.progression.length];
 const root=track.meta.root+scale[chord%scale.length];
 const degree=pattern[idx],midi=track.meta.root+scale[degree%scale.length]+12;
 const accent=idx===0||idx===8;
 voice(hz(midi),beat*(track.arr.voice==="bell"||track.arr.voice==="celesta"?1.9:track.arr.voice==="harp"?1.6:1.25),accent?.075:.052,track.arr.voice);
 if(idx%2===0)voice(hz(track.meta.root+scale[(degree+3+(track.index%3))%scale.length]+12),beat*.85,.018,track.arr.pad);
 if(idx===0||idx===8||idx===16||idx===24) {
   [0,2,4].forEach((d,i)=>voice(hz(root+scale[(chord+d)%scale.length]+(i===2?12:0)),beat*7,.012,"strings"));
   voice(hz(track.meta.root-12+scale[chord%scale.length]),beat*3,.035,"bass");
 }
 step++;
 const elapsed=elapsedBase+(performance.now()-startedAt)/1000;
 $("progress").style.width=Math.min(100,elapsed/trackDuration*100)+"%";$("elapsed").textContent=time(Math.min(trackDuration,elapsed));
 if(step>=128){elapsedBase=0;orderIndex=(orderIndex+1)%seasons[season].names.length;if(orderIndex===0)buildOrder();startTrack(orderIndex);return;}
 timer=setTimeout(tick,beat*1000*(track.rhythm[idx]||1));
}
function time(n){const s=Math.max(0,Math.floor(n));return Math.floor(s/60)+":"+String(s%60).padStart(2,"0");}
async function play(){const ac=audio();if(!ac)return;if(ac.state==="suspended")await ac.resume();if(!track){if(!order.length)buildOrder();startTrack(0);}if(playing)return;playing=true;announceMusic(true);document.getElementById("radioMollySprite")?.classList.add("playing");startedAt=performance.now();$("toggle").textContent="Ⅱ";$("status").textContent="Reproduciendo";tick();}
function pause(){if(!playing)return;elapsedBase+=Math.max(0,(performance.now()-startedAt)/1000);playing=false;announceMusic(false);document.getElementById("radioMollySprite")?.classList.remove("playing");stopTimer();$("toggle").textContent="▶";$("status").textContent="En pausa";}
function next(){if(!order.length)buildOrder();orderIndex=(orderIndex+1)%seasons[season].names.length;if(orderIndex===0)buildOrder();startTrack(orderIndex);}
function previous(){if(!order.length)buildOrder();orderIndex=(orderIndex+seasons[season].names.length-1)%seasons[season].names.length;startTrack(orderIndex);}
function changeSeason(nextSeason){if(!seasons[nextSeason]||nextSeason===season)return;const wasPlaying=playing;pause();season=nextSeason;localStorage.setItem("molly_current_season",season);buildOrder();startTrack(0);if(wasPlaying)play();}
$("seasonSelect").value=season;$("seasonSelect").addEventListener("change",e=>changeSeason(e.target.value));
$("toggle").addEventListener("click",()=>playing?pause():play());
$("next").addEventListener("click",next);$("previous").addEventListener("click",previous);
$("volume").addEventListener("input",e=>{volume=Number(e.target.value)/100;$("volumeValue").textContent=e.target.value+"%";if(master)master.gain.setTargetAtTime(volume,context.currentTime,.04);});
window.addEventListener("storage",event=>{
 if(event.key==="molly_current_season"&&event.newValue)changeSeason(event.newValue);
 if(event.key==="molly_audio_preferences_v2"){try{const p=JSON.parse(event.newValue||"{}");if(p.music===false)pause();}catch{}}
});
window.addEventListener("beforeunload",()=>{pause();if(context)context.close().catch(()=>{});});
buildOrder();startTrack(0);
const settings=(()=>{try{return JSON.parse(localStorage.getItem("molly_audio_preferences_v2")||"{}");}catch{return {};}})();
if(settings.music===true&&new URLSearchParams(location.search).get("autoplay")==="1"){play().catch(()=>{$("status").textContent="Pulsa reproducir para activar el audio";});}
else $("status").textContent="Pulsa reproducir para comenzar";
})();