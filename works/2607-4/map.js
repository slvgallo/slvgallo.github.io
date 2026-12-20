const byId = id => document.getElementById(id);
const stage = byId('stage');
const cvWrap = document.querySelector('.cv-wrap');
const mapOverlay = byId('mapOverlay');
// Keep vector geometry outside the CSS-transformed raster wrapper. Zoom and
// pan are applied through viewBox so the browser re-renders SVG at full detail.
stage.appendChild(mapOverlay);
// SVG paints later siblings on top. Move country names behind no other label
// layer so they remain readable when city names appear at higher zoom levels.
const countryLabelLayer = byId('overlayCountryLabels');
mapOverlay.appendChild(countryLabelLayer);
const mapDefs = mapOverlay.querySelector('defs');
const overlayTiles = byId('overlayTiles');
const countryAreaLayers = [...document.querySelectorAll('.country-area-layer')];
// The compact page keeps its original detail levels and fixed map bounds.
const compact = stage.dataset.mode === 'compact';
const useMobile110m = !compact && window.matchMedia('(pointer: coarse)').matches
  && Math.min(window.screen.width,window.screen.height)<=767;
const baseDetailKey = useMobile110m ? '110m' : '50m';
const lowDetailLayerId = useMobile110m
  ? 'countryAreas110m'
  : 'countryAreas50m';
const lowDetailAssetUrl = new URL(
  useMobile110m
    ? 'assets/country-areas-110m.svg'
    : 'assets/country-areas-50m.svg',
  document.baseURI
).href;
const highDetailAssetUrl = new URL(
  'assets/country-areas-10m.js',
  document.baseURI
).href;
const rotatedHighDetailAssetUrl = new URL(
  'assets/countries-10m.json',
  document.baseURI
).href;
let lowDetailLoadPromise = null;
let lowDetailLoadFailed = false;
let highDetailLoadPromise = null;
let highDetailLoadFailed = false;
let rotatedHighDetailLoadPromise = null;
let rotatedHighDetailLoadFailed = false;
let rotatedHighDetailData = null;
const cityLabelLayer = byId('overlayCityLabels');
function createMirroredLabelLayer(source,id){
  const layer=source.cloneNode(true);
  layer.id=id;
  layer.setAttribute('aria-hidden','true');
  return layer;
}
const mirroredCountryLabelLayer = createMirroredLabelLayer(
  countryLabelLayer,
  'overlayCountryLabelsMirrored'
);
const mirroredCityLabelLayer = createMirroredLabelLayer(
  cityLabelLayer,
  'overlayCityLabelsMirrored'
);
const rotatedCountryData = useMobile110m
  ? topologyFeatureCollection(
      JSON.parse(byId('ne110RotatedData').textContent),
      'countries'
    )
  : countries50m;
const antarcticaFeature = rotatedCountryData.features.find(
  feature => feature.properties.code==='ATA'
);
const rotatedNonAntarcticaData = {
  type:'FeatureCollection',
  features:rotatedCountryData.features.filter(feature=>feature!==antarcticaFeature)
};
const touchPreview = matchMedia('(hover: none) and (pointer: coarse)');
let rotatedPreviewData;

const antarcticaPolygons = antarcticaFeature.geometry.type==='Polygon'
  ? [antarcticaFeature.geometry.coordinates]
  : antarcticaFeature.geometry.coordinates;
let antarcticaMainIndex = 0;
for (let i=1;i<antarcticaPolygons.length;i++){
  if (antarcticaPolygons[i][0].length>antarcticaPolygons[antarcticaMainIndex][0].length){
    antarcticaMainIndex=i;
  }
}
const antarcticaMainCoast = antarcticaPolygons[antarcticaMainIndex][0];
// The prepared Natural Earth geometry closes Antarctica with a synthetic arc
// at latitude -89.9989° and meridian segments on ±180°. Keep that closure for
// the spherical fill, but split it completely out of the stroked coastline.
function splitAntarcticaCoastline(ring){
  const polarIndices=[];
  ring.forEach((coordinate,index)=>{
    if (coordinate[1]<=-89.99) polarIndices.push(index);
  });
  if (!polarIndices.length) return [ring];
  let start=polarIndices[0];
  let end=polarIndices.at(-1);
  const onDateline=coordinate=>
    Math.abs(Math.abs(coordinate[0])-180)<1e-6;
  while (start>0 && onDateline(ring[start-1])) start--;
  while (end<ring.length-1 && onDateline(ring[end+1])) end++;
  return [ring.slice(0,start),ring.slice(end+1)]
    .filter(line=>line.length>1);
}
const antarcticaCoastlineLines = antarcticaPolygons
  .flatMap(polygon=>polygon)
  .flatMap(splitAntarcticaCoastline);
const rotatedAntarcticaIslandData = {
  type:'Feature',
  properties:antarcticaFeature.properties,
  geometry:{
    type:'MultiPolygon',
    coordinates:antarcticaPolygons.filter((_,index)=>index!==antarcticaMainIndex)
  }
};
const svgNS = 'http://www.w3.org/2000/svg';
function createSvgElement(tagName,attributes={}){
  const element=document.createElementNS(svgNS,tagName);
  for (const [name,value] of Object.entries(attributes)){
    element.setAttribute(name,value);
  }
  return element;
}
const tileContentClip = createSvgElement('clipPath',{
  id:'tileContentClip',
  clipPathUnits:'userSpaceOnUse'
});
const tileContentClipRect = createSvgElement('rect');
function setTileContentClipInset(inset=.75){
  const value=Math.max(.001,inset);
  const size=900-value*2;
  tileContentClipRect.setAttribute('x',value.toFixed(4));
  tileContentClipRect.setAttribute('y',value.toFixed(4));
  tileContentClipRect.setAttribute('width',size.toFixed(4));
  tileContentClipRect.setAttribute('height',size.toFixed(4));
}
setTileContentClipInset();
tileContentClip.appendChild(tileContentClipRect);
mapDefs.appendChild(tileContentClip);
document.querySelector('#canonicalGuides path').setAttribute(
  'd',
  'M450,0L900,450L450,900L0,450Z M450,450L450,900'
);
const rotatedVectorLayer = createSvgElement('g',{
  class:'rotated-vector-layer',
  'aria-hidden':'true'
});
const rotatedDefs = createSvgElement('defs');
const rotatedCountryMaster = createSvgElement('g',{
  id:'rotatedCountryMaster'
});
const rotatedMaster = createSvgElement('g',{
  id:'rotatedVectorMaster'
});
const rotatedAntarcticaFillPath = createSvgElement('path',{
  class:'rotated-country rotated-antarctica-fill'
});
rotatedAntarcticaFillPath.dataset.code = antarcticaFeature.properties.code;
rotatedAntarcticaFillPath.dataset.country = antarcticaFeature.properties.name;
rotatedAntarcticaFillPath.setAttribute('aria-label',antarcticaFeature.properties.name);
const rotatedCountryPreviewPath = createSvgElement('path',{
  class:'rotated-country-preview'
});
const rotatedCountriesGroup = createSvgElement('g',{
  class:'rotated-countries-detail'
});
const rotatedHighDetailCountriesGroup = createSvgElement('g',{
  class:'rotated-countries-detail'
});
rotatedHighDetailCountriesGroup.style.display='none';
const rotatedCountryPreviewBorderPath = createSvgElement('path',{
  class:'rotated-country-preview-border'
});
const rotatedCountryBordersGroup = createSvgElement('g',{
  class:'rotated-country-borders'
});
const rotatedHighDetailCountryBordersGroup = createSvgElement('g',{
  class:'rotated-country-borders'
});
rotatedHighDetailCountryBordersGroup.style.display='none';
const rotatedAntarcticaBorderPath = createSvgElement('path',{
  id:'rotatedAntarcticaBorderSource',
  class:'rotated-antarctica-border'
});
const rotatedGridPath = createSvgElement('path',{
  class:'rotated-grid',
  'clip-path':'url(#tileContentClip)'
});
const rotatedGuidePath = createSvgElement('path',{
  id:'rotatedGuideSource',
  class:'rotated-guide'
});
const rotatedTissotPath = createSvgElement('path',{
  class:'tissot-indicatrices'
});
rotatedTissotPath.style.display='none';
const rotatedPoleMarkers = createPoleMarkerLayer(['N','S']);
rotatedPoleMarkers.style.display='none';
const rotatedTileUses = createSvgElement('g');
rotatedVectorLayer.append(rotatedDefs,rotatedTileUses);
rotatedDefs.append(rotatedCountryMaster,rotatedMaster);
rotatedCountryMaster.append(
  rotatedAntarcticaFillPath,
  rotatedCountryPreviewPath,
  rotatedCountriesGroup,
  rotatedHighDetailCountriesGroup,
  rotatedCountryPreviewBorderPath,
  rotatedCountryBordersGroup,
  rotatedHighDetailCountryBordersGroup
);
rotatedMaster.append(
  rotatedAntarcticaBorderPath,
  rotatedGridPath,
  rotatedGuidePath,
  rotatedTissotPath,
  rotatedPoleMarkers
);
mapOverlay.insertBefore(rotatedVectorLayer,overlayTiles);

