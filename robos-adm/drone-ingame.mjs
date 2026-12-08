import * as T from "/robos-adm/three/build/three.module.js";
import {GLTFLoader} from "/robos-adm/three/examples/jsm/loaders/GLTFLoader.js";

const renderer=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true});
renderer.setSize(256,256,false);
renderer.setClearColor(0,0);
renderer.toneMapping=T.ACESFilmicToneMapping;
const scene=new T.Scene();
scene.add(new T.HemisphereLight(0xe3f1ff,0x8d7c5f,2.7));
const light=new T.DirectionalLight(0xffe7b8,2.8);
light.position.set(2,5,3);scene.add(light);
const camera=new T.OrthographicCamera(-2.5,2.5,2.5,-2.5,.1,50);
camera.position.set(0,8,5.1);camera.lookAt(0,1,0);
camera.updateMatrixWorld();
const drone=new T.Group();
scene.add(drone);
const hips=new T.Group(),torso=new T.Group();
drone.add(hips,torso);
let legs,rest,muzzle,muzzleFlash,phase=0,walkBlend=0;
const {scene:model}=await new GLTFLoader().loadAsync("/robos-adm/model/scene.gltf");
  model.updateMatrixWorld(true);
  const box=new T.Box3().setFromObject(model), size=box.getSize(new T.Vector3()), center=box.getCenter(new T.Vector3());
  const scale=2.75/size.y;
  function localMesh(name){
    const source=model.getObjectByName(name);
    const geometry=source.geometry.clone().applyMatrix4(source.matrixWorld);
    geometry.translate(-center.x,-box.min.y,-center.z).scale(scale,scale,scale);
    const mesh=new T.Mesh(geometry,source.material);
    mesh.castShadow=true;mesh.frustumCulled=false;
    return mesh;
  }
  legs=localMesh("Legs_Legs_0");hips.add(legs);
  rest=Float32Array.from(legs.geometry.attributes.position.array);
  legs.geometry.attributes.position.setUsage(T.DynamicDrawUsage);
  const upper=localMesh("Torso_Torso_0");
  const pivot=model.getObjectByName("Torso").getWorldPosition(new T.Vector3());
  torso.position.set(0,(pivot.y-box.min.y)*scale,0);
  upper.geometry.translate(0,-torso.position.y,0);torso.add(upper);
  const verts=upper.geometry.attributes.position;
  let minZ=Infinity,maxZ=-Infinity;
  for(let i=0;i<verts.count;i++)if(verts.getY(i)+torso.position.y>2){minZ=Math.min(minZ,verts.getZ(i));maxZ=Math.max(maxZ,verts.getZ(i));}
  let centerX=0,centerY=0,n=0;
  const front= Math.abs(maxZ)>=Math.abs(minZ) ? -1 : 1;
  const end = front===1 ? maxZ : minZ;
  for(let i=0;i<verts.count;i++){
    if(verts.getY(i)+torso.position.y>2 && Math.abs(verts.getZ(i)-end)<.07){centerX+=verts.getX(i);centerY+=verts.getY(i);n++;}
  }
  muzzle=new T.Object3D();muzzle.position.set(centerX/n,centerY/n,end);torso.add(muzzle);
  muzzleFlash=new T.Mesh(new T.SphereGeometry(.12,8,8),new T.MeshBasicMaterial({color:0xffbc54}));
  muzzleFlash.visible=false;muzzle.add(muzzleFlash);
  torso.userData.aimOffset=front<0?Math.PI:0;
function animateLegs(){
  const pose=legs.geometry.attributes.position, hipY=1.08, kneeY=.59;
  for(let i=0;i<rest.length;i+=3){
    const x=rest[i], y=rest[i+1], z=rest[i+2];
    const side=x<0?-1:1;
    const stride=Math.sin(phase)*side;
    const swing=.40*stride*walkBlend*T.MathUtils.clamp(Math.abs(x)*9,0,1);
    const knee=Math.max(0,-stride)*.25*walkBlend*T.MathUtils.clamp((kneeY-y)/kneeY,0,1);
    const dy=y-hipY, angle=swing+knee;
    pose.array[i+1]=Math.max(.018,hipY+dy*Math.cos(angle)-z*Math.sin(angle));
    pose.array[i+2]=dy*Math.sin(angle)+z*Math.cos(angle);
  }
  pose.needsUpdate=true;legs.geometry.computeVertexNormals();
}

const portraitCamera=new T.OrthographicCamera(-1.95,1.95,1.95,-1.95,.1,50);
portraitCamera.position.set(0,1.36,7);
portraitCamera.lookAt(0,1.36,0);
const foot=new T.Vector3(0,0,0).project(camera);
const point=new T.Vector3();
export const droneArt = {
  image:renderer.domElement,
  offsetX:(foot.x+1)/2, offsetY:(1-foot.y)/2,
  pose(body,aim,stride,blend){
    hips.rotation.y=Math.PI/2-body+torso.userData.aimOffset;
    torso.rotation.y=Math.PI/2-aim+torso.userData.aimOffset;
    phase=stride;walkBlend=blend;animateLegs();
    renderer.render(scene,camera);
  },
  portrait(){
    hips.rotation.y=torso.rotation.y=torso.userData.aimOffset;
    torso.rotation.x=.07;
    phase=walkBlend=0;animateLegs();
    renderer.render(scene,portraitCamera);
    torso.rotation.x=0;
  },
  muzzle(aim){
    torso.rotation.y=Math.PI/2-aim+torso.userData.aimOffset;
    muzzle.getWorldPosition(point).project(camera);
    return {x:(point.x+1)/2-this.offsetX,y:(1-point.y)/2-this.offsetY};
  }
};
