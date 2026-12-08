import * as T from "/robos-adm/three/build/three.module.js";
import {GLTFLoader} from "/robos-adm/three/examples/jsm/loaders/GLTFLoader.js";

const renderer=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true});
renderer.setSize(192,192);
const scene=new T.Scene(),camera=new T.OrthographicCamera(-1.65,1.65,1.65,-1.65,.1,30);
camera.position.set(0,7,5);camera.lookAt(0,0,0);
const portraitCamera=new T.OrthographicCamera(-1.5,1.5,1.5,-1.5,.1,30);
portraitCamera.position.set(0,.25,6);portraitCamera.lookAt(0,0,0);
scene.add(new T.HemisphereLight(0xf0f7ff,0x82755b,2.6));
const light=new T.DirectionalLight(0xffe2a1,2.8);
light.position.set(2,5,4);scene.add(light);
const {scene:model,animations}=await new GLTFLoader().loadAsync("/robos-adm/sci-fi-assets/scene.gltf");
const bounds=new T.Box3().setFromObject(model);
const pivot=new T.Group();
pivot.add(model);scene.add(pivot);
model.position.sub(bounds.getCenter(new T.Vector3()));
const size=bounds.getSize(new T.Vector3());
pivot.scale.setScalar(2.55/Math.max(size.x,size.y,size.z));
const mixer=new T.AnimationMixer(model);
const clip=animations[0];
const isShot=track=>/^(Gattling_Gun_2_low|polySurface6|pPlane5|pPlane6)\./.test(track.name);
const flight=mixer.clipAction(new T.AnimationClip("Voo",clip.duration,clip.tracks.filter(track=>!isShot(track)))).play();
const firing=mixer.clipAction(new T.AnimationClip("Disparo",clip.duration,clip.tracks.filter(isShot))).play();
const flashes=["pPlane5","pPlane6"].map(name=>model.getObjectByName(name)).filter(Boolean);
let last=performance.now();
export function combatDroneFrame(angle,shooting,portrait=false){
  const now=performance.now();
  firing.paused=!shooting;
  for(const flash of flashes)flash.visible=shooting;
  mixer.update(Math.min(.05,(now-last)/1000));
  last=now;
  pivot.rotation.y=portrait?0:Math.PI/2-angle;
  renderer.render(scene,portrait?portraitCamera:camera);
  return renderer.domElement;
}
