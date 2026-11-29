import * as T from 'three';

// Fixed pools, sampled in course coordinates and aged only by active play.
export function createSnowEffects(course) {
  const marks = [], flakes = [];
  const trackGeometry = new T.PlaneGeometry(.11,1);
  trackGeometry.rotateX(-Math.PI/2);
  const puffGeometry = new T.IcosahedronGeometry(.14,0);
  function pool(list,n,geometry,color) {
    for(let i=0;i<n;i++){
      const mesh=new T.Mesh(geometry,new T.MeshBasicMaterial({color,transparent:true,depthWrite:false}));
      mesh.visible=false;
      course.add(mesh);
      list.push(mesh);
    }
  }
  pool(marks,24,trackGeometry,0x80b1ca);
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
            m.position.set((x+last.x)/2+side*.4,.045,(z+last.z)/2+.8);
            m.rotation.y=Math.atan2(dx,dz);
            m.scale.z=Math.hypot(dx,dz)+.04;
            m.userData.at=now;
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
      for(const m of marks){
        const t=(now-m.userData.at)/650;
        if((m.visible=t>=0 && t<1)) m.material.opacity=.44*(1-t);
      }
      for(const m of flakes){
        const {at,x:px,z:pz,spread}=m.userData,t=(now-at)/400;
        if((m.visible=!reduced && t>=0 && t<1)){
          m.position.set(px+spread*(.5+t),.17+.46*Math.sin(Math.PI*t),pz+.8+t*.8);
          m.scale.setScalar(.8+t); m.material.opacity=.82*(1-t);
        }
      }
    },
    dispose(){ for(const m of [...marks,...flakes]) m.material.dispose(); trackGeometry.dispose(); puffGeometry.dispose(); },
  };
}
