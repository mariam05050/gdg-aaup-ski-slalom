import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GAME } from './config.js';
import { finishDistance } from './mechanics.js';
import { createSnowEffects } from './snowEffects.js';
import { contactShadows } from './contactShadows.js';

// Bake each toy from colored primitives into one reusable, flat-lit mesh.
function sculpture(build) {
  const parts = [];
  function part(shape, color, x,y,z, w,h,d, rx=0,ry=0,rz=0) {
    const g = shape.index ? shape.toNonIndexed() : shape;
    if (g !== shape) shape.dispose();
    g.deleteAttribute('uv');
    g.scale(w,h,d).rotateX(rx).rotateY(ry).rotateZ(rz).translate(x,y,z);
    g.computeVertexNormals();
    const c = new T.Color(color), colors = [];
    for (let i=0; i<g.attributes.position.count; i++) colors.push(c.r,c.g,c.b);
    g.setAttribute('color', new T.Float32BufferAttribute(colors,3));
    parts.push(g);
  }
  build({
    box: (...args) => part(new T.BoxGeometry(), ...args),
    cone: (...args) => part(new T.ConeGeometry(.5,1,7), ...args),
    tube: (...args) => part(new T.CylinderGeometry(.5,.5,1,9), ...args),
    gem: (...args) => part(new T.IcosahedronGeometry(.5,0), ...args),
  });
  const merged = mergeGeometries(parts);
  parts.forEach(g => g.dispose());
  return merged;
}