const rotatedCountryPaths = rotatedNonAntarcticaData.features.map(feature=>{
  const path = createSvgElement('path',{class:'rotated-country'});
  path.dataset.code = feature.properties.code;
  path.dataset.country = feature.properties.name;
  path.setAttribute('aria-label',feature.properties.name);
  rotatedCountriesGroup.appendChild(path);
  return path;
});
const rotatedCountryBorderPaths = rotatedNonAntarcticaData.features.map(()=>{
  const path = createSvgElement('path',{class:'rotated-country-border'});
  rotatedCountryBordersGroup.appendChild(path);
  return path;
});
const rotatedBaseDetailData = {
  key:baseDetailKey,
  antarcticaFeature,
  nonAntarcticaData:rotatedNonAntarcticaData,
  antarcticaMainCoast,
  antarcticaIslandData:rotatedAntarcticaIslandData,
  antarcticaCoastlineLines,
  group:rotatedCountriesGroup,
  borderGroup:rotatedCountryBordersGroup,
  paths:rotatedCountryPaths,
  borderPaths:rotatedCountryBorderPaths
};
let rotatedRenderedDetail=baseDetailKey;

function rotationMatrix(deltaLambdaDeg,deltaPhiDeg,deltaGammaDeg){
  const l=deltaLambdaDeg*PI/180, p=deltaPhiDeg*PI/180, g=deltaGammaDeg*PI/180;
  const cl=Math.cos(l), sl=Math.sin(l);
  const cp=Math.cos(p), sp=Math.sin(p);
  const cg=Math.cos(g), sg=Math.sin(g);
  return [
    [cp*cl,-cp*sl,-sp],
    [cg*sl-sg*sp*cl,cg*cl+sg*sp*sl,-sg*cp],
    [sg*sl+cg*sp*cl,sg*cl-cg*sp*sl,cg*cp]
  ];
}
function multiplyMatrices(a,b){
  return a.map((row,i)=>row.map((_,j)=>
    a[i][0]*b[0][j]+a[i][1]*b[1][j]+a[i][2]*b[2][j]
  ));
}
function transposeMatrix(m){
  return m[0].map((_,i)=>m.map(row=>row[i]));
}
function matrixToRotation(m){
  const p=Math.asin(Math.max(-1,Math.min(1,-m[0][2])));
  const cp=Math.cos(p);
  let l,g;
  if (Math.abs(cp)>1e-10){
    l=Math.atan2(-m[0][1],m[0][0]);
    g=Math.atan2(-m[1][2],m[2][2]);
  } else {
    // At ±90° pitch longitude and roll share one degree of freedom.
    // Choosing zero roll keeps the exact composite rotation without jitter.
    l=Math.atan2(m[1][0],m[1][1]);
    g=0;
  }
  return [l*180/PI,p*180/PI,g*180/PI];
}
const peirceNormalMatrix = rotationMatrix(-90,-90,45);
let userOrientationMatrix = rotationMatrix(0,0,0);
const rotatedProjection = d3.geoPeirceQuincuncial()
  .fitSize([900,900],{type:'Sphere'})
  .precision(.18)
  .clipExtent([[0,0],[900,900]]);
function setRotatedProjectionMatrix(matrix){
  const userInverse = transposeMatrix(matrix);
  rotatedProjection.rotate(matrixToRotation(
    multiplyMatrices(peirceNormalMatrix,userInverse)
  ));
}
const rotatedGeoPath = d3.geoPath(rotatedProjection);
function longitudeOnlyAntarcticaPaths(detailData){
  const pieces=[[]];
  let previous=null;
  for (const coordinate of detailData.antarcticaMainCoast){
    const point=rotatedProjection(coordinate);
    if (!point || !Number.isFinite(point[0]) || !Number.isFinite(point[1])) continue;
    if (previous && Math.hypot(point[0]-previous[0],point[1]-previous[1])>225){
      pieces.push([]);
    }
    pieces[pieces.length-1].push(point);
    previous=point;
  }
  if (pieces.length>1 && pieces[0].length && pieces.at(-1).length){
    pieces[0]=pieces.at(-1).concat(pieces[0].slice(1));
    pieces.pop();
  }
  const corners=[[0,0],[900,0],[900,900],[0,900]];
  let fill=rotatedGeoPath(detailData.antarcticaIslandData) || '';
  const border=projectedOpenPath(
    detailData.antarcticaCoastlineLines,
    0,
    45
  );
  for (const piece of pieces){
    if (piece.length<2) continue;
    const start=piece[0], end=piece.at(-1);
    const corner=corners.reduce((best,candidate)=>{
      const score=Math.hypot(start[0]-candidate[0],start[1]-candidate[1])
        +Math.hypot(end[0]-candidate[0],end[1]-candidate[1]);
      return !best || score<best.score ? {candidate,score} : best;
    },null).candidate;
    const openPath='M'+piece
      .map(point=>point[0].toFixed(3)+','+point[1].toFixed(3)).join('L');
    fill+=openPath
      +'L'+corner[0]+','+corner[1]+'Z';
  }
  return {fill,border};
}
const rotatedGridGeo = d3.geoGraticule().step([15,15])();
const equatorGuideCoordinates = Array.from(
  {length:721},
  (_,i)=>[-180+i*.5,0]
);
const primeMeridianGuideCoordinates = Array.from(
  {length:721},
  (_,i)=>[0,-89.999+i*(179.998/720)]
);
const rotatedGuideLines = [
  equatorGuideCoordinates,
  primeMeridianGuideCoordinates
];
function clipSegmentToMapFrame(start,end,edgeInset=0){
  const minimum=edgeInset;
  const maximum=900-edgeInset;
  const dx=end[0]-start[0];
  const dy=end[1]-start[1];
  let lower=0;
  let upper=1;
  const p=[-dx,dx,-dy,dy];
  const q=[
    start[0]-minimum,
    maximum-start[0],
    start[1]-minimum,
    maximum-start[1]
  ];
  for (let index=0;index<4;index++){
    if (Math.abs(p[index])<1e-12){
      if (q[index]<0) return null;
      continue;
    }
    const ratio=q[index]/p[index];
    if (p[index]<0){
      lower=Math.max(lower,ratio);
    } else {
      upper=Math.min(upper,ratio);
    }
    if (lower>upper) return null;
  }
  return [
    [start[0]+lower*dx,start[1]+lower*dy],
    [start[0]+upper*dx,start[1]+upper*dy]
  ];
}
function segmentRunsAlongMapFrame(
  start,
  end,
  edgeInset=0,
  tolerance=1e-6
){
  const minimum=edgeInset;
  const maximum=900-edgeInset;
  const sameEdge=value=>
    Math.abs(value[0]-value[1])<tolerance
    && (Math.abs(value[0]-minimum)<tolerance
      || Math.abs(value[0]-maximum)<tolerance);
  return sameEdge([start[0],end[0]])
    || sameEdge([start[1],end[1]]);
}
function removeMapFrameSegments(path){
  // d3-geo closes clipped polygons by walking along the projection frame.
  // Keep those segments in the fill path, but remove them from the independent
  // border path so the frame is never painted a second time in black.
  const commandPattern=/([MLZ])(?:(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?))?/g;
  let output='';
  let match;
  let firstPoint=null;
  let previousPoint=null;
  let lastDrawnPoint=null;
  const drawBorderSegment=(start,end)=>{
    if (!start || !end) return;
    if (segmentRunsAlongMapFrame(start,end,0,.12)){
      lastDrawnPoint=null;
      return;
    }
    const connects=lastDrawnPoint
      && Math.hypot(
        start[0]-lastDrawnPoint[0],
        start[1]-lastDrawnPoint[1]
      )<.002;
    if (!connects){
      output+=`M${start[0]},${start[1]}`;
    }
    output+=`L${end[0]},${end[1]}`;
    lastDrawnPoint=end;
  };
  while ((match=commandPattern.exec(path))){
    const command=match[1];
    if (command==='M'){
      firstPoint=[+match[2],+match[3]];
      previousPoint=firstPoint;
      lastDrawnPoint=null;
    } else if (command==='L'){
      const point=[+match[2],+match[3]];
      drawBorderSegment(previousPoint,point);
      previousPoint=point;
    } else {
      drawBorderSegment(previousPoint,firstPoint);
      firstPoint=null;
      previousPoint=null;
      lastDrawnPoint=null;
    }
  }
  return output;
}
function prepareCountryAreaLayer(layer){
  if (layer.dataset.frameBordersPrepared==='true') return;
  layer.dataset.frameBordersPrepared='true';
  const areas=[...layer.querySelectorAll('.country-area')];
  const borderGroup=createSvgElement('g',{class:'country-area-borders'});
  for (const area of areas){
    const border=area.cloneNode(false);
    border.removeAttribute('id');
    border.removeAttribute('style');
    border.removeAttribute('data-code');
    border.removeAttribute('data-country');
    border.removeAttribute('aria-label');
    border.setAttribute('class','country-area-border');
    border.setAttribute(
      'd',
      removeMapFrameSegments(area.getAttribute('d') || '')
    );
    area.style.stroke='none';
    borderGroup.appendChild(border);
  }
  layer.appendChild(borderGroup);
}
countryAreaLayers.forEach(prepareCountryAreaLayer);
function projectionCutEndpoints(
  startCoordinate,
  endCoordinate,
  startPoint,
  endPoint
){
  // A long projected segment is not a real line: it is a short spherical
  // segment crossing the Peirce square's cut. Locate that cut on the sphere
  // and approach it independently from both projection branches. Extending a
  // screen-space tangent (or snapping an endpoint perpendicularly) creates
  // spurs when the coastline meets the frame obliquely.
  const interpolate=d3.geoInterpolate(startCoordinate,endCoordinate);
  let lower=0;
  let upper=1;
  let lowerPoint=startPoint;
  let upperPoint=endPoint;
  for (let iteration=0;iteration<36;iteration++){
    const middle=(lower+upper)/2;
    const middlePoint=rotatedProjection(interpolate(middle));
    if (!middlePoint
      || !Number.isFinite(middlePoint[0])
      || !Number.isFinite(middlePoint[1])){
      return null;
    }
    const distanceToLower=Math.hypot(
      middlePoint[0]-lowerPoint[0],
      middlePoint[1]-lowerPoint[1]
    );
    const distanceToUpper=Math.hypot(
      middlePoint[0]-upperPoint[0],
      middlePoint[1]-upperPoint[1]
    );
    if (distanceToLower<=distanceToUpper){
      lower=middle;
      lowerPoint=middlePoint;
    } else {
      upper=middle;
      upperPoint=middlePoint;
    }
  }
  const finishAtFrame=point=>{
    const candidates=[
      {distance:Math.abs(point[0]),axis:0,value:0},
      {distance:Math.abs(point[0]-900),axis:0,value:900},
      {distance:Math.abs(point[1]),axis:1,value:0},
      {distance:Math.abs(point[1]-900),axis:1,value:900}
    ].sort((a,b)=>a.distance-b.distance);
    // Bisection should converge onto a frame edge. Only remove floating-point
    // residue here; never manufacture a visible segment to reach the frame.
    if (candidates[0].distance>.01) return null;
    const result=point.slice();
    result[candidates[0].axis]=candidates[0].value;
    return result;
  };
  const first=finishAtFrame(lowerPoint);
  const second=finishAtFrame(upperPoint);
  return first && second ? [first,second] : null;
}
function projectedOpenPath(lines,edgeInset=0,discontinuityLimit=45){
  let path='';
  for (const coordinates of lines){
    let previous=null;
    let lastDrawnPoint=null;
    const drawSegment=(start,end)=>{
      if (Math.hypot(end[0]-start[0],end[1]-start[1])<1e-9) return;
      const clipped=clipSegmentToMapFrame(start,end,edgeInset);
      if (!clipped || segmentRunsAlongMapFrame(
        clipped[0],
        clipped[1],
        edgeInset
      )){
        lastDrawnPoint=null;
        return;
      }
      const [clippedStart,clippedEnd]=clipped;
      const connects=lastDrawnPoint
        && Math.hypot(
          clippedStart[0]-lastDrawnPoint[0],
          clippedStart[1]-lastDrawnPoint[1]
        )<.002;
      if (!connects){
        path+='M'+clippedStart[0].toFixed(3)+','
          +clippedStart[1].toFixed(3);
      }
      path+='L'+clippedEnd[0].toFixed(3)+','
        +clippedEnd[1].toFixed(3);
      lastDrawnPoint=clippedEnd;
    };
    for (let coordinateIndex=0;
      coordinateIndex<coordinates.length;
      coordinateIndex++){
      const coordinate=coordinates[coordinateIndex];
      const point=rotatedProjection(coordinate);
      const valid=point
        && Number.isFinite(point[0])
        && Number.isFinite(point[1]);
      if (!valid){
        previous=null;
        lastDrawnPoint=null;
        continue;
      }
      if (!previous){
        previous=point;
        continue;
      }
      const distance=Math.hypot(
        point[0]-previous[0],
        point[1]-previous[1]
      );
      if (distance>discontinuityLimit){
        const cutEndpoints=projectionCutEndpoints(
          coordinates[coordinateIndex-1],
          coordinate,
          previous,
          point
        );
        if (cutEndpoints){
          // Finish both visible branches at the exact one-sided limits of the
          // same spherical segment. There is no line across the projection cut.
          const firstBranchLength=Math.hypot(
            cutEndpoints[0][0]-previous[0],
            cutEndpoints[0][1]-previous[1]
          );
          const secondBranchLength=Math.hypot(
            point[0]-cutEndpoints[1][0],
            point[1]-cutEndpoints[1][1]
          );
          // At a projection corner, a one-sided limit can run almost the full
          // length of an edge. That interval belongs to the frame, not to the
          // coastline or highlighted guide.
          if (firstBranchLength<=discontinuityLimit){
            drawSegment(previous,cutEndpoints[0]);
          }
          lastDrawnPoint=null;
          if (secondBranchLength<=discontinuityLimit){
            drawSegment(cutEndpoints[1],point);
          }
        } else {
          lastDrawnPoint=null;
        }
        previous=point;
        continue;
      }
      drawSegment(previous,point);
      previous=point;
    }
  }
  return path;
}
function projectedGuidePath(lines){
  return projectedOpenPath(lines,0,45);
}
const tissotGeo = {
  type:'FeatureCollection',
  features:[-60,-30,0,30,60].flatMap(latitude=>
    Array.from({length:12},(_,index)=>-150+index*30).map(longitude=>({
      type:'Feature',
      properties:{},
      geometry:d3.geoCircle()
        .center([longitude,latitude])
        .radius(4)
        .precision(4)()
    }))
  )
};
const canonicalTissotProjection = d3.geoPeirceQuincuncial()
  .fitSize([900,900],{type:'Sphere'})
  .precision(.18)
  .clipExtent([[0,0],[900,900]])
  .rotate(matrixToRotation(peirceNormalMatrix));
