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
