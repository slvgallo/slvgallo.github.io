// Reduce input vertices only for the moving preview. The settled projection
// and its hit testing still use the original geographic geometry.
function simplifyProjectionPreview(data){
  // Reversing a spherical ring fills the rest of the globe, including the sea.
  const coversGlobe=ring=>d3.geoArea({type:'Polygon',coordinates:[ring]})>2*Math.PI;
  const simplifyRing=ring=>{
    const points=[ring[0]];
    let previous=ring[0];
    for (const point of ring.slice(1,-1)){
      const longitude=Math.abs(point[0]-previous[0]);
      const dx=Math.min(longitude,360-longitude)*Math.cos(point[1]*Math.PI/180);
      const dy=point[1]-previous[1];
      if (dx*dx+dy*dy<0.65*0.65) continue;
      points.push(point);
      previous=point;
    }
    if (points.length<3) return ring;
    points.push(points[0]);
    return coversGlobe(points)===coversGlobe(ring) ? points : ring;
  };
  return {
    type:'FeatureCollection',
    features:data.features.map(feature=>{
      const {type,coordinates}=feature.geometry;
      const rings=polygon=>polygon.map(simplifyRing);
      return {...feature,geometry:{
        type,coordinates:type==='MultiPolygon' ? coordinates.map(rings) : rings(coordinates)
      }};
    })
  };
}

// Transform the last rendered SVG during a pinch. Rebuild its viewBox and
// detail layers on release, or earlier if panning would expose missing tiles.
function createPinchPreview(){
  let base, frame=0;
  function reset(){
    cancelAnimationFrame(frame);
    frame=0;
    base=null;
    mapOverlay.style.transform='';
    mapOverlay.style.willChange='';
  }
  function paint(){
    frame=0;
    if (!toggleInfinite.checked) wrapView();
    const ratio=view.scale/base.scale;
    const x=view.x-base.x*ratio;
    const y=view.y-base.y*ratio;
    if (toggleInfinite.checked){
      const tile=cvWrap.offsetWidth*view.scale;
      const {minX,maxX,minY,maxY}=base.range;
      if (view.x+(minX-.5)*tile > -stage.clientWidth/2 ||
          view.x+(maxX+.5)*tile < stage.clientWidth/2 ||
          view.y+(minY-.5)*tile > -stage.clientHeight/2 ||
          view.y+(maxY+.5)*tile < stage.clientHeight/2){
        applyView();
        return;
      }
    }
    mapOverlay.style.transform=`translate3d(${x}px,${y}px,0) scale(${ratio})`;
  }
  function schedule(){
    if (!base){
      base={...view,range:visibleTileRange()};
      mapOverlay.style.willChange='transform';
    }
    if (!frame) frame=requestAnimationFrame(paint);
  }
  return {schedule,reset};
}