const canonicalTissotPath = createSvgElement('path',{
  id:'canonicalTissot',
  class:'tissot-indicatrices'
});
canonicalTissotPath.setAttribute(
  'd',
  d3.geoPath(canonicalTissotProjection)(tissotGeo) || ''
);
canonicalTissotPath.style.display='none';
mapDefs.appendChild(canonicalTissotPath);
function createPoleMarker(label){
  const marker=createSvgElement('g',{class:'pole-marker'});
  const point=createSvgElement('circle',{r:'3.5'});
  const text=createSvgElement('text');
  text.textContent=label;
  marker.append(point,text);
  return marker;
}
function createPoleMarkerLayer(labels){
  const layer=createSvgElement('g',{class:'pole-markers'});
  labels.forEach(label=>layer.appendChild(createPoleMarker(label)));
  return layer;
}
function positionPoleMarker(marker,point){
  if (!point || !Number.isFinite(point[0]) || !Number.isFinite(point[1])){
    marker.style.display='none';
    return;
  }
  marker.style.display='inline';
  const x=Math.max(0,Math.min(900,point[0]));
  const y=Math.max(0,Math.min(900,point[1]));
  const text=marker.querySelector('text');
  marker.querySelector('circle').setAttribute('cx',x);
  marker.querySelector('circle').setAttribute('cy',y);
  marker.style.setProperty('--px',x+'px');
  marker.style.setProperty('--py',y+'px');
  text.setAttribute('x',x<20 ? x+10 : x>880 ? x-10 : x);
  text.setAttribute('y',y<20 ? y+13 : y>880 ? y-13 : y-11);
  text.setAttribute('text-anchor',x<20 ? 'start' : x>880 ? 'end' : 'middle');
}
function updateRotatedPoleMarkers(){
  const markers=rotatedPoleMarkers.children;
  positionPoleMarker(markers[0],rotatedProjection([0,90]));
  positionPoleMarker(markers[1],rotatedProjection([0,-90]));
}
const canonicalPoleMarkers = createPoleMarkerLayer(['N','S','S','S','S']);
canonicalPoleMarkers.setAttribute('id','canonicalPoleMarkers');
positionPoleMarker(
  canonicalPoleMarkers.children[0],
  canonicalTissotProjection([0,90])
);
[[0,0],[900,0],[0,900],[900,900]].forEach((point,index)=>{
  positionPoleMarker(canonicalPoleMarkers.children[index+1],point);
});
canonicalPoleMarkers.style.display='none';
mapDefs.appendChild(canonicalPoleMarkers);

const lonRot = byId('lonRot');
const latRot = byId('latRot');
const rollRot = byId('rollRot');
const lonVal = byId('lonVal');
const latVal = byId('latVal');
const rollVal = byId('rollVal');
const toggleGrid = byId('toggleGrid');
const toggleFrame = byId('toggleFrame');
const toggleLand = byId('toggleLand');
const toggleBorders = byId('toggleBorders');
const toggleLabels = byId('toggleLabels');
const toggleEq = byId('toggleEq');
const toggleTissot = byId('toggleTissot');
const togglePoles = byId('togglePoles');
const toggleInfinite = byId('toggleInfinite');
const rotationInputs = [lonRot,latRot,rollRot];
const overlayToggles = [
  toggleGrid,
  toggleFrame,
  toggleEq,
  toggleLand,
  togglePoles,
  toggleBorders,
  toggleLabels
];

function isUnrotatedOrientation(){
  return +lonRot.value===0 && +latRot.value===0 && +rollRot.value===0;
}

