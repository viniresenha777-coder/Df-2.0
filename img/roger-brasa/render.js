import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const origin = location.origin;
const fetchAsset = async name => {
  const response = await fetch(name);
  if (!response.ok) throw Error('Falha ao carregar ' + name);
  return response;
};
try {
  const loader = new GLTFLoader();
  const modelParts = ['roger-model-1.bin', 'roger-model-2.bin'];
  const [parts, fbx, weaponModel] = await Promise.all([
    Promise.all(modelParts.map(async name => (await fetchAsset(name)).arrayBuffer())),
    fetchAsset('passos.json').then(response => response.json()),
    loader.loadAsync('../previa-brasa/brasa-fantasma.glb'),
  ]);
  const binary = new Blob(parts).stream().pipeThrough(new DecompressionStream('gzip'));
  const gltf = await loader.parseAsync(await new Response(binary).arrayBuffer(), './');
  const scene = new T.Scene();
  const model = gltf.scene;
  scene.add(model);
  scene.add(new T.HemisphereLight(0xfff2e4, 0x86838d, 2.1));
  const key = new T.DirectionalLight(0xfff1df, 2.25);
  key.position.set(2, 4, 5);
  scene.add(key);
  const renderer = new T.WebGLRenderer({alpha:true, antialias:true, preserveDrawingBuffer:true});
  renderer.setClearColor(0,0);
  renderer.setSize(192,256);
  renderer.toneMapping = T.ACESFilmicToneMapping;
  const camera = new T.OrthographicCamera(-1.05,1.05,1.4,-1.4,.01,30);

  const box = new T.Box3().setFromObject(model,true);
  const center = box.getCenter(new T.Vector3());
  const height = box.max.y-box.min.y;
  model.scale.setScalar(1.75/height);
  model.position.copy(center).multiplyScalar(-1.75/height);

  function rigBone(name) {
    return model.getObjectByName(name.replace(/_0\d+$/, ""));
  }
  const arms = ['R','L'].map(side => {
    const joint = part => rigBone('CC_Base_'+side+'_'+part+'_'+({R:{Upperarm:'078',Forearm:'079',Hand:'083'},L:{Upperarm:'050',Forearm:'051',Hand:'055'}})[side][part]);
    return {side, upper:joint('Upperarm'), elbow:joint('Forearm'), hand:joint('Hand')};
  });
  if (arms.some(arm=>!arm.upper||!arm.elbow||!arm.hand)) throw Error('O esqueleto dos braços não foi encontrado');
  const world = joint => joint.getWorldPosition(new T.Vector3());
  function pointBone(joint,child,direction) {
    const current=world(child).sub(world(joint)).normalize();
    const delta=new T.Quaternion().setFromUnitVectors(current,direction.clone().normalize());
    const parent=joint.parent.getWorldQuaternion(new T.Quaternion());
    joint.quaternion.copy(parent.clone().invert().multiply(delta).multiply(parent).multiply(joint.quaternion));
    model.updateMatrixWorld(true);
  }
  function neutral(armed) {
    model.updateMatrixWorld(true);
    for(const {side,upper,elbow,hand} of arms) {
      const shoulder=world(upper);
      const sign=Math.sign(shoulder.x-world(model).x)||1;
      if(!armed) {
        pointBone(upper,elbow,new T.Vector3(sign*.11,-1,.02));
        pointBone(elbow,hand,new T.Vector3(sign*.015,-1,.10));
        continue;
      }
      const upperLength=shoulder.distanceTo(world(elbow)), foreLength=world(elbow).distanceTo(world(hand));
      const target=shoulder.clone();
      target.x *= side==='R' ? .68 : .1;
      // Mantém a empunhadura na altura da Ana, dentro do alcance do braço de apoio do Roger.
      target.y -= side==='R' ? .235 : .25;
      target.z += side==='R' ? .23 : .38;
      const axis=target.clone().sub(shoulder);
      const distance=T.MathUtils.clamp(axis.length(),Math.abs(upperLength-foreLength)+.001,upperLength+foreLength-.001);
      axis.normalize();
      target.copy(shoulder).addScaledVector(axis,distance);
      const along=(upperLength**2-foreLength**2+distance**2)/(2*distance);
      const bend=new T.Vector3(sign*.7,-1,-.12);
      bend.addScaledVector(axis,-bend.dot(axis)).normalize();
      const elbowTarget=shoulder.clone().addScaledVector(axis,along).addScaledVector(bend,Math.sqrt(Math.max(0,upperLength**2-along**2)));
      pointBone(upper,elbow,elbowTarget.sub(shoulder));
      pointBone(elbow,hand,target.sub(world(elbow)));
    }
  }
  const legs = [
    ['CC_Base_L_Thigh_04','CC_Base_L_Calf_05','CC_Base_L_Foot_06'],
    ['CC_Base_R_Thigh_018','CC_Base_R_Calf_019','CC_Base_R_Foot_021']
  ].map(parts=>parts.map(rigBone));
  if (legs.flat().some(bone=>!bone)) throw Error('O esqueleto das pernas não foi encontrado');
const gun=weaponModel.scene;
scene.add(gun);
const gripMarker=gun.getObjectByName('Empunhadura');
const muzzleMarker=gun.getObjectByName('Boca_do_cano') ?? gun.getObjectByName('Boca do cano');
if (!gripMarker || !muzzleMarker) throw Error('Marcadores da Brasa-Fantasma ausentes.');
const grip=world(gripMarker), support=grip.clone().add(new T.Vector3(0,.04,.21));
const supportBones=arms[1].hand.getObjectsByProperty('isBone',true);
const supportFingers=['Index','Mid','Ring','Pinky'].map(name=>
  [1,2,3].map(segment=>supportBones.find(bone=>bone.name==='CC_Base_L_'+name+segment))
);
const middleKnuckle=supportFingers[1][0];
const triggerBones=arms[0].hand.getObjectsByProperty('isBone',true);
const triggerFingers=['Index','Mid','Ring','Pinky'].map(name=>
  [1,2,3].map(segment=>triggerBones.find(bone=>bone.name==='CC_Base_R_'+name+segment))
);
if ([...supportFingers,...triggerFingers].flat().some(bone=>!bone)) throw Error('O esqueleto dos dedos não foi encontrado.');
gun.traverse(mesh=>{
 if(!mesh.isMesh) return;
 for(const material of [mesh.material].flat()){
   if(!material.emissiveMap) continue;
   material.emissiveIntensity=1.85;
   material.toneMapped=false;
 }
});
const gunScale=.78;
gun.scale.setScalar(gunScale);
const rest=new Map(); model.traverse(b=>{if(b.isBone)rest.set(b,b.quaternion.clone())});
const spine=['CC_Base_Spine01_034','CC_Base_Spine02_035'].map(rigBone);
const cape = model.getObjectByName('Medieval_Hooded_Cloak');
if (!cape?.isMesh || !spine[1]) throw Error('A capa ou a articulação do tronco não foi encontrada.');
scene.updateMatrixWorld(true);
const capeRest = cape.geometry;
const capeToWorld = cape.matrixWorld.clone();
const capeBounds = new T.Box3().setFromObject(cape, true);
const capeCenter = capeBounds.getCenter(new T.Vector3());
const capeSize = capeBounds.getSize(new T.Vector3());
const localUnits = new T.Matrix3().setFromMatrix4(capeToWorld.clone().invert());
spine[1].attach(cape);
cape.visible = false;

const capeFrames = new Map();
function animateCape(frame, moving) {
 const key = moving ? frame : -1;
 if (key === -1) {
   cape.geometry = capeRest;
   return;
 }
 if (!capeFrames.has(key)) {
   const phase = frame * Math.PI / 4;
   const geometry = capeRest.clone();
   const positions = geometry.attributes.position;
   const vertex = new T.Vector3(), rest = new T.Vector3(), offset = new T.Vector3();
   for (let index = 0; index < positions.count; index++) {
     vertex.fromBufferAttribute(capeRest.attributes.position, index);
     rest.copy(vertex).applyMatrix4(capeToWorld);
     const drop = (capeBounds.max.y - rest.y) / capeSize.y;
     // Os ombros ficam presos ao tronco. A folga aumenta em direção à barra.
     const loose = T.MathUtils.smoothstep(drop, .26, 1);
     if (!loose) continue;
     const across = (rest.x - capeCenter.x) / (capeSize.x / 2);
     const delayed = phase - drop * 1.3;
     const swing = Math.sin(delayed);
     const step = Math.cos(2 * delayed + .65 * across);
     const trail = -.075 - .035 * step;
     offset.set(.085 * swing, .018 * step + .022 * across * swing,
       trail + .048 * Math.sin(delayed + across * 1.5));
     offset.multiplyScalar(loose).applyMatrix3(localUnits);
     vertex.add(offset);
     positions.setXYZ(index, vertex.x, vertex.y, vertex.z);
   }
   geometry.computeVertexNormals();
   geometry.computeBoundingSphere();
   capeFrames.set(key, geometry);
 }
 cape.geometry = capeFrames.get(key);
}

function reach({upper,elbow,hand},target){
 const shoulder=world(upper), axis=target.clone().sub(shoulder), distance=axis.length();
 const upperLength=shoulder.distanceTo(world(elbow)), foreLength=world(elbow).distanceTo(world(hand));
 const reachDistance=T.MathUtils.clamp(distance,Math.abs(upperLength-foreLength)+.001,upperLength+foreLength-.001);
 axis.normalize();
 const wrist=shoulder.clone().addScaledVector(axis,reachDistance);
 const along=(upperLength**2-foreLength**2+reachDistance**2)/(2*reachDistance);
 const bend=world(elbow).sub(shoulder);
 bend.addScaledVector(axis,-bend.dot(axis)).normalize();
 pointBone(upper,elbow,axis.multiplyScalar(along).addScaledVector(bend,Math.sqrt(Math.max(0,upperLength**2-along**2))));
 pointBone(elbow,hand,wrist.sub(world(elbow)));
}
function pose(f,turn){
 for(const [b,q] of rest)b.quaternion.copy(q);
 model.updateMatrixWorld(true);
 const s=fbx[f];
 for(const [i,side] of ['L','R'].entries()){
 const names=['Thigh','Calf','Foot'].map(n=>s[side+'_'+n]);
 for(let j=0;j<2;j++){const [a,b]=names.slice(j);pointBone(legs[i][j],legs[i][j+1],new T.Vector3(b[0]-a[0],b[2]-a[2],a[1]-b[1]))}
 }
 neutral(true);
 for(const b of spine){const axis=new T.Vector3(0,1,0).applyQuaternion(b.parent.getWorldQuaternion(new T.Quaternion()).invert());b.quaternion.premultiply(new T.Quaternion().setFromAxisAngle(axis,turn/2));model.updateMatrixWorld(true)}
 gun.rotation.y=turn;
 const rightArm=arms[0], leftArm=arms[1];
 const forward=new T.Vector3(0,0,.005).applyQuaternion(gun.quaternion);
 const wristBelowGrip=new T.Vector3(0,-.016,-.006).applyQuaternion(gun.quaternion);
 reach(rightArm,world(rightArm.hand).add(forward).add(wristBelowGrip));
 gun.position.copy(world(rightArm.hand)).sub(wristBelowGrip)
   .sub(grip.clone().multiplyScalar(gunScale).applyQuaternion(gun.quaternion));
 // A palma sobe da altura do pulso até a empunhadura. Os dedos fecham pelo lado da arma.
 const triggerGrip=world(rightArm.hand).sub(wristBelowGrip);
 const palm=new T.Vector3(.24,.68,.39).applyQuaternion(gun.quaternion);
 pointBone(rightArm.hand,triggerFingers[1][0],palm);
 for(const [index,[base,middle,tip]] of triggerFingers.entries()){
   const alongGrip=world(middle).sub(world(base)).normalize();
   const towardGrip=triggerGrip.clone().sub(world(base)).normalize();
   const curl=alongGrip.lerp(towardGrip,index===0?.45:.75);
   pointBone(base,middle,curl);
   pointBone(middle,tip,triggerGrip.clone().sub(world(middle)));
 }
 const target=support.clone().multiplyScalar(gunScale).applyQuaternion(gun.quaternion).add(gun.position);
 const wristOffset=new T.Vector3(.023,-.022,-.018).applyQuaternion(gun.quaternion);
 const wristTarget=target.clone().add(wristOffset);
 reach(leftArm,wristTarget);
 const palmDirection=target.clone().sub(world(leftArm.hand));
 pointBone(leftArm.hand,middleKnuckle,palmDirection);
 for(const [base,middle,tip] of supportFingers){
   const curl=world(middle).sub(world(base)).normalize().add(new T.Vector3(0,.65,0));
   pointBone(base,middle,curl);
   pointBone(middle,tip,curl.add(new T.Vector3(0,.65,0)));
 }
 return wristTarget.distanceTo(world(leftArm.hand));
}

function renderPose(row,frame,turn,moving=false,wearCape=false){
 pose(frame,turn);
 cape.visible = wearCape;
 if (wearCape) animateCape(frame,moving);
 const angle=Math.PI+row*Math.PI/4;
 camera.position.set(Math.sin(angle)*4,3.8,Math.cos(angle)*4);
 camera.lookAt(0,0,0);
 renderer.render(scene,camera);
}

  window.addEventListener('message', async event => {
    if (event.origin !== origin || event.source !== parent || event.data?.type !== 'fm-roger-pose') return;
    const {request, row, frame, turn, moving, wearCape} = event.data;
    renderPose(row, frame, turn, moving, wearCape);
    const project = point => {
      const p = point.project(camera);
      return { x: (p.x + 1) / 2, y: (1 - p.y) / 2 };
    };
    const tip = world(muzzleMarker);
    const back = tip.clone().sub(new T.Vector3(0,0,.25).applyQuaternion(gun.quaternion));
    const bitmap = await createImageBitmap(renderer.domElement);
    parent.postMessage({type: 'fm-roger-frame', request, bitmap, muzzle: project(tip),
      barrel: project(back), grip: project(world(gripMarker))}, origin, [bitmap]);
  });
  parent.postMessage({type: 'fm-roger-ready'}, origin);
} catch (error) {
  console.warn('Renderizador do Roger:', error);
  parent.postMessage({type: 'fm-roger-error'}, origin);
}
