import * as T from 'three';

// Fixed pools, sampled in course coordinates and aged only by active play.
export function createSnowEffects(course) {
  const marks = Array.from({length:24},()=>({at:-Infinity})), flakes = [];
  // One dynamic strip batch instead of one transparent draw per ski mark.
  const trackGeometry = new T.BufferGeometry();
  const positions=new T.Float32BufferAttribute(new Float32Array(24*4*3),3);
  const colors=new T.Float32BufferAttribute(new Float32Array(24*4*4).fill(1),4);
  for(const attr of [positions,colors]) attr.setUsage(T.DynamicDrawUsage);
  trackGeometry.setAttribute('position',positions); trackGeometry.setAttribute('color',colors);
  trackGeometry.setIndex(marks.flatMap((_,i)=>[0,1,2,2,1,3].map(j=>i*4+j)));
  trackGeometry.setDrawRange(0,0);
  const tracks=new T.Mesh(trackGeometry,new T.MeshBasicMaterial({color:0x80b1ca,vertexColors:true,
    transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true}));
  tracks.frustumCulled=false; course.add(tracks);
  const puffGeometry = new T.IcosahedronGeometry(.14,0);
  function pool(list,n,geometry,color) {
    for(let i=0;i<n;i++){
      const mesh=new T.Mesh(geometry,new T.MeshBasicMaterial({color,transparent:true,depthWrite:false}));
      mesh.visible=false;
      course.add(mesh);
      list.push(mesh);
    }
  }
  pool(flakes,10,puffGeometry,0xffffff);
  let last=null, mark=0, flake=0, sprayAt=-Infinity;
  return {
    draw(x,z,round,direction,landed,reduced) {
      if(round.phase!=='playing') return;
      const now=round.activeMs;
      if(round.airborneMs) last=null;
      else if(!last || last.z-z>=.38){
        if(last){
          const dx=x-last.x,dz=z-last.z;
          for(const side of [-1,1]){
            const m=marks[mark++%marks.length];
            const len=Math.hypot(dx,dz),nx=dz/len*.055,nz=-dx/len*.055;
            // Same .04 overlap as the original planes: no hairline gaps in a turn.
            const ex=dx/len*.02, ez=dz/len*.02;
            Object.assign(m,{at:now,x:x+side*.4+ex,z:z+.8+ez,dx:dx+2*ex,dz:dz+2*ez,nx,nz});
          }
        }
        last={x,z};
      }
      if(!reduced && !round.airborneMs && (landed || (Math.abs(direction)>.72 && now-sprayAt>180))){
        sprayAt=now;
        for(let i=0;i<(landed?6:3);i++){
          const m=flakes[flake++%flakes.length];
          Object.assign(m.userData,{at:now,x,z,spread:(landed ? (i%2?1:-1) : -Math.sign(direction))*(.4+i*.16)});
        }
      }
      let i=0;
      for(const m of marks){
        const t=(now-m.at)/650;
        if(t>=1) continue;
        for(let corner=0;corner<4;corner++){
          const s=(corner&1)?1:-1,end=corner>>1;
          positions.setXYZ(i,m.x-m.dx*end+s*m.nx,.045,m.z-m.dz*end+s*m.nz);
          colors.setW(i++,.44*(1-t));
        }
      }
      trackGeometry.setDrawRange(0,i/4*6);
      positions.needsUpdate=colors.needsUpdate=true;
      for(const m of flakes){
        const {at,x:px,z:pz,spread}=m.userData,t=(now-at)/400;
        if((m.visible=!reduced && t>=0 && t<1)){
          m.position.set(px+spread*(.5+t),.17+.46*Math.sin(Math.PI*t),pz+.8+t*.8);
          m.scale.setScalar(.8+t); m.material.opacity=.82*(1-t);
        }
      }
    },
    dispose(){ for(const m of flakes) m.material.dispose(); tracks.material.dispose(); trackGeometry.dispose(); puffGeometry.dispose(); },
  };
}
