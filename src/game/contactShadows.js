import * as T from 'three';

// All footprints share one soft mask and one instanced draw, no shadow-map pass.
export function contactShadows(course) {
  const mask=document.createElement('canvas'); mask.width=mask.height=64;
  const ctx=mask.getContext('2d'), wash=ctx.createRadialGradient(32,32,1,32,32,32);
  wash.addColorStop(0,'rgba(255,255,255,.8)'); wash.addColorStop(.53,'rgba(255,255,255,.54)');
  wash.addColorStop(1,'rgba(255,255,255,0)'); ctx.fillStyle=wash; ctx.fillRect(0,0,64,64);
  const map=new T.CanvasTexture(mask), geometry=new T.PlaneGeometry().rotateX(-Math.PI/2);
  const material=new T.MeshBasicMaterial({map,color:0x5480ac,opacity:.46,transparent:true,depthWrite:false});
  const mesh=new T.InstancedMesh(geometry,material,80), stamp=new T.Object3D();
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage); mesh.frustumCulled=false; mesh.renderOrder=1;
  course.add(mesh);
  return {
    reset(){mesh.count=0;},
    place(x,z,w,d,angle=0){
      if(!w || mesh.count>=mesh.instanceMatrix.count) return;
      stamp.position.set(x,.085,z); stamp.rotation.y=angle; stamp.scale.set(w,1,d);
      stamp.updateMatrix(); mesh.setMatrixAt(mesh.count++,stamp.matrix);
    },
    flush(){mesh.instanceMatrix.needsUpdate=true;},
    dispose(){mesh.dispose(); geometry.dispose(); material.dispose(); map.dispose();}
  };
}