const countryLabels = [...countryLabelLayer.querySelectorAll('.country-label')];
const mirroredCountryLabels = [...mirroredCountryLabelLayer.querySelectorAll('.country-label')];
const countryLabelByName = new Map();
countryLabels.forEach((label,index)=>{
  countryLabelByName.set(label.textContent.trim(),[
    label,
    mirroredCountryLabels[index]
  ]);
});
const cityLabels = [...cityLabelLayer.querySelectorAll('.city-label')];
const mirroredCityLabels = [...mirroredCityLabelLayer.querySelectorAll('.city-label')];
const cityLabelsByCountry = new Map();
for (const labels of [cityLabels,mirroredCityLabels]){
  for (const city of labels){
    const list = cityLabelsByCountry.get(city.dataset.code) || [];
    list.push(city);
    cityLabelsByCountry.set(city.dataset.code, list);
  }
}
let activeCountryLabels = [];
let activeCountryCities = [];
let activeCountryCode = '';
let linkedHoverCode = '';
let appearanceKey;
const hoverPathsByCountry = new Map();
function registerHoverPath(path){
  appearanceKey=undefined;
  const code=path.dataset.code;
  if (!code) return;
  const paths=hoverPathsByCountry.get(code) || [];
  paths.push(path);
  hoverPathsByCountry.set(code,paths);
}
document.querySelectorAll('.country-area').forEach(registerHoverPath);
rotatedCountryPaths.forEach(registerHoverPath);
registerHoverPath(rotatedAntarcticaFillPath);
function applyMapAppearance(){
  // A pan or zoom does not change the colors of the referenced paths.
  const key=[toggleLand.checked,toggleBorders.checked,linkedHoverCode].join(':');
  if (key===appearanceKey) return;
  appearanceKey=key;
  const landFill=toggleLand.checked
    ? (toggleBorders.checked ? '#fff' : '#d0d0d0')
    : 'transparent';
  const borderStroke=toggleBorders.checked ? '#000' : 'none';
  // SVG <use> copies do not consistently re-evaluate ancestor CSS classes.
  // Inline state on each referenced master path updates every visible copy.
  for (const [code,paths] of hoverPathsByCountry){
    const fill=code===linkedHoverCode ? '#888' : landFill;
    for (const path of paths){
      path.style.fill=fill;
      path.style.stroke=(
        path.classList.contains('rotated-country')
        || path.classList.contains('country-area')
      )
        ? 'none'
        : borderStroke;
    }
  }
  mapDefs.querySelectorAll('.country-area-border').forEach(path=>{
    path.style.stroke=borderStroke;
  });
  rotatedCountryPreviewPath.style.fill=landFill;
  rotatedCountryPreviewPath.style.stroke='none';
  rotatedCountryPreviewBorderPath.style.stroke=borderStroke;
  rotatedCountryBorderPaths.forEach(path=>{
    path.style.stroke=borderStroke;
  });
  rotatedAntarcticaFillPath.style.stroke='none';
  rotatedAntarcticaBorderPath.style.stroke=borderStroke;
}
function setLinkedCountryHover(code=''){
  if (code===linkedHoverCode) return;
  for (const path of hoverPathsByCountry.get(linkedHoverCode) || []){
    path.classList.remove('hover-linked');
  }
  linkedHoverCode=code;
  for (const path of hoverPathsByCountry.get(linkedHoverCode) || []){
    path.classList.add('hover-linked');
  }
  applyMapAppearance();
}
function refreshActiveLabelVisibility(){
  const showLabels=toggleLabels.checked && !!activeCountryCode;
  const showCities=showLabels && view.scale>=2;
  for (const label of activeCountryLabels){
    label.style.display=showLabels ? 'inline' : 'none';
  }
  for (const city of activeCountryCities){
    city.style.display=showCities ? 'inline' : 'none';
    const text=city.querySelector('text');
    if (text) text.style.display=showCities ? 'inline' : 'none';
  }
}
function showCountryName(name, code=''){
  if (toggleLabels.checked && code && activeCountryCode===code){
    refreshActiveLabelVisibility();
    return;
  }
  for (const label of activeCountryLabels){
    label.classList.remove('hover-active');
    label.style.removeProperty('display');
  }
  for (const city of activeCountryCities){
    city.classList.remove('country-hover-active');
    city.style.removeProperty('display');
    city.querySelector('text')?.style.removeProperty('display');
  }
  activeCountryLabels = toggleLabels.checked ? countryLabelByName.get(name) || [] : [];
  activeCountryCities = toggleLabels.checked ? cityLabelsByCountry.get(code) || [] : [];
  activeCountryCode = toggleLabels.checked ? code : '';
  for (const label of activeCountryLabels) label.classList.add('hover-active');
  for (const city of activeCountryCities) city.classList.add('country-hover-active');
  refreshActiveLabelVisibility();
}

// Recover each label's geographic anchor from the exact canonical projection.
// Rotated labels are then placed through the same live SVG projection as land.
const countryLabelAnchors = countryLabels
  .map((label,index) => {
    const x = +label.getAttribute('x'), y = +label.getAttribute('y');
    return {
      label,
      mirror:mirroredCountryLabels[index],
      x,y,
      sphere:squareToSphere(x/450-1,y/450-1)
    };
  });
const cityLabelAnchors = cityLabels.map((group,index) => {
  const marker = group.querySelector('circle:not(.city-hit)');
  const hit = group.querySelector('.city-hit');
  const text = group.querySelector('text');
  const mirrorGroup = mirroredCityLabels[index];
  const mirrorMarker = mirrorGroup.querySelector('circle:not(.city-hit)');
  const mirrorHit = mirrorGroup.querySelector('.city-hit');
  const mirrorText = mirrorGroup.querySelector('text');
  const x = +marker.getAttribute('cx'), y = +marker.getAttribute('cy');
  return {
    group,marker,hit,text,
    mirrorGroup,mirrorMarker,mirrorHit,mirrorText,
    x,y,
    sphere:squareToSphere(x/450-1,y/450-1)
  };
});
function positionMapLabels(rotated){
  for (const item of countryLabelAnchors){
    const p = rotated
      ? rotatedProjection([item.sphere[0]*180/PI,item.sphere[1]*180/PI])
      : [item.x,item.y];
    if (!p || !Number.isFinite(p[0]) || !Number.isFinite(p[1])) continue;
    item.label.setAttribute('x',p[0]);
    item.label.setAttribute('y',p[1]);
    item.label.style.setProperty('--lx',p[0]+'px');
    item.label.style.setProperty('--ly',p[1]+'px');
    const mirrorX=900-p[0], mirrorY=900-p[1];
    item.mirror.setAttribute('x',mirrorX);
    item.mirror.setAttribute('y',mirrorY);
    item.mirror.style.setProperty('--lx',mirrorX+'px');
    item.mirror.style.setProperty('--ly',mirrorY+'px');
  }
  for (const item of cityLabelAnchors){
    const p = rotated
      ? rotatedProjection([item.sphere[0]*180/PI,item.sphere[1]*180/PI])
      : [item.x,item.y];
    if (!p || !Number.isFinite(p[0]) || !Number.isFinite(p[1])) continue;
    item.marker.setAttribute('cx',p[0]);
    item.marker.setAttribute('cy',p[1]);
    item.hit.setAttribute('cx',p[0]);
    item.hit.setAttribute('cy',p[1]);
    item.text.setAttribute('x',p[0]+4);
    item.text.setAttribute('y',p[1]-3);
    item.group.style.setProperty('--lx',p[0]+'px');
    item.group.style.setProperty('--ly',p[1]+'px');
    const mirrorX=900-p[0], mirrorY=900-p[1];
    item.mirrorMarker.setAttribute('cx',mirrorX);
    item.mirrorMarker.setAttribute('cy',mirrorY);
    item.mirrorHit.setAttribute('cx',mirrorX);
    item.mirrorHit.setAttribute('cy',mirrorY);
    item.mirrorText.setAttribute('x',mirrorX+4);
    item.mirrorText.setAttribute('y',mirrorY-3);
    item.mirrorGroup.style.setProperty('--lx',mirrorX+'px');
    item.mirrorGroup.style.setProperty('--ly',mirrorY+'px');
  }
}

const MIN_ZOOM = compact ? 1 : 0.25, MAX_ZOOM = 12;
const view = { scale:1, x:0, y:0 };
const activePointers = new Map();
let dragStart = null, pinchStart = null;
const countryPickRecords=rotatedCountryData.features.map(feature=>({
  feature,
  bounds:d3.geoBounds(feature)
}));
let countryPickFrame=0;
let pendingCountryPick=null;

