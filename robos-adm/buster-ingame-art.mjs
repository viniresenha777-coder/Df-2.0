import * as T from "/robos-adm/three/build/three.module.js";
import { USDLoader } from "/robos-adm/three/examples/jsm/loaders/USDLoader.js";
const renderer=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true});
renderer.setSize(192,192);
const scene=new T.Scene();
scene.add(new T.HemisphereLight(0xe1efff,0x746449,2.7));
const camera=new T.OrthographicCamera(-1.5,1.5,1.5,-1.5,.1,30);
camera.position.set(0,6,4);camera.lookAt(0,0,0);
const portraitCamera=new T.OrthographicCamera(-1.24,1.24,1.24,-1.24,.1,30);
portraitCamera.position.set(0,.12,6);portraitCamera.lookAt(0,0,0);
const parts=await Promise.all(["buster/0.bin","buster/1.bin","buster/2.bin","buster/3.bin","buster/4.bin","buster/5.bin","buster/6.bin","buster/7.bin","buster/8.bin","buster/9.bin"].map(async name=>{
 const response=await fetch(new URL(name,import.meta.url));
 if(!response.ok)throw new Error("Peça do modelo do Buster indisponível.");
 return response.arrayBuffer();
}));
const bytes=await new Blob(parts).arrayBuffer();
const model=await new Promise((resolve,reject)=>new USDLoader().parse(bytes,"",resolve,reject));
const rotors=[], ground=[];
model.traverse(obj=>{
  if(/boden/i.test(obj.name)||/boden/i.test(obj.material?.name||""))ground.push(obj);
  if(obj.isMesh&&/Drone_Turb_Blade_[LR]/.test(obj.name))
    rotors.push({mesh:obj,rest:obj.quaternion.clone(),direction:obj.name.includes("_L_")?1:-1});
});
for(const obj of ground)obj.removeFromParent();
const box=new T.Box3().setFromObject(model), size=box.getSize(new T.Vector3());
model.position.sub(box.getCenter(new T.Vector3()));
const body=new T.Group();body.add(model);body.scale.setScalar(2.2/Math.max(size.x,size.y,size.z));scene.add(body);
const axis=new T.Vector3(0,1,0), spin=new T.Quaternion();
export function busterFrame(angle,time,portrait=false){
  body.rotation.y=Math.PI/2-angle;
  for(const {mesh,rest,direction} of rotors)
    mesh.quaternion.copy(rest).multiply(spin.setFromAxisAngle(axis,time*.027*direction));
  renderer.render(scene,portrait?portraitCamera:camera);
  return renderer.domElement;
}