const unit = .04;
export function createSlope(host) {
  const renderer = new T.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  renderer.setClearColor(0,0);
  const canvas = renderer.domElement;
  canvas.setAttribute('role','img');
  canvas.setAttribute('aria-label','Three-dimensional downhill ski course');
  host.append(canvas);
  const scene = new T.Scene();
  scene.fog = new T.FogExp2(0xd9edf7,.012);
  scene.add(new T.HemisphereLight(0xe1f4ff,0x9bbce4,1.36));
  const sun = new T.DirectionalLight(0xfff3db,1.65);
  sun.position.set(-25,40,14);
  scene.add(sun);
  const course = new T.Group();
  course.rotation.x = -.085;
  scene.add(course);
  const camera = new T.PerspectiveCamera(53,1,.15,260);
  const lookTarget=new T.Vector3();
  course.add(camera);
  const material = new T.MeshLambertMaterial({vertexColors:true});
  const models = new Map();
  function model(key, build) {
    if (!models.has(key)) models.set(key,sculpture(build));
    const mesh = new T.Mesh(models.get(key),material);
    course.add(mesh);
    return mesh;
  }
  const pine = ({tube,cone}) => {
    tube('#854e33',0,.6,0,.43,1.2,.43);
    cone('#126448',0,1.9,0,2.35,2.8,2.35);
    cone('#28965f',0,3,0,1.9,2.7,1.9);
    cone('#e6faff',0,3.94,0,.7,.98,.7);
  };
  const skier = model('skier',({box,gem,tube})=>{
    for (const s of [-1,1]) {
      box('#134e91',s*.4,.12,.13,.34,.14,3.15);
      box('#00c3ca',s*.4,.205,.94,.3,.04,1.33);
      box('#ffc326',s*.4,.26,-1.47,.32,.14,.48,.38);
      box('#1769c4',s*.36,.38,.08,.4,.42,.65);
      box('#233c55',s*.32,.79,0,.39,.62,.42);
      box('#d54539',s*.69,1.38,-.06,.33,.74,.37,-.45,0,s*.25);
      tube('#294360',s*.88,.8,.14,.075,1.65,.075,.42);
    }
    box('#f05241',0,1.4,0,1.14,.94,.63);
    box('#ffbe23',0,1.86,0,1.04,.19,.7);
    gem('#ffbb18',0,2.28,0,1.37,1.29,1.3);
    box('#1a4363',0,2.25,0,1.16,.16,.96);
    box('#226ac4',0,1.47,.34,.62,.59,.22);
    box('#ffdc52',0,1.5,.465,.49,.105,.035);
    box('#ff7f32',0,2.8,0,.18,.065,.35);
    box('#6cd9ec',0,2.25,-.48,.94,.21,.14);
    box('#ffbc26',-.39,1.71,.38,.23,.6,.1,-.26,0,-.24);
  });
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const effects = createSnowEffects(course);
  let wasAirborne = false, settledAt = -Infinity;
  const shadows=contactShadows(course);
  const snow = model('trail',({box})=>{
    box('#e7f5fa',0,-.23,0,180,.4,280);
    box('#f8fbff',0,-.056,0,29,.12,280);
    for (const s of [-1,1]) box('#bcdfed',s*14.6,.005,0,.25,.025,280);
  });
  const scenery = Array.from({length:24},(_,i)=>{
    const peak = i%4===0;
    const mesh = peak ? model('peak',({cone})=>{
      cone('#6793b3',0,8,0,33,24,29);
      cone('#ffffff',0,16,0,11.2,8.2,10);
    }) : model('pine',pine);
    mesh.position.x = (i%2 ? 1:-1)*(peak ? 48+i%5*4 : 17+i%5*1.6);
    if (peak) mesh.position.x *= (i%8===0 ? -1:1);
    mesh.rotation.y=i*2;
    return mesh;
  });
  const objects = new Map();
  const finishWidth = GAME.courseHalfWidth * unit * 2 + 2;
  const arch = model('finish',({box,gem})=>{
    for (const side of [-1,1]) {
      const x=side*finishWidth/2;
      box('#1a5895',x,2.7,0,.52,5.4,.65);
      for(let i=0;i<4;i++) box(i%2?'#ffbd18':'#e83d37',x,1+i,0,.59,.56,.72);
      gem('#ffce2c',x,5.7,0,1.2,1.45,1.2);
    }
    box('#195798',0,5.1,0,finishWidth,1.55,.38);
    for(let i=0;i<32;i++){
      const x=(i+.5)*finishWidth/32-finishWidth/2;
      for(let j=0;j<2;j++) {
        const color=(i+j)%2?'#143d61':'#fffbee';
        box(color,x,.026,-.32+j*.64,finishWidth/32,.04,.64);
        box(color,x,4.59+j*.27,.21,finishWidth/32,.27,.06);
      }
    }
  });
  arch.position.z=-finishDistance*unit;
  const sign=document.createElement('canvas');
  sign.width=512; sign.height=128;
  const ink=sign.getContext('2d');
  ink.fillStyle='#154f88'; ink.fillRect(0,0,512,128);
  ink.font='900 92px system-ui'; ink.textAlign='center'; ink.textBaseline='middle';
  ink.fillStyle='#fff9da'; ink.fillText('FINISH',256,63);
  const lettering=new T.CanvasTexture(sign);
  lettering.colorSpace=T.SRGBColorSpace;
  const plaque=new T.Mesh(new T.PlaneGeometry(6.4,1.6),new T.MeshBasicMaterial({map:lettering}));
  plaque.position.set(0,5.3,.27); arch.add(plaque);
  function obstacle(e) {
    if(e.type==='tree') return model('pine',pine);
    if(e.type==='ice') return model('ice',({box})=>{
      box('#5bc5f1',0,.035,-e.length*unit/2,e.width*unit,.06,e.length*unit);
      for(const s of [-1,0,1]) box('#c6f4ff',s*1.9,.072,-4,.13,.02,3,0,-.5);
    });
    if(e.type==='log') return model('log',({tube})=>{
      tube('#995833',0,.46,0,.94,e.width*unit,.94,0,0,Math.PI/2);
    });
    if(e.type==='ramp') return model('ramp',({box})=>{
      box('#ffb719',0,.25,.74,e.width*unit,.5,2.3,.31);
      box('#304b70',0,.6,.64,e.width*unit*.65,.08,.22,.31);
    });
    return model(`gate-${e.color}`,({box,tube})=>{
      const color=e.color==='blue'?'#1967d2':'#e03529';
      for(const s of [-1,1]){
        const x=s*e.width*unit/2;
        tube(color,x,1.65,0,.16,3.3,.16);
        tube('#ffffff',x,1.05,0,.17,.5,.17);
        box(color,x-s*.55,2.86,0,1.1,.75,.08);
      }
      box('#a4cfdc',0,.02,0,e.width*unit,.04,.17);
    });
  }
  const resize = new ResizeObserver(size);
  let frozen = false;
  function size() {
    renderer.setSize(host.clientWidth,host.clientHeight,false);
    camera.aspect=host.clientWidth/Math.max(1,host.clientHeight);
    // Preserve a useful horizontal view down the course in portrait.
    camera.fov=T.MathUtils.radToDeg(2*Math.atan(Math.tan(T.MathUtils.degToRad(53)/2)*Math.max(1,1/camera.aspect)));
    camera.updateProjectionMatrix();
    lastDraw=-Infinity;
    // Resizing clears the drawing buffer. Repaint immediately, even if the
    // next throttled animation frame hasn't run yet (rotation / toolbar resize).
    renderer.render(scene,camera);
  }
  let lastDraw=-Infinity;
  size(); resize.observe(host);
  return {
    draw(round,direction,now) {
      // Physics runs every frame; the low-poly scene needs at most 30 fps.
      frozen = round.phase === 'finished';
      if(!frozen && now-lastDraw<32) return;
      const dt=Math.min((now-lastDraw)/1000,.1);
      lastDraw=now;
      const z=-round.distance*unit, x=round.x*unit;
      arch.visible=finishDistance-round.distance < GAME.finishApproachDistance;
      snow.position.z=z-85;
      shadows.reset();
      if(arch.visible) for(const side of [-1,1]) shadows.place(side*finishWidth/2+.65,arch.position.z-.35,4.4,1.4,.4);
      scenery.forEach((mesh,i)=>{
        const at=i*9+Math.floor((round.distance*unit-i*9+193)/216)*216;
        mesh.position.z=-at;
        if(i%4!==0) shadows.place(mesh.position.x+.6,-at-.3,3.6,2.3,.4);
      });
      for(const [entity,mesh] of objects) if(!round.entities.includes(entity)){
        if(mesh.material!==material) mesh.material.dispose();
        course.remove(mesh); objects.delete(entity);
      }
      for(const entity of round.entities) {
        if(entity.at>finishDistance) continue;
        let mesh = objects.get(entity);
        if (!mesh) {
          mesh=obstacle(entity);
          mesh.position.set(entity.x*unit,0,-entity.at*unit);
          mesh.material=material.clone();
          mesh.material.transparent=true;
          objects.set(entity,mesh);
        }
        if (mesh.material!==material) {
          // Complete the reveal over three seconds before contact at top speed.
          const t=1-T.MathUtils.smoothstep(entity.at-round.distance,GAME.viewDistance-155,GAME.viewDistance);
          mesh.material.opacity=t;
          mesh.position.y=reduced.matches ? 0 : -(1-t)*(entity.type==='ice' ? .025 : .26);
          if(t===1){ mesh.material.dispose(); mesh.material=material; }
        }
        const s=mesh.material.opacity, px=mesh.position.x,pz=mesh.position.z;
        if(entity.type==='tree') shadows.place(px+.65,pz-.36,3.7*s,2.3*s,.4);
        if(entity.type==='ramp' || entity.type==='log') shadows.place(px+.22,pz+.1,entity.width*unit*1.15*s,(entity.type==='log'?1.8:3.8)*s);
        if(entity.type==='gate') for(const side of [-1,1]) shadows.place(px+side*entity.width*unit/2+.52,pz-.22,2.6*s,.85*s,.4);
      }
      const lift=round.airborneMs ? 3*Math.sin(Math.PI*round.airborneMs/round.airborneTotalMs) : 0;
      const landed=wasAirborne && !round.airborneMs;
      if (landed) settledAt=round.activeMs;
      wasAirborne=round.airborneMs>0;
      const ramp=round.entities.find(e=>e.type==='ramp' && !e.used && e.at>=round.distance &&
        e.at-round.distance<48 && Math.abs(round.x-e.x)<e.width/2);
      const crouch=ramp ? 1-(ramp.at-round.distance)/48 : 0;
      const settle=Math.max(0,1-(round.activeMs-settledAt)/260);
      skier.scale.y=T.MathUtils.damp(skier.scale.y,1-.17*crouch-.19*settle,18,dt);
      skier.rotation.x=.08*crouch-.055*lift;
      skier.position.set(x,lift,z);
      if(arch.visible) host.dataset.finishAhead=((skier.position.z-arch.position.z)/unit).toFixed(2);
      effects.draw(x,z,round,direction,landed,reduced.matches);
      shadows.place(x+.26+lift*.26,z-.16,2.6-lift*.2,3.5-lift*.15);
      shadows.flush();
      skier.rotation.z=T.MathUtils.damp(skier.rotation.z,round.phase==='playing' ? -direction*.23:0,7,dt);
      const narrow=Math.max(0,1-camera.aspect);
      camera.position.set(T.MathUtils.damp(camera.position.x,x*(.78+.22*narrow),5,dt),5.6+2*narrow,z+10.2+4*narrow);
      // Camera is a child of the pitched course; use a world-space target.
      camera.lookAt(course.localToWorld(lookTarget.set(camera.position.x*.85,1.1,z-13)));
      renderer.render(scene,camera);
      host.dataset.cameraZ=camera.position.z.toFixed(2);
      host.dataset.cameraX=camera.position.x.toFixed(2);
    },
    dispose() {
      resize.disconnect();
      lettering.dispose(); plaque.geometry.dispose(); plaque.material.dispose();
      effects.dispose();
      shadows.dispose();
      for(const mesh of objects.values()) if(mesh.material!==material) mesh.material.dispose();
      models.forEach(g=>g.dispose()); material.dispose();
      renderer.dispose(); renderer.forceContextLoss(); canvas.remove();
    },
  };
}