function copyMatrix(matrix){
  return matrix.map(row=>row.slice());
}
function sphericalVector(lambda,phi){
  const cosPhi=Math.cos(phi);
  return [cosPhi*Math.cos(lambda),cosPhi*Math.sin(lambda),Math.sin(phi)];
}
function crossVectors(a,b){
  return [
    a[1]*b[2]-a[2]*b[1],
    a[2]*b[0]-a[0]*b[2],
    a[0]*b[1]-a[1]*b[0]
  ];
}
function dotVectors(a,b){
  return a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
}
function transformVector(matrix,vector){
  return matrix.map(row=>dotVectors(row,vector));
}
function longitudeWithinBounds(longitude,bounds){
  const west=bounds[0][0];
  const east=bounds[1][0];
  return west<=east
    ? longitude>=west && longitude<=east
    : longitude>=west || longitude<=east;
}
function countryAtClientPoint(clientX,clientY){
  if (!toggleInfinite.checked){
    const rect=cvWrap.getBoundingClientRect();
    if (clientX<rect.left || clientX>rect.right
      || clientY<rect.top || clientY>rect.bottom) return null;
  }
  const local=clientPointToSphereVector(clientX,clientY);
  if (!local) return null;
  const geographic=transformVector(userOrientationMatrix,local);
  const longitude=Math.atan2(geographic[1],geographic[0])*180/PI;
  const latitude=Math.asin(Math.max(-1,Math.min(1,geographic[2])))*180/PI;
  const point=[longitude,latitude];
  for (const record of countryPickRecords){
    const bounds=record.bounds;
    if (latitude<bounds[0][1] || latitude>bounds[1][1]) continue;
    if (!longitudeWithinBounds(longitude,bounds)) continue;
    if (d3.geoContains(record.feature,point)) return record.feature;
  }
  return null;
}
function applyPickedCountry(feature){
  const code=feature?.properties?.code || '';
  setLinkedCountryHover(code);
  showCountryName(feature?.properties?.name || '',code);
}
stage.addEventListener('pointermove',event=>{
  if (activePointers.size){
    applyPickedCountry(null);
    return;
  }
  pendingCountryPick={x:event.clientX,y:event.clientY};
  if (countryPickFrame) return;
  countryPickFrame=requestAnimationFrame(()=>{
    countryPickFrame=0;
    const point=pendingCountryPick;
    pendingCountryPick=null;
    if (activePointers.size) applyPickedCountry(null);
    else if (point) applyPickedCountry(countryAtClientPoint(point.x,point.y));
  });
});
stage.addEventListener('pointerleave',()=>{
  pendingCountryPick=null;
  if (countryPickFrame){
    cancelAnimationFrame(countryPickFrame);
    countryPickFrame=0;
  }
  applyPickedCountry(null);
});
function rotationBetweenUnitVectors(from,to){
  const cross=crossVectors(from,to);
  const cosine=Math.max(-1,Math.min(1,dotVectors(from,to)));
  const sineSquared=dotVectors(cross,cross);
  if (sineSquared<1e-16){
    if (cosine>0) return [[1,0,0],[0,1,0],[0,0,1]];
    const basis=Math.abs(from[0])<=Math.abs(from[1])
      && Math.abs(from[0])<=Math.abs(from[2])
      ? [1,0,0]
      : Math.abs(from[1])<=Math.abs(from[2])
        ? [0,1,0]
        : [0,0,1];
    const rawAxis=crossVectors(from,basis);
    const length=Math.hypot(...rawAxis);
    const axis=rawAxis.map(value=>value/length);
    return axis.map((value,i)=>axis.map((other,j)=>
      2*value*other-(i===j ? 1 : 0)
    ));
  }
  const factor=(1-cosine)/sineSquared;
  const [x,y,z]=cross;
  return [
    [cosine+x*x*factor, x*y*factor-z,     x*z*factor+y],
    [y*x*factor+z,      cosine+y*y*factor,y*z*factor-x],
    [z*x*factor-y,      z*y*factor+x,     cosine+z*z*factor]
  ];
}
function clientPointToSphereVector(clientX,clientY){
  const rect=cvWrap.getBoundingClientRect();
  if (!(rect.width>0 && rect.height>0)) return null;
  let tileX=(clientX-rect.left)/rect.width;
  let tileY=(clientY-rect.top)/rect.height;
  if (!toggleInfinite.checked){
    const almostOne=1-Number.EPSILON;
    tileX=Math.max(0,Math.min(almostOne,tileX));
    tileY=Math.max(0,Math.min(almostOne,tileY));
  }
  const column=Math.floor(tileX);
  const row=Math.floor(tileY);
  let localX=tileX-column;
  let localY=tileY-row;
  if ((column+row)&1){
    localX=1-localX;
    localY=1-localY;
  }
  const sphere=squareToSphere(localX*2-1,localY*2-1);
  return sphericalVector(sphere[0],sphere[1]);
}
function setOrientationMatrix(matrix){
  userOrientationMatrix=matrix;
  const values=matrixToRotation(matrix).map(value=>
    Math.abs(value)<1e-9 ? 0 : value
  );
  lonRot.value=values[0].toFixed(4);
  latRot.value=values[1].toFixed(4);
  rollRot.value=values[2].toFixed(4);
}

function clampZoom(value){
  return Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, value));
}
function wrapView(){
  if (!toggleInfinite.checked){
    const stageW=stage.clientWidth;
    const stageH=stage.clientHeight;
    const mapW=cvWrap.offsetWidth*view.scale;
    const mapH=cvWrap.offsetHeight*view.scale;
    const maxX=Math.max(0,(mapW-stageW)/2);
    const maxY=Math.max(0,(mapH-stageH)/2);
    view.x=Math.max(-maxX,Math.min(maxX,view.x));
    view.y=Math.max(-maxY,Math.min(maxY,view.y));
    return;
  }
  // The checkerboard repeats every two tiles. Rebase the translation into one
  // period so dragging is mathematically unbounded without accumulating huge
  // CSS transform values.
  const tilePixels=Math.max(1,cvWrap.offsetWidth*view.scale);
  const period=tilePixels*2;
  view.x=((view.x+period/2)%period+period)%period-period/2;
  view.y=((view.y+period/2)%period+period)%period-period/2;
}
const pinchPreview=createPinchPreview();
function applyView(){
  pinchPreview.reset();
  wrapView();
  cvWrap.style.transform = `translate3d(${view.x}px,${view.y}px,0) scale(${view.scale})`;
  const stageW = Math.max(1,stage.clientWidth);
  const stageH = Math.max(1,stage.clientHeight);
  const mapSize = Math.max(1,cvWrap.offsetWidth);
  const unitsPerPixel = 900/(mapSize*view.scale);
  // Keep the graticule-to-frame clipping gap below one screen pixel at every
  // zoom level. A fixed map-unit inset becomes a conspicuous broken seam when
  // zoomed in.
  setTileContentClipInset(.7*unitsPerPixel);
  const vbW = stageW*unitsPerPixel;
  const vbH = stageH*unitsPerPixel;
  const vbX = 450-(stageW/2+view.x)*unitsPerPixel;
  const vbY = 450-(stageH/2+view.y)*unitsPerPixel;
  mapOverlay.setAttribute('viewBox', `${vbX} ${vbY} ${vbW} ${vbH}`);
  const detail = needsHighDetail() ? '10m' : baseDetailKey;
  const labelBand = view.scale>=4 ? 'high' : view.scale>=2 ? 'mid' : 'base';
  mapOverlay.dataset.detail = detail;
  mapOverlay.dataset.labelBand = labelBand;
  refreshActiveLabelVisibility();
  mapOverlay.style.setProperty('--label-inv', String(1/view.scale));
  syncOverlayTiles();
}
function zoomAt(nextScale, clientX, clientY){
  nextScale = clampZoom(nextScale);
  const rect = stage.getBoundingClientRect();
  const px = clientX - rect.left - rect.width/2;
  const py = clientY - rect.top - rect.height/2;
  const mapX = (px-view.x)/view.scale;
  const mapY = (py-view.y)/view.scale;
  view.x = px-mapX*nextScale;
  view.y = py-mapY*nextScale;
  view.scale = nextScale;
  applyView();
}
function zoomFromCenter(factor){
  const rect = stage.getBoundingClientRect();
  zoomAt(view.scale*factor, rect.left+rect.width/2, rect.top+rect.height/2);
}
function pointerMidpoint(a,b){
  return { x:(a.x+b.x)/2, y:(a.y+b.y)/2 };
}
function beginSinglePointer(){
  const entry = activePointers.entries().next().value;
  if (!entry){ dragStart=null; return; }
  const [id,p] = entry;
  const mode=p.shiftKey ? 'pan' : 'trackball';
  dragStart = {
    id,
    pointerX:p.x,
    pointerY:p.y,
    mode,
    viewX:view.x,
    viewY:view.y,
    orientation:copyMatrix(userOrientationMatrix),
    sphere:mode==='trackball' ? clientPointToSphereVector(p.x,p.y) : null
  };
  pinchStart = null;
}
function beginPinch(){
  const points = [...activePointers.values()].slice(0,2);
  const midpoint = pointerMidpoint(points[0],points[1]);
  const distance = Math.hypot(points[1].x-points[0].x, points[1].y-points[0].y);
  const rect = stage.getBoundingClientRect();
  const px = midpoint.x-rect.left-rect.width/2;
  const py = midpoint.y-rect.top-rect.height/2;
  pinchStart = {
    distance:Math.max(1,distance), scale:view.scale,
    mapX:(px-view.x)/view.scale, mapY:(py-view.y)/view.scale
  };
  dragStart = null;
}

