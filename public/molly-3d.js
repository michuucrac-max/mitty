import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js";

const canvas=document.getElementById("molly-3d-canvas");
if(canvas){
 const host=canvas.parentElement;
 const scene=new THREE.Scene();
 const camera=new THREE.PerspectiveCamera(30,1,.1,100);
 camera.position.set(0,1.65,7.4);
 const renderer=new THREE.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:"low-power"});
 renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.5));
 renderer.setClearColor(0x000000,0);
 renderer.outputColorSpace=THREE.SRGBColorSpace;
 renderer.toneMapping=THREE.NoToneMapping;
 scene.add(new THREE.HemisphereLight(0xffffff,0xffcce0,2.2));
 const light=new THREE.DirectionalLight(0xffffff,1.5);light.position.set(-3,5,6);scene.add(light);
 const fill=new THREE.DirectionalLight(0xffb4d4,.7);fill.position.set(4,2,3);scene.add(fill);
 const toon=(color)=>new THREE.MeshToonMaterial({color});
 const wool=toon(0xfffbff), woolPink=toon(0xffeaf3), pink=toon(0xf58dbb), pink2=toon(0xffb5d3), darkPink=toon(0xb94d7d), dressMat=toon(0xf17eae), skin=toon(0xfff4f7), eyeMat=toon(0x63344e), irisMat=toon(0x9d4c70), white=toon(0xffffff), cherry=toon(0xd94378), leaf=toon(0x75b887);
 const sphere=new THREE.SphereGeometry(1,20,16);
 function ball(parent,material,pos,scale){const m=new THREE.Mesh(sphere,material);m.position.set(...pos);m.scale.set(...scale);parent.add(m);return m;}
 function rod(parent,material,a,b,r){const va=new THREE.Vector3(...a),vb=new THREE.Vector3(...b),d=new THREE.Vector3().subVectors(vb,va);const m=new THREE.Mesh(new THREE.CapsuleGeometry(r,Math.max(.01,d.length()-r*2),4,8),material);m.position.copy(va).add(vb).multiplyScalar(.5);m.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),d.normalize());parent.add(m);return m;}
 const character=new THREE.Group();scene.add(character);
 // Tiny body and rounded cherry-pink dress
 const torso=new THREE.Group();torso.position.y=.82;character.add(torso);
 ball(torso,wool,[0,.15,0],[.66,.72,.5]);
 const dress=new THREE.Group();dress.position.set(0,.08,.015);torso.add(dress);
 const skirt=new THREE.Mesh(new THREE.CylinderGeometry(.5,.82,1.08,28,1),dressMat);skirt.position.y=-.28;dress.add(skirt);
 ball(dress,wool,[0,.22,.02],[.39,.14,.35]);
 // short legs and little shoes
 const legs=new THREE.Group();legs.position.y=.28;character.add(legs);
 for(const x of [-.22,.22]){
  rod(legs,wool,[x,0,0],[x,-.48,.01],.15);
  ball(legs,pink,[x,-.52,.12],[.25,.14,.3]);
  ball(legs,pink2,[x,-.45,.37],[.14,.04,.025]);
 }
 // Big head: deliberately oversized chibi proportions
 const head=new THREE.Group();head.position.set(0,2.18,.08);character.add(head);
 ball(head,wool,[0,0,0],[.88,.82,.69]);
 // Cloud-like wool scallops around the head
 for(let i=0;i<16;i++){
  const a=i*Math.PI*2/16;
  const x=Math.cos(a)*.70,y=Math.sin(a)*.64;
  ball(head,wool,[x,y,.05],[.27,.27,.24]);
 }
 for(const [x,y,r] of [[-.43,.52,.27],[-.16,.7,.26],[.16,.7,.27],[.43,.52,.27],[-.64,.12,.24],[.64,.12,.24],[-.43,-.43,.26],[.43,-.43,.26],[0,-.62,.23]])ball(head,wool,[x,y,.25],[r,r,r*.86]);
 // floppy pink ears
 for(const side of [-1,1]){
  const ear=ball(head,pink,[side*.82,-.14,-.02],[.39,.21,.15]);ear.rotation.z=side*.2;
  const inner=ball(head,pink2,[side*.84,-.12,.09],[.25,.11,.025]);inner.rotation.z=side*.2;
 }
 // Oversized glossy cartoon eyes
 const eyes=[];
 for(const side of [-1,1]){
  const eye=new THREE.Group();eye.position.set(side*.29,-.05,.635);head.add(eye);
  ball(eye,eyeMat,[0,0,0],[.12,.17,.065]);
  ball(eye,irisMat,[.012,-.018,.061],[.085,.13,.03]);
  ball(eye,white,[-.025,.065,.08],[.04,.05,.02]);
  ball(eye,white,[.045,-.055,.08],[.02,.025,.014]);
  eyes.push(eye);
  ball(head,pink2,[side*.49,-.29,.57],[.16,.075,.02]);
  for(let j=0;j<3;j++)ball(head,pink,[side*(.42+j*.06),-.28+(j%2)*.045,.59],[.026,.026,.012]);
 }
 ball(head,pink,[0,-.22,.66],[.07,.05,.03]);
 // Simple tiny smile
 const smile=new THREE.Mesh(new THREE.TorusGeometry(.085,.018,6,18,Math.PI),darkPink);smile.position.set(0,-.37,.65);smile.rotation.z=Math.PI;head.add(smile);
 // Large soft bow
 const bow=new THREE.Group();bow.position.set(-.49,.53,.6);bow.rotation.z=-.16;head.add(bow);
 const l=ball(bow,pink,[-.19,0,0],[.24,.17,.08]);l.rotation.z=-.32;
 const r=ball(bow,pink,[.19,0,0],[.24,.17,.08]);r.rotation.z=.32;
 ball(bow,darkPink,[0,0,.04],[.1,.11,.08]);
 // Cherry motif on the front of the dress
 const cherries=new THREE.Group();cherries.position.set(0,-.2,.68);dress.add(cherries);
 rod(cherries,leaf,[-.13,.13,0],[0,.31,0],.018);rod(cherries,leaf,[.13,.13,0],[0,.31,0],.018);
 ball(cherries,cherry,[-.15,.02,.02],[.13,.15,.08]);ball(cherries,cherry,[.15,.02,.02],[.13,.15,.08]);
 ball(cherries,leaf,[0,.31,.01],[.14,.045,.025]);
 // Stubby arms with waving pivots
 const arms=[];
 for(const side of [-1,1]){
  const arm=new THREE.Group();arm.position.set(side*.59,1.24,.02);character.add(arm);
  ball(arm,wool,[side*.14,-.12,0],[.24,.26,.21]);
  rod(arm,wool,[side*.1,-.12,.02],[side*.25,-.42,.12],.14);
  ball(arm,wool,[side*.26,-.44,.14],[.18,.18,.16]);
  arms.push(arm);
 }
 // Small pastel ground shadow
 const shadow=new THREE.Mesh(new THREE.CircleGeometry(.82,32),new THREE.MeshBasicMaterial({color:0xe9a9c7,transparent:true,opacity:.18,depthWrite:false}));
 shadow.rotation.x=-Math.PI/2;shadow.position.y=.015;shadow.scale.set(1.2,.48,1);scene.add(shadow);
 let music=false,waveAt=-10,lastBlink=-10,blink=0;
 const pointer=new THREE.Vector2();
 host.addEventListener("pointermove",e=>{const b=host.getBoundingClientRect();pointer.x=(e.clientX-b.left)/b.width*2-1;pointer.y=-((e.clientY-b.top)/b.height*2-1);});
 host.addEventListener("pointerleave",()=>pointer.set(0,0));
 host.addEventListener("molly:wave",()=>waveAt=performance.now()/1000);
 host.addEventListener("molly:music",e=>music=!!e.detail?.playing);
 try{const bus=new BroadcastChannel("molly-music-state");bus.addEventListener("message",e=>{if(e.data?.type==="playing")music=!!e.data.playing;});}catch{}
 function resize(){
  const w=Math.max(1,host.clientWidth),h=Math.max(1,host.clientHeight);
  renderer.setSize(w,h,false);camera.aspect=w/h;
  camera.position.z=h<250?9.4:7.35;
  camera.position.y=1.55;camera.lookAt(0,1.55,0);camera.updateProjectionMatrix();
 }
 new ResizeObserver(resize).observe(host);resize();
 const clock=new THREE.Clock();
 function animate(){
  requestAnimationFrame(animate);const t=clock.getElapsedTime();
  torso.position.y=.72+Math.sin(t*2)*.025;
  head.rotation.z=THREE.MathUtils.lerp(head.rotation.z,pointer.x*.11,.06);
  head.rotation.x=THREE.MathUtils.lerp(head.rotation.x,-pointer.y*.08,.06);
  eyes.forEach(e=>{e.rotation.y=pointer.x*.13;e.rotation.x=-pointer.y*.1;});
  if(t-lastBlink>3.5+Math.sin(t*.6)*1.1){lastBlink=t;blink=.85;}
  blink=Math.max(0,blink-.12);eyes.forEach(e=>e.scale.y=1-blink);
  const w=t-waveAt;
  if(w>=0&&w<1.7)arms[1].rotation.z=-.75-Math.sin(w*13)*.55;
  else arms[1].rotation.z=THREE.MathUtils.lerp(arms[1].rotation.z,0,.1);
  if(music){character.rotation.y=Math.sin(t*3.6)*.12;torso.rotation.z=Math.sin(t*5)*.055;arms[0].rotation.z=Math.sin(t*5)*.16;arms[1].rotation.z=Math.cos(t*5)*.16;character.position.y=Math.abs(Math.sin(t*5))*.075;}
  else{character.rotation.y=THREE.MathUtils.lerp(character.rotation.y,pointer.x*.05,.05);torso.rotation.z=THREE.MathUtils.lerp(torso.rotation.z,0,.08);arms[0].rotation.z=THREE.MathUtils.lerp(arms[0].rotation.z,0,.08);character.position.y=Math.sin(t*1.5)*.02;}
  renderer.render(scene,camera);
 }
 animate();
}