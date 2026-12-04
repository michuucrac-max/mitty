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
 const torso=new THREE.Group();torso.position.y=.72;character.add(torso);
 ball(torso,wool,[0,.15,0],[.53,.58,.43]);
 const dress=new THREE.Group();dress.position.set(0,.08,.015);torso.add(dress);
 const skirt=new THREE.Mesh(new THREE.CylinderGeometry(.42,.72,.92,24,1),dressMat);skirt.position.y=-.24;dress.add(skirt);
 ball(dress,wool,[0,.22,.02],[.39,.14,.35]);
 // short legs and little shoes
 const legs=new THREE.Group();legs.position.y=.22;character.add(legs);
 for(const x of [-.22,.22]){
  rod(legs,wool,[x,0,0],[x,-.34,.01],.13);
  ball(legs,pink,[x,-.38,.12],[.23,.13,.29]);
  ball(legs,pink2,[x,-.32,.35],[.13,.035,.025]);
 }
 // Big head: deliberately oversized chibi proportions
 const head=new THREE.Group();head.position.set(0,2.22,.08);character.add(head);
 ball(head,wool,[0,0,0],[1.17,1.06,.83]);
 // Cloud-like wool scallops around the head
 for(let i=0;i<16;i++){
  const a=i*Math.PI*2/16;
  const x=Math.cos(a)*.91,y=Math.sin(a)*.82;
  ball(head,wool,[x,y,.05],[.37,.36,.31]);
 }
 for(const [x,y,r] of [[-.58,.66,.36],[-.2,.91,.35],[.2,.92,.36],[.59,.66,.36],[-.83,.16,.32],[.83,.16,.32],[-.58,-.56,.34],[.58,-.56,.34],[0,-.84,.3]])ball(head,wool,[x,y,.28],[r,r,r*.86]);
 // floppy pink ears
 for(const side of [-1,1]){
  const ear=ball(head,pink,[side*1.08,-.18,-.02],[.49,.26,.16]);ear.rotation.z=side*.2;
  const inner=ball(head,pink2,[side*1.1,-.16,.105],[.31,.14,.025]);inner.rotation.z=side*.2;
 }
 // Oversized glossy cartoon eyes
 const eyes=[];
 for(const side of [-1,1]){
  const eye=new THREE.Group();eye.position.set(side*.39,-.08,.755);head.add(eye);
  ball(eye,eyeMat,[0,0,0],[.155,.225,.075]);
  ball(eye,irisMat,[.012,-.018,.061],[.112,.17,.035]);
  ball(eye,white,[-.035,.09,.095],[.052,.066,.025]);
  ball(eye,white,[.055,-.075,.096],[.025,.031,.015]);
  eyes.push(eye);
  ball(head,pink2,[side*.67,-.39,.68],[.22,.105,.025]);
  for(let j=0;j<3;j++)ball(head,pink,[side*(.56+j*.09),-.37+(j%2)*.055,.715],[.026,.026,.012]);
 }
 ball(head,pink,[0,-.29,.79],[.09,.065,.035]);
 // Simple tiny smile
 const smile=new THREE.Mesh(new THREE.TorusGeometry(.085,.018,6,18,Math.PI),darkPink);smile.position.set(0,-.47,.77);smile.rotation.z=Math.PI;head.add(smile);
 // Large soft bow
 const bow=new THREE.Group();bow.position.set(-.66,.72,.72);bow.rotation.z=-.16;head.add(bow);
 const l=ball(bow,pink,[-.25,0,0],[.31,.22,.105]);l.rotation.z=-.32;
 const r=ball(bow,pink,[.25,0,0],[.31,.22,.105]);r.rotation.z=.32;
 ball(bow,darkPink,[0,0,.045],[.13,.14,.11]);
 // Cherry motif on the front of the dress
 const cherries=new THREE.Group();cherries.position.set(0,-.2,.74);dress.add(cherries);
 rod(cherries,leaf,[-.13,.13,0],[0,.31,0],.018);rod(cherries,leaf,[.13,.13,0],[0,.31,0],.018);
 ball(cherries,cherry,[-.15,.02,.02],[.13,.15,.08]);ball(cherries,cherry,[.15,.02,.02],[.13,.15,.08]);
 ball(cherries,leaf,[0,.31,.01],[.14,.045,.025]);
 // Stubby arms with waving pivots
 const arms=[];
 for(const side of [-1,1]){
  const arm=new THREE.Group();arm.position.set(side*.48,1.12,.02);character.add(arm);
  ball(arm,wool,[side*.12,-.12,0],[.22,.24,.2]);
  rod(arm,wool,[side*.1,-.12,.02],[side*.23,-.38,.12],.13);
  ball(arm,wool,[side*.24,-.4,.14],[.16,.16,.15]);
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
  camera.position.z=h<250?9.4:7.1;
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