stage.addEventListener('wheel', e=>{
  e.preventDefault();
  zoomAt(view.scale*Math.exp(-e.deltaY*0.0015), e.clientX, e.clientY);
}, {passive:false});
stage.addEventListener('pointerdown', e=>{
  if (e.pointerType==='mouse' && e.button!==0) return;
  if (e.pointerType==='touch') e.preventDefault();
  stage.focus({preventScroll:true});
  stage.setPointerCapture(e.pointerId);
  activePointers.set(e.pointerId,{
    x:e.clientX,
    y:e.clientY,
    shiftKey:e.shiftKey
  });
  cvWrap.classList.add('is-dragging');
  if (activePointers.size===1) beginSinglePointer();
  else beginPinch();
});
stage.addEventListener('pointermove', e=>{
  if (!activePointers.has(e.pointerId)) return;
  const pointer = activePointers.get(e.pointerId);
  pointer.x=e.clientX;
  pointer.y=e.clientY;
  if (activePointers.size>=2 && pinchStart){
    e.preventDefault();
    const points = [...activePointers.values()].slice(0,2);
    const midpoint = pointerMidpoint(points[0],points[1]);
    const distance = Math.hypot(points[1].x-points[0].x, points[1].y-points[0].y);
    const nextScale = clampZoom(pinchStart.scale*distance/pinchStart.distance);
    const rect = stage.getBoundingClientRect();
    const px = midpoint.x-rect.left-rect.width/2;
    const py = midpoint.y-rect.top-rect.height/2;
    pinchPreview.schedule();
    view.scale = nextScale;
    view.x = px-pinchStart.mapX*nextScale;
    view.y = py-pinchStart.mapY*nextScale;
  } else if (dragStart && dragStart.id===e.pointerId){
    const dx=e.clientX-dragStart.pointerX;
    const dy=e.clientY-dragStart.pointerY;
    if (dragStart.mode==='pan'){
      view.x = dragStart.viewX+dx;
      view.y = dragStart.viewY+dy;
      applyView();
    } else {
      const sphere=clientPointToSphereVector(e.clientX,e.clientY);
      if (dragStart.sphere && sphere){
        // The cursor positions are exact points on the canonical Peirce sphere.
        // Apply the shortest 3-D rotation between them and compose it with the
        // current user orientation, so the grabbed geographic point remains
        // directly beneath the pointer and roll emerges naturally.
        const delta=rotationBetweenUnitVectors(dragStart.sphere,sphere);
        setOrientationMatrix(multiplyMatrices(
          dragStart.orientation,
          transposeMatrix(delta)
        ));
        scheduleRotatedVectorUpdate(true);
      }
    }
  }
});
function endPointer(e){
  const completedMode = dragStart && dragStart.id===e.pointerId
    ? dragStart.mode
    : '';
  if (pinchStart && activePointers.has(e.pointerId)) applyView();
  activePointers.delete(e.pointerId);
  if (activePointers.size===0){
    dragStart=null; pinchStart=null;
    cvWrap.classList.remove('is-dragging');
  } else if (activePointers.size===1){
    beginSinglePointer();
  } else {
    beginPinch();
  }
  if (completedMode==='trackball' && (rotatedVectorFrame || rotatedRenderedDetail==='preview')){
    finishRotatedVectorUpdate();
  }
}
stage.addEventListener('pointerup', endPointer);
stage.addEventListener('pointercancel', endPointer);
function resetView(){
  view.scale=1;
  view.x=view.y=0;
  applyView();
}
if (compact) stage.addEventListener('dblclick', resetView);
const panDirectionByKey = new Map([
  ['ArrowLeft',[-1,0]],
  ['ArrowRight',[1,0]],
  ['ArrowUp',[0,-1]],
  ['ArrowDown',[0,1]]
]);
stage.addEventListener('keydown', e=>{
  const panStep = e.shiftKey ? 100 : 40;
  if (compact && e.key==='0') resetView();
  else if (e.key==='+' || e.key==='=') zoomFromCenter(1.25);
  else if (e.key==='-' || e.key==='_') zoomFromCenter(0.8);
  else {
    const direction=panDirectionByKey.get(e.key);
    if (!direction) return;
    view.x+=direction[0]*panStep;
    view.y+=direction[1]*panStep;
  }
  e.preventDefault();
  if (panDirectionByKey.has(e.key)) applyView();
});
new ResizeObserver(applyView).observe(stage);

byId('resetBtn').addEventListener('click', ()=>{
  setOrientationMatrix(rotationMatrix(0,0,0));
  syncAngles();
  updateRotatedVector(false);
  syncOverlayTiles();
});
const hudToggle=document.getElementById('hudToggle');
const controlsPanel=document.getElementById('controlsPanel');
function setMenuHidden(hidden){
  const restoreFocus=hidden && controlsPanel.contains(document.activeElement);
  document.body.classList.toggle('hud-hidden',hidden);
  const label=hidden ? 'Show controls' : 'Hide controls';
  hudToggle.setAttribute('aria-expanded',String(!hidden));
  hudToggle.setAttribute('aria-label',label);
  hudToggle.title=label;
  controlsPanel.setAttribute('aria-hidden',String(hidden));
  controlsPanel.inert=hidden;
  if (restoreFocus) hudToggle.focus({preventScroll:true});
}
setMenuHidden(document.body.classList.contains('hud-hidden'));
hudToggle.addEventListener('click', ()=>{
  setMenuHidden(!document.body.classList.contains('hud-hidden'));
});
document.addEventListener('keydown', event=>{
  if (event.code!=='KeyH' || event.defaultPrevented || event.repeat || event.isComposing || event.altKey || event.ctrlKey || event.metaKey) return;
  const target=event.target;
  if (target instanceof HTMLElement && (
    target.isContentEditable ||
    target.closest('textarea, select, input:not([type="range"]):not([type="checkbox"]):not([type="radio"])')
  )) return;
  event.preventDefault();
  setMenuHidden(!document.body.classList.contains('hud-hidden'));
});
function needsHighDetail(){
  return !useMobile110m && view.scale>=2;
}
function visibleTileRange(){
  const padding=view.scale<0.75 ? 0 : 1;
  if (!toggleInfinite.checked){
    return {minX:0,maxX:0,minY:0,maxY:0};
  }
  const values=mapOverlay.getAttribute('viewBox').trim().split(/\s+/).map(Number);
  const [x,y,width,height]=values.length===4 ? values : [0,0,900,900];
  return {
    minX:Math.floor(x/900)-padding,
    maxX:Math.floor((x+width-1e-6)/900)+padding,
    minY:Math.floor(y/900)-padding,
    maxY:Math.floor((y+height-1e-6)/900)+padding
  };
}
function infiniteTileTransform(tx,ty){
  return (tx+ty)&1
    ? `matrix(-1 0 0 -1 ${(tx+1)*900} ${(ty+1)*900})`
    : `translate(${tx*900} ${ty*900})`;
}
let rotatedTileRangeKey='';
function syncRotatedTileUses(){
  const range=visibleTileRange();
  const key=`${range.minX}:${range.maxX}:${range.minY}:${range.maxY}`;
  if (key===rotatedTileRangeKey) return;
  rotatedTileRangeKey=key;
  rotatedTileUses.replaceChildren();
  for (let ty=range.minY; ty<=range.maxY; ty++){
    for (let tx=range.minX; tx<=range.maxX; tx++){
      const tile = createSvgElement('g',{
        transform:infiniteTileTransform(tx,ty)
      });
      const countryUse = createSvgElement('use',{
        href:'#rotatedCountryMaster'
      });
      const vectorUse = createSvgElement('use',{
        href:'#rotatedVectorMaster'
      });
      tile.append(countryUse,vectorUse);
      rotatedTileUses.appendChild(tile);
    }
  }
}
function updateRotatedVector(preview=false){
  const unrotated = isUnrotatedOrientation();
  if (unrotated){
    if (rotatedTileUses.childNodes.length){
      rotatedTileUses.replaceChildren();
      rotatedTileRangeKey='';
    }
    mapOverlay.classList.remove('vector-dragging');
    rotatedRenderedDetail=baseDetailKey;
    positionMapLabels(false);
    return;
  }
  syncRotatedTileUses();

  setRotatedProjectionMatrix(userOrientationMatrix);
  // Re-setting precision invalidates d3-geo's stream cache after changing the
  // rotation closure. Dragging uses lighter SVG resampling; release restores
  // the complete per-country paths needed for hover.
  rotatedProjection.precision(preview ? .7 : .18);
  const detailData = !preview && needsHighDetail() && rotatedHighDetailData
    ? rotatedHighDetailData
    : rotatedBaseDetailData;
  const latitudeValue = +latRot.value;
  const usePolarAntarcticaClosure = +rollRot.value===0
    && latitudeValue>=-5
    && latitudeValue<=0;
  const antarcticaPaths = usePolarAntarcticaClosure
    ? longitudeOnlyAntarcticaPaths(detailData)
    : {
        fill:rotatedGeoPath(detailData.antarcticaFeature) || '',
        border:projectedOpenPath(
          detailData.antarcticaCoastlineLines,
          0,
          45
        )
      };
  const previewPath = preview
    ? rotatedGeoPath(touchPreview.matches
        ? (rotatedPreviewData ??= simplifyProjectionPreview(rotatedNonAntarcticaData))
        : rotatedNonAntarcticaData) || ''
    : '';
  const countryPaths = preview ? null : detailData.nonAntarcticaData.features.map(
    feature=>rotatedGeoPath(feature) || ''
  );
  const gridPath = rotatedGeoPath(rotatedGridGeo) || '';
  const guidePath = projectedGuidePath(rotatedGuideLines);
  const tissotPath = toggleTissot.checked
    ? rotatedGeoPath(tissotGeo) || ''
    : '';
  updateRotatedPoleMarkers();

  // Commit the complete frame at once. Until every path is ready the previous
  // complete world remains visible, so Antarctica cannot flash by itself.
  rotatedAntarcticaFillPath.setAttribute('d',antarcticaPaths.fill);
  rotatedAntarcticaBorderPath.setAttribute('d',antarcticaPaths.border);
  if (preview){
    rotatedCountryPreviewPath.setAttribute('d',previewPath);
    rotatedCountryPreviewBorderPath.setAttribute(
      'd',
      removeMapFrameSegments(previewPath)
    );
  } else {
    countryPaths.forEach((path,index)=>{
      detailData.paths[index].setAttribute('d',path);
      detailData.borderPaths[index].setAttribute(
        'd',
        removeMapFrameSegments(path)
      );
    });
    positionMapLabels(true);
  }
  rotatedGridPath.setAttribute('d',gridPath);
  rotatedGuidePath.setAttribute('d',guidePath);
  rotatedTissotPath.setAttribute('d',tissotPath);
  // CSS display changes inside an SVG <use> shadow tree are not updated
  // consistently by browsers. Inline state on the referenced nodes keeps
  // every repeated tile on the same complete preview/detail frame.
  rotatedCountryPreviewPath.style.display=preview ? 'inline' : 'none';
  rotatedCountryPreviewBorderPath.style.display=preview ? 'inline' : 'none';
  rotatedCountriesGroup.style.display=!preview && detailData.key===baseDetailKey
    ? 'inline'
    : 'none';
  rotatedCountryBordersGroup.style.display=!preview && detailData.key===baseDetailKey
    ? 'inline'
    : 'none';
  rotatedHighDetailCountriesGroup.style.display=!preview && detailData.key==='10m'
    ? 'inline'
    : 'none';
  rotatedHighDetailCountryBordersGroup.style.display=
    !preview && detailData.key==='10m' ? 'inline' : 'none';
  rotatedRenderedDetail=preview ? 'preview' : detailData.key;
  mapOverlay.classList.toggle('vector-dragging',preview);
}
let rotatedVectorFrame = 0;
function scheduleRotatedVectorUpdate(preview=true){
  if (rotatedVectorFrame) return;
  rotatedVectorFrame = requestAnimationFrame(()=>{
    rotatedVectorFrame=0;
    syncAngles();
    updateRotatedVector(preview);
    syncOverlayTiles();
  });
}
function finishRotatedVectorUpdate(){
  if (rotatedVectorFrame){
    cancelAnimationFrame(rotatedVectorFrame);
    rotatedVectorFrame=0;
  }
  syncAngles();
  updateRotatedVector(false);
  syncOverlayTiles();
}
function formatAngle(value){
  const rounded=Math.round((+value)*10)/10;
  return (Number.isInteger(rounded) ? rounded : rounded.toFixed(1))+'°';
}
function syncAngles(){
  lonVal.textContent = formatAngle(lonRot.value);
  latVal.textContent = formatAngle(latRot.value);
  rollVal.textContent = formatAngle(rollRot.value);
}
function handleRotationInput(){
  userOrientationMatrix=rotationMatrix(
    +lonRot.value,+latRot.value,+rollRot.value
  );
  scheduleRotatedVectorUpdate(true);
}
rotationInputs.forEach(input=>{
  input.addEventListener('input',handleRotationInput);
  input.addEventListener('change',finishRotatedVectorUpdate);
});
overlayToggles.filter(Boolean).forEach(toggle=>{
  toggle.addEventListener('change',syncOverlayTiles);
});
toggleTissot.addEventListener('change',()=>{
  syncOverlayTiles();
  const unrotated=isUnrotatedOrientation();
  if (toggleTissot.checked && !unrotated) updateRotatedVector(false);
});

