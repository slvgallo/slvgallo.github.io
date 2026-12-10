import { rt60Amplitude } from './acoustics.mjs';
import { recentEvents, envelope, DIVISIONS } from './core.mjs';
import { vertices, traceTimes, ringColor, geometryColor, beatsToSeconds, CAMERA_DEFAULTS } from './views.mjs';
const TAU = Math.PI * 2;
const rgb = hex => [1,3,5].map(n => parseInt(hex.slice(n,n+2),16));
function geometryPath(ctx, points, mode, range) {
  if (!points.length) return;
  ctx.beginPath(); ctx.moveTo(points[0].x,points[0].y);
  if (mode === 'network') {
    for (let i=0;i<points.length;i++) for (let j=i+1;j<Math.min(points.length,i+range+1);j++) { ctx.moveTo(points[i].x,points[i].y); ctx.lineTo(points[j].x,points[j].y); }
  } else if (mode === 'curve') {
    for (let i=0;i<points.length-1;i++) {
      const a = points[Math.max(0,i-1)], b = points[i], c = points[i+1], d = points[Math.min(points.length-1,i+2)];
      ctx.bezierCurveTo(b.x+(c.x-a.x)/6,b.y+(c.y-a.y)/6,c.x-(d.x-b.x)/6,c.y-(d.y-b.y)/6,c.x,c.y);
    }
  } else {
    for (const p of points.slice(1)) ctx.lineTo(p.x,p.y);
    if (mode === 'polygon') ctx.closePath();
  }
  ctx.stroke();
}
export class Renderer {
  constructor(canvas) { this.canvas = canvas; this.ctx = canvas.getContext('2d'); this.width = 0; this.height = 0; this.dpr = 0; }
  resize() {
    const width = this.canvas.clientWidth, height = this.canvas.clientHeight, dpr = Math.min(2,window.devicePixelRatio || 1);
    if (width === this.width && height === this.height && dpr === this.dpr) return;
    this.width=width;this.height=height;this.dpr=dpr;
    this.canvas.width = Math.round(width*dpr);this.canvas.height = Math.round(height*dpr);
  }
  draw(seconds, v, rings, sound, immersive, camera=CAMERA_DEFAULTS) {
    this.resize();
    const ctx=this.ctx, w=this.width, h=this.height;
    ctx.setTransform(this.dpr,0,0,this.dpr,0,0); ctx.clearRect(0,0,w,h);
    if (v.background) {ctx.globalAlpha=v.backgroundOpacity;ctx.fillStyle=v.backgroundColor;ctx.fillRect(0,0,w,h);ctx.globalAlpha=1;}
    // Reserve the measured UI areas on small screens; full screen gives the work the entire viewport.
    const top = this.insets?.top ?? (immersive ? 80 : (w <= 1100 ? 184 : 88));
    const bottom = immersive ? 28 : (this.insets?.bottom ?? (w <= 760 ? 182 : 140));
    const usable = Math.max(60,h-top-bottom), radius = Math.max(20,Math.min(w-40,usable)*.48);
    const cx=w/2,cy=top+usable/2;
    this.center={x:cx,y:cy};
    ctx.save();ctx.translate(cx+camera.x,cy+camera.y);ctx.scale(camera.zoom,camera.zoom);
    const points=vertices(seconds,v.ringCount,radius,v.radiusMode), visible=rings.slice(0,v.ringCount);
    if(v.orbit) this.orbit(ctx,points,visible,v);
    if(v.beatMarkers) this.beatMarkers(ctx,points,visible,v);
    if(v.hitMarkers) this.hitMarkers(ctx,points,visible,v);
    if(v.trace && seconds>=0) {
      const times=traceTimes(seconds,v.traceLength,v.traceInterval);
      ctx.strokeStyle=geometryColor(v);ctx.lineWidth=v.lineWidth;
      for(const t of times) {
        const age=(seconds-t)/beatsToSeconds(v.traceLength);
        ctx.globalAlpha=v.traceOpacity*(1-age)**v.traceDecay;
        geometryPath(ctx,vertices(t,v.ringCount,radius,v.radiusMode),v.mode,v.networkRange);
      }
      ctx.globalAlpha=1;
    }
    if(v.geometry) {ctx.strokeStyle=geometryColor(v);ctx.lineWidth=v.lineWidth;ctx.globalAlpha=v.geometryOpacity;geometryPath(ctx,points,v.mode,v.networkRange);ctx.globalAlpha=1;}
    if(v.glow || v.radial) this.glow(ctx,points,visible,seconds,v);
    if(v.resonance) this.resonance(ctx,points,visible,seconds,v,sound,radius);
    if(v.points) {
      ctx.globalAlpha=v.pointOpacity;
      points.forEach((p,i)=>{ctx.fillStyle=ringColor(visible[i],v);ctx.beginPath();ctx.arc(p.x,p.y,v.pointSize,0,TAU);ctx.fill();});
    }
    ctx.restore();ctx.globalAlpha=1;
  }
  orbit(ctx,points,rings,v) {
    ctx.lineWidth=v.ringWidth;ctx.globalAlpha=v.ringOpacity;
    points.forEach((p,i)=>{
      ctx.strokeStyle=ringColor(rings[i],v);
      ctx.beginPath();ctx.arc(0,0,p.r,0,TAU);ctx.stroke();
    });ctx.globalAlpha=1;
  }
  beatMarkers(ctx,points,rings,v) {
    ctx.lineWidth=v.ringWidth;ctx.globalAlpha=v.beatOpacity;
    points.forEach((p,i)=>{
      const ring=rings[i];ctx.strokeStyle=ringColor(ring,v);ctx.beginPath();
      for(let j=0;j<ring.beats;j++) {
        const a=j/ring.beats*TAU-Math.PI/2;
        ctx.moveTo((p.r-v.beatSize/2)*Math.cos(a),(p.r-v.beatSize/2)*Math.sin(a));
        ctx.lineTo((p.r+v.beatSize/2)*Math.cos(a),(p.r+v.beatSize/2)*Math.sin(a));
      }
      ctx.stroke();
    });ctx.globalAlpha=1;
  }
  hitMarkers(ctx,points,rings,v) {
    ctx.globalAlpha=v.hitOpacity;
    points.forEach((p,i)=>{
      const ring=rings[i];ctx.fillStyle=ringColor(ring,v);
      for(let j=0;j<ring.hits;j++) {
        const a=j/ring.hits*TAU-Math.PI/2;ctx.beginPath();
        ctx.arc(p.r*Math.cos(a),p.r*Math.sin(a),v.hitSize,0,TAU);ctx.fill();
      }
    });ctx.globalAlpha=1;
  }
  glow(ctx,points,rings,seconds,v) {
    rings.forEach((ring,i)=>{
      const glowDecay=beatsToSeconds(v.glowDecay),radialDecay=beatsToSeconds(v.radialDecay);
      const p=points[i],events=recentEvents(ring,seconds,Math.max(glowDecay*2,radialDecay*2));
      let glow=0;
      ctx.strokeStyle=ringColor(ring,v);
      for(const e of events) {
        const strength=ring.level*(e.accent?1:.78);
        glow+=envelope(e.age,glowDecay)*strength;
        const alpha=envelope(e.age,radialDecay)*v.radialOpacity*strength;
        if(v.radial && alpha>.001) {
          const a=e.k%ring.hits/ring.hits*TAU-Math.PI/2,x=p.r*Math.cos(a),y=p.r*Math.sin(a);
          ctx.globalAlpha=Math.min(1,alpha);ctx.lineWidth=v.radialWidth;ctx.beginPath();ctx.moveTo(x,y);
          if(v.radialShape==='curve') ctx.quadraticCurveTo(-y*.15,x*.15,0,0);else ctx.lineTo(0,0);
          ctx.stroke();
        }
      }
      if(v.glow && glow>.001) {
        ctx.globalAlpha=Math.min(.85,glow*v.glowIntensity);ctx.lineWidth=1;
        ctx.shadowColor=ringColor(ring,v);ctx.shadowBlur=5*v.glowIntensity;
        ctx.beginPath();ctx.arc(0,0,p.r,0,TAU);ctx.stroke();ctx.shadowBlur=0;
      }
    });ctx.globalAlpha=1;
  }
  resonance(ctx,points,rings,seconds,v,sound,radius) {
    let total=0,mix=[0,0,0];const layers=[];
    const c=sound.composition;
    const echoTime=c?beatsToSeconds(c.delayBeats):.5*DIVISIONS[sound.division];
    const decay=beatsToSeconds(v.resonanceDecay);

    rings.forEach((ring,i)=>{
      let weight=0;
      const rt60=c?.acoustic==='periodic'?beatsToSeconds(c.periodicFactor*ring.beats):c?.acoustic==='common'?beatsToSeconds(c.rt60):0;
      const horizon=decay*2+Math.max(rt60, c?0:2.4)+(sound.delay?echoTime*5:0);
      for(const e of recentEvents(ring,seconds,horizon)) {
        let energy=envelope(e.age,decay)+sound.reverb*.72*envelope(e.age,decay+1.9*sound.reverb);
        if(c){
          const attack=beatsToSeconds(c.attack),duration=beatsToSeconds(c.decay);
          const direct=e.age<attack?e.age/attack:e.age>=attack+duration?0:
            c.curve==='linear'?1-(e.age-attack)/duration:rt60Amplitude(e.age-attack,duration);
          energy=direct+envelope(e.age,decay)*.35;
          if(rt60 && e.age<rt60)energy+=c.wet*(1-Math.exp(-e.age/.018))*rt60Amplitude(e.age,rt60);
        }
        for(let echo=1;echo<=5 && sound.delay*sound.feedback**(echo-1)>=.025;echo++) energy+=sound.delay*sound.feedback**(echo-1)*envelope(e.age-echoTime*echo,decay);
        weight+=energy*ring.level*(e.accent?1:.78);
      }
      const color=rgb(ringColor(ring,v));total+=weight;mix=mix.map((x,c)=>x+color[c]*weight);
      layers.push({weight,color,index:i});
    });
    if(total<.00001) return;
    // Analytic smooth envelopes, not frame-to-frame easing: reloads reproduce the same bloom.
    const centroid=points.reduce((c,p)=>({x:c.x+p.x/points.length,y:c.y+p.y/points.length}),{x:0,y:0});
    const shift={x:centroid.x*v.geometryInfluence*.35,y:centroid.y*v.geometryInfluence*.35};
    const r=radius*.24*v.resonanceRadius*(.65+.5*(1-Math.exp(-total/4)));
    const drawBloom=(color,alpha,x,y,size)=>{
      const g=ctx.createRadialGradient(x,y,0,x,y,Math.max(1,size));
      const c=color.map(Math.round).join(',');
      g.addColorStop(0,`rgba(${c},${alpha})`);
      g.addColorStop(.15+(1-v.resonanceBlur)*.3,`rgba(${c},${alpha*.65})`);
      g.addColorStop(.72,`rgba(${c},${alpha*.12})`);g.addColorStop(1,`rgba(${c},0)`);
      ctx.fillStyle=g;ctx.beginPath();ctx.arc(x,y,Math.max(1,size),0,TAU);ctx.fill();
    };
    const intensity=Math.min(.8,(1-Math.exp(-total/3))*v.resonanceIntensity);
    if(v.colorMixing) drawBloom(mix.map(x=>x/total),intensity,shift.x,shift.y,r*1.5);
    else for(const layer of layers) if(layer.weight>.001) {
      const p=points[layer.index];drawBloom(layer.color,Math.min(.6,layer.weight/Math.max(1,total)*v.resonanceIntensity),shift.x+p.x*.035,shift.y+p.y*.035,r*(.8+.4*layer.index/29));
    }
  }
}
