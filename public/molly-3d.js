import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js";

const canvas=document.getElementById("molly-3d-canvas");
if(canvas){
  const host=canvas.parentElement;
  const scene=new THREE.Scene();
  const camera=new THREE.PerspectiveCamera(32,1,.1,100);
  camera.position.set(0,1.65,7.6);
  const renderer=new THREE.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:"low-power"});
  renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.7));
  renderer.setClearColor(0x000000,0);
  renderer.outputColorSpace=THREE.SRGBColorSpace;
  renderer.toneMapping=THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.25;
  scene.add(new THREE.HemisphereLight(0xfff4fb,0x9b7894,2.0));
  const key=new THREE.DirectionalLight(0xffffff,3.1);key.position.set(-3,6,6);scene.add(key);
  const rim=new THREE.DirectionalLight(0xff9fcb,2.0);rim.position.set(4,3,-3);scene.add(rim);
  const mat=(color,roughness=.72)=>new THREE.MeshStandardMaterial({color,roughness});
  const wool=mat(0xfff8fb), woolShade=mat(0xffeaf2), pink=mat(0xf28bb9), pinkLight=mat(0xffb7d4), deepPink=mat(0xc94f88), dressMat=mat(0xf27eae), white=mat(0xffffff), dark=mat(0x563044,.32), iris=mat(0x7b3b59,.25), cherry=mat(0xd83c70), leaf=mat(0x75a979);
  const sphere=new THREE.SphereGeometry(1,28,22);
  function ball(parent,material,pos,scale){const m=new THREE.Mesh(sphere,material);m.position.set(...pos);m.scale.set(...scale);parent.add(m);return m;}
  function capsule(parent,material,a,b,r){const va=new THREE.Vector3(...a),vb=new THREE.Vector3(...b),d=new THREE.Vector3().subVectors(vb,va);const m=new THREE.Mesh(new THREE.CapsuleGeometry(r,Math.max(.01,d.length()-2*r),5,12),material);m.position.copy(va).add(vb).multiplyScalar(.5);m.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),d.normalize());parent.add(m);return m;}
  const root=new THREE.Group();scene.add(root);
  const body=new THREE.Group();body.position.y=1.05;root.add(body);
  ball(body,wool,[0,0,0],[.69,.75,.52]);
  const dress=new THREE.Group();dress.position.set(0,-.03,.02);body.add(dress);
  const skirt=new THREE.Mesh(new THREE.CylinderGeometry(.48,.91,1.22,40,1,false),dressMat);skirt.position.y=-.12;dress.add(skirt);
  const collar=ball(dress,wool,[0,.47,.03],[.42,.16,.38]);
  // legs and shoes
  const legs=new THREE.Group();legs.position.y=.18;root.add(legs);
  for(const x of [-.28,.28]){capsule(legs,wool,[x,-.08,0],[x,-.67,.03],.19);ball(legs,pink,[x,-.7,.16],[.27,.16,.34]);ball(legs,pinkLight,[x,-.64,.38],[.18,.045,.035]);}
  // sleeves and independently animated arms
  const arms=[];
  for(const side of [-1,1]){
    const pivot=new THREE.Group();pivot.position.set(side*.55,1.53,0);root.add(pivot);
    ball(pivot,wool,[side*.16,-.2,0],[.25,.3,.24]);
    capsule(pivot,wool,[side*.12,-.12,0],[side*.27,-.54,.12],.16);
    ball(pivot,wool,[side*.27,-.57,.13],[.19,.19,.18]);
    arms.push(pivot);
  }
  // fluffy head and face
  const head=new THREE.Group();head.position.set(0,2.63,.05);root.add(head);
  ball(head,wool,[0,0,0],[1.0,.92,.78]);
  const puffs=[];
  for(let i=0;i<18;i++){const a=i*Math.PI*2/18;const x=Math.cos(a)*.79,y=Math.sin(a)*.72;const puff=ball(head,wool,[x,y,.04],[.31,.32,.29]);puffs.push(puff);}
  for(const [x,y,s] of [[-.52,.55,.32],[-.18,.8,.3],[.2,.83,.31],[.53,.58,.32],[-.7,.12,.28],[.7,.12,.28],[-.5,-.48,.3],[.45,-.5,.3],[0,-.75,.27]])ball(head,wool,[x,y,.28],[s,s,s*.9]);
  // ears
  for(const side of [-1,1]){
    const ear=ball(head,pink,[side*.98,-.12,-.03],[.48,.25,.18]);ear.rotation.z=side*.25;
    const inner=ball(head,pinkLight,[side*1.0,-.1,.105],[.3,.13,.035]);inner.rotation.z=side*.25;
  }
  // face, eyes are groups to follow pointer
  const eyeGroups=[];
  for(const side of [-1,1]){
    const eye=new THREE.Group();eye.position.set(side*.34,-.06,.69);head.add(eye);
    ball(eye,dark,[0,0,0],[.105,.18,.065]);
    ball(eye,iris,[.018,-.015,.052],[.063,.11,.025]);
    ball(eye,white,[-.015,.07,.075],[.035,.045,.018]);
    eyeGroups.push(eye);
    ball(head,pinkLight,[side*.56,-.34,.62],[.19,.09,.035]);
    // tiny blush dots
    for(let j=0;j<3;j++)ball(head,pink,[side*(.48+j*.07),-.32+(j%2)*.07,.66],[.025,.025,.014]);
  }
  ball(head,deepPink,[0,-.27,.73],[.075,.06,.035]);
  // tiny smiling mouth
  const mouth=new THREE.Mesh(new THREE.TorusGeometry(.075,.018,8,24,Math.PI),deepPink);mouth.position.set(0,-.42,.72);mouth.rotation.z=Math.PI;head.add(mouth);
  // bow at upper-left
  const bow=new THREE.Group();bow.position.set(-.58,.63,.72);bow.rotation.z=-.18;head.add(bow);
  const bowL=ball(bow,pink,[ -.2,0,0],[.25,.18,.09]);bowL.rotation.z=-.35;
  const bowR=ball(bow,pink,[ .2,0,0],[.25,.18,.09]);bowR.rotation.z=.35;
  ball(bow,deepPink,[0,0,.04],[.11,.12,.1]);
  // cherry motif on dress
  const cherryGroup=new THREE.Group();cherryGroup.position.set(0,-.08,.86);dress.add(cherryGroup);
  const stem1=capsule(cherryGroup,leaf,[-.12,.12,0],[0,.31,0],.018);
  const stem2=capsule(cherryGroup,leaf,[.12,.12,0],[0,.31,0],.018);
  ball(cherryGroup,cherry,[-.15,.02,.02],[.12,.14,.09]);ball(cherryGroup,cherry,[.15,.02,.02],[.12,.14,.09]);
  ball(cherryGroup,leaf,[0,.32,.01],[.13,.045,.025]);
  // wool cuffs
  for(const side of [-1,1])ball(body,wool,[side*.55,.37,.05],[.23,.22,.22]);
  // soft contact shadow
  const shadow=new THREE.Mesh(new THREE.CircleGeometry(.95,48),new THREE.MeshBasicMaterial({color:0x9b5279,transparent:true,opacity:.12,depthWrite:false}));shadow.rotation.x=-Math.PI/2;shadow.position.set(0,.015,0);shadow.scale.set(1.3,.48,1);scene.add(shadow);
  const pointer=new THREE.Vector2(0,0);let waveAt=-10,music=false,lastBlink=-10,blink=0;\n  try{const musicBus=new BroadcastChannel("molly-music-state");musicBus.addEventListener("message",e=>{if(e.data?.type==="playing")music=!!e.data.playing;});}catch{}
  host.addEventListener("pointermove",e=>{const r=host.getBoundingClientRect();pointer.x=((e.clientX-r.left)/r.width-.5)*2;pointer.y=-(((e.clientY-r.top)/r.height-.5)*2);});
  host.addEventListener("pointerleave",()=>pointer.set(0,0));
  host.addEventListener("molly:wave",()=>{waveAt=performance.now()/1000;});
  host.addEventListener("molly:music",e=>{music=!!e.detail?.playing;});
  function resize(){const w=Math.max(1,host.clientWidth),h=Math.max(1,host.clientHeight);renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();}
  new ResizeObserver(resize).observe(host);resize();
  const clock=new THREE.Clock();
  function animate(){
    requestAnimationFrame(animate);
    const t=clock.getElapsedTime();
    body.position.y=1.05+Math.sin(t*2.1)*.035;
    head.rotation.z=THREE.MathUtils.lerp(head.rotation.z,pointer.x*.13,.055);
    head.rotation.x=THREE.MathUtils.lerp(head.rotation.x,-pointer.y*.09,.055);
    eyeGroups.forEach(eye=>{eye.position.x=eye.position.x;eye.rotation.y=pointer.x*.16;eye.rotation.x=-pointer.y*.12;});
    root.rotation.y=THREE.MathUtils.lerp(root.rotation.y,pointer.x*.09,.04);
    if(t-lastBlink>3.4+Math.sin(t*.7)*1.3){lastBlink=t;blink=.18;}
    blink=Math.max(0,blink-.035);
    eyeGroups.forEach(eye=>{eye.scale.y=1-blink;});
    const waveTime=t-waveAt;
    if(waveTime>=0&&waveTime<1.8){arms[1].rotation.z=-Math.sin(waveTime*12)*.62-.75;}
    else arms[1].rotation.z=THREE.MathUtils.lerp(arms[1].rotation.z,0,.09);
    if(music){root.rotation.y+=Math.sin(t*4)*.008;body.rotation.z=Math.sin(t*5)*.045;arms[0].rotation.z=Math.sin(t*5)*.12;arms[1].rotation.z=Math.cos(t*5)*.12;}
    else{body.rotation.z=THREE.MathUtils.lerp(body.rotation.z,0,.06);arms[0].rotation.z=THREE.MathUtils.lerp(arms[0].rotation.z,0,.08);}
    root.position.y=music?Math.abs(Math.sin(t*5))*.09:Math.sin(t*1.6)*.025;
    renderer.render(scene,camera);
  }
  animate();
}