let canonicalTileRangeKey='';
if (!compact) toggleInfinite.addEventListener('change', ()=>{
  canonicalTileRangeKey='';
  rotatedTileRangeKey='';
  setLinkedCountryHover('');
  showCountryName('');
  document.getElementById('panControlLabel').textContent=toggleInfinite.checked
    ? 'Infinite pan'
    : 'Pan';
  applyView();
});
function importCountryAreaLayer(sourceText,layerId){
  const sourceDocument=new DOMParser().parseFromString(
    sourceText,
    'image/svg+xml'
  );
  if (sourceDocument.querySelector('parsererror')){
    throw new Error(`Invalid ${layerId} SVG`);
  }
  const sourceLayer=sourceDocument.getElementById(layerId);
  if (!sourceLayer) throw new Error(`Missing ${layerId} layer`);
  const layer=document.importNode(sourceLayer,true);
  layer.classList.remove('detail-110m','detail-50m','detail-10m');
  prepareCountryAreaLayer(layer);
  mapDefs.appendChild(layer);
  countryAreaLayers.push(layer);
  layer.querySelectorAll('.country-area').forEach(registerHoverPath);
  applyMapAppearance();
  canonicalTileRangeKey='';
  syncOverlayTiles();
  return layer;
}
function ensureLowDetailLayer(){
  const existing=countryAreaLayers.find(layer=>layer.id===lowDetailLayerId);
  if (existing) return Promise.resolve(existing);
  if (lowDetailLoadPromise) return lowDetailLoadPromise;
  lowDetailLoadPromise=fetch(lowDetailAssetUrl)
    .then(response=>{
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return response.text();
    })
    .then(sourceText=>importCountryAreaLayer(sourceText,lowDetailLayerId))
    .catch(error=>{
      lowDetailLoadFailed=true;
      console.warn(`${baseDetailKey} map layer could not be loaded.`,error);
      return null;
    });
  return lowDetailLoadPromise;
}
function hasHighDetailLayer(){
  return !useMobile110m
    && countryAreaLayers.some(layer=>layer.id==='countryAreas10m');
}
function loadHighDetailSource(){
  return new Promise((resolve,reject)=>{
    const script=document.createElement('script');
    script.src=highDetailAssetUrl;
    script.async=true;
    script.onload=()=>{
      const sourceText=window.__PQP_COUNTRY_AREAS_10M__;
      delete window.__PQP_COUNTRY_AREAS_10M__;
      script.remove();
      if (typeof sourceText!=='string'){
        reject(new Error('Invalid 10m map asset'));
        return;
      }
      resolve(sourceText);
    };
    script.onerror=()=>{
      script.remove();
      reject(new Error('10m map asset could not be loaded'));
    };
    document.head.appendChild(script);
  });
}
function ensureHighDetailLayer(){
  if (useMobile110m) return Promise.resolve(null);
  if (hasHighDetailLayer()) {
    return Promise.resolve(
      countryAreaLayers.find(layer=>layer.id==='countryAreas10m')
    );
  }
  if (highDetailLoadPromise) return highDetailLoadPromise;
  highDetailLoadPromise=loadHighDetailSource()
    .then(sourceText=>importCountryAreaLayer(sourceText,'countryAreas10m'))
    .catch(error=>{
      highDetailLoadFailed=true;
      console.warn('10m map layer could not be loaded; keeping 50m.',error);
      syncOverlayTiles();
      return null;
  });
  return highDetailLoadPromise;
}
function topologyFeatureCollection(topology,objectName){
  const object=topology.objects[objectName];
  if (!object || !Array.isArray(object.geometries)){
    throw new Error(`Missing ${objectName} topology`);
  }
  const scale=topology.transform?.scale || [1,1];
  const translate=topology.transform?.translate || [0,0];
  const decodedArcCache=new Map();
  function decodeArc(arcIndex){
    const reversed=arcIndex<0;
    const index=reversed ? ~arcIndex : arcIndex;
    let points=decodedArcCache.get(index);
    if (!points){
      let x=0,y=0;
      points=topology.arcs[index].map(delta=>{
        x+=delta[0];
        y+=delta[1];
        return [
          x*scale[0]+translate[0],
          y*scale[1]+translate[1]
        ];
      });
      decodedArcCache.set(index,points);
    }
    return reversed ? points.slice().reverse() : points;
  }
  function stitch(arcIndexes){
    const coordinates=[];
    for (const arcIndex of arcIndexes){
      const arc=decodeArc(arcIndex);
      coordinates.push(...(coordinates.length ? arc.slice(1) : arc));
    }
    return coordinates;
  }
  function normalizePolygonWinding(rings){
    const polygon={type:'Polygon',coordinates:rings};
    return d3.geoArea(polygon)>2*Math.PI
      ? rings.map(ring=>ring.slice().reverse())
      : rings;
  }
  function geometryCoordinates(geometry){
    if (geometry.type==='Polygon'){
      return normalizePolygonWinding(geometry.arcs.map(stitch));
    }
    if (geometry.type==='MultiPolygon'){
      return geometry.arcs.map(polygon=>
        normalizePolygonWinding(polygon.map(stitch))
      );
    }
    throw new Error(`Unsupported topology geometry: ${geometry.type}`);
  }
  return {
    type:'FeatureCollection',
    features:object.geometries.map(geometry=>({
      type:'Feature',
      id:geometry.id,
      properties:geometry.properties || {},
      geometry:{
        type:geometry.type,
        coordinates:geometryCoordinates(geometry)
      }
    }))
  };
}
function prepareRotatedDetailData(featureCollection){
  const detailAntarctica=featureCollection.features.find(
    feature=>feature.properties.code==='ATA'
  );
  if (!detailAntarctica) throw new Error('Missing 10m Antarctica geometry');
  const nonAntarcticaData={
    type:'FeatureCollection',
    features:featureCollection.features.filter(
      feature=>feature!==detailAntarctica
    )
  };
  const polygons=detailAntarctica.geometry.type==='Polygon'
    ? [detailAntarctica.geometry.coordinates]
    : detailAntarctica.geometry.coordinates;
  let mainIndex=0;
  for (let i=1;i<polygons.length;i++){
    if (polygons[i][0].length>polygons[mainIndex][0].length) mainIndex=i;
  }
  rotatedHighDetailCountriesGroup.replaceChildren();
  rotatedHighDetailCountryBordersGroup.replaceChildren();
  const borderPaths=[];
  const paths=nonAntarcticaData.features.map((feature,index)=>{
    const path=createSvgElement('path',{class:'rotated-country'});
    path.dataset.code=feature.properties.code || `__10m_${index}`;
    path.dataset.country=feature.properties.name;
    path.setAttribute('aria-label',feature.properties.name);
    rotatedHighDetailCountriesGroup.appendChild(path);
    const borderPath=createSvgElement('path',{class:'rotated-country-border'});
    rotatedHighDetailCountryBordersGroup.appendChild(borderPath);
    borderPaths.push(borderPath);
    registerHoverPath(path);
    return path;
  });
  return {
    key:'10m',
    antarcticaFeature:detailAntarctica,
    nonAntarcticaData,
    antarcticaMainCoast:polygons[mainIndex][0],
    antarcticaIslandData:{
      type:'Feature',
      properties:detailAntarctica.properties,
      geometry:{
        type:'MultiPolygon',
        coordinates:polygons.filter((_,index)=>index!==mainIndex)
      }
    },
    antarcticaCoastlineLines:polygons
      .flatMap(polygon=>polygon)
      .flatMap(splitAntarcticaCoastline),
    group:rotatedHighDetailCountriesGroup,
    borderGroup:rotatedHighDetailCountryBordersGroup,
    paths,
    borderPaths
  };
}
function ensureRotatedHighDetailData(){
  if (useMobile110m) return Promise.resolve(null);
  if (rotatedHighDetailData) return Promise.resolve(rotatedHighDetailData);
  if (rotatedHighDetailLoadPromise) return rotatedHighDetailLoadPromise;
  rotatedHighDetailLoadPromise=fetch(rotatedHighDetailAssetUrl)
    .then(response=>{
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return response.json();
    })
    .then(topology=>{
      rotatedHighDetailData=prepareRotatedDetailData(
        topologyFeatureCollection(topology,'countries')
      );
      applyMapAppearance();
      if (!isUnrotatedOrientation() && needsHighDetail()
        && rotatedRenderedDetail!=='preview'){
        updateRotatedVector(false);
      }
      return rotatedHighDetailData;
    })
    .catch(error=>{
      rotatedHighDetailLoadFailed=true;
      console.warn(
        'Rotated 10m map data could not be loaded; keeping 50m.',
        error
      );
      return null;
    });
  return rotatedHighDetailLoadPromise;
}
function syncOverlayTiles(){
  const unrotated = isUnrotatedOrientation();
  if (!countryAreaLayers.some(layer=>layer.id===lowDetailLayerId)
    && !lowDetailLoadFailed){
    ensureLowDetailLayer();
  }
  // Keep one vector master for each detail level and recycle only the visible
  // <use> instances. This makes panning unbounded without growing the DOM.
  for (const layer of countryAreaLayers){
    // Detail visibility belongs to the tile instance, not the referenced
    // master. Hiding a master can blank every <use> shadow tree in some SVG
    // engines when the zoom threshold changes.
    layer.classList.remove('detail-110m','detail-50m','detail-10m');
    if (layer.parentNode!==mapDefs) mapDefs.appendChild(layer);
  }
  for (const label of [cityLabelLayer,countryLabelLayer,mirroredCityLabelLayer,mirroredCountryLabelLayer]){
    if (label.parentNode!==mapDefs) mapDefs.appendChild(label);
  }
  const range=visibleTileRange();
  const wantsHighDetail=needsHighDetail();
  const includeLabels=view.scale>=0.75;
  const highDetailReady=hasHighDetailLayer();
  if (unrotated && wantsHighDetail && !highDetailReady && !highDetailLoadFailed){
    ensureHighDetailLayer();
  }
  if (!unrotated && wantsHighDetail && !rotatedHighDetailData
    && !rotatedHighDetailLoadFailed){
    ensureRotatedHighDetailData();
  }
  const targetRotatedDetail=wantsHighDetail && rotatedHighDetailData
    ? '10m'
    : baseDetailKey;
  if (!unrotated && rotatedRenderedDetail!=='preview'
    && rotatedRenderedDetail!==targetRotatedDetail){
    updateRotatedVector(false);
  }
  const detail=wantsHighDetail && highDetailReady ? '10m' : baseDetailKey;
  const rangeKey=[
    range.minX,range.maxX,range.minY,range.maxY,detail,
    includeLabels ? 1 : 0,
    toggleTissot.checked ? 1 : 0,
    togglePoles.checked ? 1 : 0
  ].join(':');
  if (rangeKey!==canonicalTileRangeKey){
    canonicalTileRangeKey=rangeKey;
    let markup='';
    let guideMarkup='';
    let rotatedTopMarkup='';
    let labelMarkup='';
    for (let ty=range.minY; ty<=range.maxY; ty++){
      for (let tx=range.minX; tx<=range.maxX; tx++){
        const odd=(tx+ty)&1;
        const labelTransform=`translate(${tx*900} ${ty*900})`;
        const tileTransform=infiniteTileTransform(tx,ty);
        markup += `<g transform="${tileTransform}">`
          + `<use class="canonical-country-tile" href="#countryAreas${detail}"></use>`
          + '<use class="vector-grid" href="#vectorGrid15" clip-path="url(#tileContentClip)"></use>';
        if (toggleTissot.checked){
          markup += '<use class="canonical-tissot" href="#canonicalTissot"></use>';
        }
        markup += '</g>';
        guideMarkup += `<use class="vector-guide" href="#canonicalGuides" transform="${tileTransform}"></use>`;
        rotatedTopMarkup += `<g class="rotated-top-tile" transform="${tileTransform}">`
          + '<use class="rotated-antarctica-border" href="#rotatedAntarcticaBorderSource"></use>'
          + '<use class="rotated-guide" href="#rotatedGuideSource"></use>'
          + '</g>';
        if (togglePoles.checked){
          labelMarkup += `<use class="canonical-poles" href="#canonicalPoleMarkers" transform="${labelTransform}"></use>`;
        }
        if (includeLabels){
          labelMarkup += `<use class="map-labels" href="#overlayCityLabels${odd ? 'Mirrored' : ''}" transform="${labelTransform}"></use>`
            + `<use class="map-labels" href="#overlayCountryLabels${odd ? 'Mirrored' : ''}" transform="${labelTransform}"></use>`;
        }
      }
    }
    // Draw each infinite seam once, preventing doubled or blurred borders.
    const x0=range.minX*900;
    const x1=(range.maxX+1)*900;
    const y0=range.minY*900;
    const y1=(range.maxY+1)*900;
    let framePath='';
    for (let tx=range.minX; tx<=range.maxX+1; tx++){
      framePath+=`M${tx*900},${y0}V${y1}`;
    }
    for (let ty=range.minY; ty<=range.maxY+1; ty++){
      framePath+=`M${x0},${ty*900}H${x1}`;
    }
    markup += `<path class="vector-frame" d="${framePath}"></path>`
      + guideMarkup
      + rotatedTopMarkup
      + labelMarkup;
    overlayTiles.innerHTML=markup;
  }
  if (!unrotated) syncRotatedTileUses();
  mapOverlay.classList.toggle('borders-off', !toggleBorders.checked);
  mapOverlay.classList.toggle('land-off', !toggleLand.checked);
  mapOverlay.classList.toggle('labels-off', !toggleLabels.checked);
  mapOverlay.classList.toggle('grid-off', !toggleGrid.checked);
  mapOverlay.classList.toggle('frame-off', toggleFrame?.checked===false);
  mapOverlay.classList.toggle('guides-off', !toggleEq.checked);
  // Mirror toggle state onto referenced SVG nodes for repeated <use> tiles.
  applyMapAppearance();
  rotatedGridPath.style.display=toggleGrid.checked ? 'inline' : 'none';
  rotatedGuidePath.style.display=toggleEq.checked ? 'inline' : 'none';
  canonicalTissotPath.style.display=toggleTissot.checked && unrotated
    ? 'inline'
    : 'none';
  rotatedTissotPath.style.display=toggleTissot.checked && !unrotated
    ? 'inline'
    : 'none';
  canonicalPoleMarkers.style.display=togglePoles.checked && unrotated
    ? 'inline'
    : 'none';
  rotatedPoleMarkers.style.display=togglePoles.checked && !unrotated
    ? 'inline'
    : 'none';
  mapOverlay.classList.toggle('orientation-off', !unrotated);
  if (!unrotated || !toggleLabels.checked) showCountryName('');
}

syncAngles();
updateRotatedVector(false);
applyView();
