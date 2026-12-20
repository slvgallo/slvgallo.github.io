/* ======================================================================
   Peirce Quincuncial Projection — exact inverse (square→sphere) mapping.

   Fong & Vogel, "Warping Peirce Quincuncial Panoramas",
   arXiv:1011.3189, Appendix B:
     w = cn( K(1/2)·(x - 1 + iy), k=1/√2 )
     λ = atan2(Re w, Im w),   φ_FV = 2·atan(|w|) − π/2

   Appendix B uses the south-pole-centred imaging convention. Peirce's
   original normal aspect and Snyder & Voxland (USGS PP 1453, pp.190–191)
   place the north pole at the centre, so this implementation uses
     φ = −φ_FV = π/2 − 2·atan(|w|).

   Canonical display landmarks (screen y increases downward):
     centre = North Pole; four corners = South Pole
     Equator = |x|+|y|=1 (diamond through all four side midpoints)
     λ=0 = centre→bottom midpoint, then the complete bottom edge
     λ=90°E/right edge; λ=180°/top edge; λ=90°W/left edge.

   The complex Jacobi elliptic function evaluation (ellipticJ / ellipticJi)
   is ported from the reference open-source implementation in
   d3-geo-projection (elliptic.js), based on the AGM / descending Landen
   transformation (Abramowitz & Stegun §16-17).
   ====================================================================== */

const EPS = 1e-9;
const PI = Math.PI, HALF_PI = PI/2, QUARTER_PI = PI/4;

function asinC(x){ return x>1?HALF_PI : x<-1?-HALF_PI : Math.asin(x); }
function tanh(x){ x = Math.exp(2*x); return (x-1)/(x+1); }
function sinh(x){ return (Math.exp(x)-Math.exp(-x))/2; }
function cosh(x){ return (Math.exp(x)+Math.exp(-x))/2; }

// Returns [sn, cn, dn, ph](u|m)
function ellipticJ(u, m){
  let ai,b,phi,t,twon;
  if (m < 1e-6){
    t = Math.sin(u); b = Math.cos(u);
    ai = m*(u - t*b)/4;
    return [t-ai*b, b+ai*t, 1-m*t*t/2, u-ai];
  }
  if (m >= 1-1e-6){
    ai = (1-m)/4; b = cosh(u); t = tanh(u);
    phi = 1/b; twon = b*sinh(u);
    return [t+ai*(twon-u)/(b*b), phi-ai*t*phi*(twon-u), phi+ai*t*phi*(twon+u), 2*Math.atan(Math.exp(u))-HALF_PI+ai*(twon-u)/b];
  }
  const a=[1,0,0,0,0,0,0,0,0], c=[Math.sqrt(m),0,0,0,0,0,0,0,0];
  let i=0;
  b = Math.sqrt(1-m);
  twon = 1;
  while (Math.abs(c[i]/a[i]) > 1e-6 && i < 8){
    ai = a[i++];
    c[i] = (ai-b)/2;
    a[i] = (ai+b)/2;
    b = Math.sqrt(ai*b);
    twon *= 2;
  }
  phi = twon*a[i]*u;
  let bb;
  do{
    t = c[i]*Math.sin(bb=phi)/a[i];
    phi = (asinC(t)+phi)/2;
  } while(--i);
  return [Math.sin(phi), t=Math.cos(phi), t/Math.cos(phi-bb), phi];
}

// Returns [sn, cn, dn](u + iv | m) as complex [re, im] pairs
function ellipticJi(u, v, m){
  let a,b,c;
  if (!u){
    b = ellipticJ(v, 1-m);
    return [[0, b[0]/b[1]], [1/b[1], 0], [b[2]/b[1], 0]];
  }
  a = ellipticJ(u, m);
  if (!v) return [[a[0],0],[a[1],0],[a[2],0]];
  b = ellipticJ(v, 1-m);
  c = b[1]*b[1] + m*a[0]*a[0]*b[0]*b[0];
  return [
    [a[0]*b[2]/c, a[1]*a[2]*b[0]*b[1]/c],
    [a[1]*b[1]/c, -a[0]*a[2]*b[0]*b[2]/c],
    [a[2]*b[1]*b[2]/c, -m*a[0]*a[1]*b[0]/c]
  ];
}

// Complete elliptic integral of the first kind F(pi/2 | m)
function ellipticF(phi, m){
  if (!m) return phi;
  if (m === 1) return Math.log(Math.tan(phi/2 + QUARTER_PI));
  let a=1, b=Math.sqrt(1-m), c=Math.sqrt(m), i=0;
  // Ke controls which great circles land exactly on the square boundary;
  // retain near-double-precision agreement with the Appendix B constant.
  for (; Math.abs(c) > 1e-12; i++){
    if (phi % PI){
      let dPhi = Math.atan(b*Math.tan(phi)/a);
      if (dPhi < 0) dPhi += PI;
      phi += dPhi + (~~(phi/PI))*PI;
    } else {
      phi += phi;
    }
    c = (a+b)/2;
    b = Math.sqrt(a*b);
    c = ((a=c) - b)/2;
  }
  return phi/(Math.pow(2,i)*a);
}

const M = 0.5; // parameter m = k^2 = 1/2  (k = 1/sqrt2)
const Ke = ellipticF(HALF_PI, M);

// Complex incomplete elliptic integral F(phi+i*psi | m), used by the
// analytic sphere→square direction of the Guyou/Peirce construction.
function ellipticFi(phi, psi, m){
  const r = Math.abs(phi), i = Math.abs(psi), sinhPsi = sinh(i);
  if (r){
    const cscPhi = 1/Math.sin(r);
    const cotPhi2 = 1/(Math.tan(r)*Math.tan(r));
    const b = -(cotPhi2 + m*sinhPsi*sinhPsi*cscPhi*cscPhi - 1 + m);
    const c = (m-1)*cotPhi2;
    const cotLambda2 = (-b + Math.sqrt(b*b-4*c))/2;
    return [
      ellipticF(Math.atan(1/Math.sqrt(cotLambda2)),m)*Math.sign(phi),
      ellipticF(Math.atan(Math.sqrt((cotLambda2/cotPhi2-1)/m)),1-m)*Math.sign(psi)
    ];
  }
  return [0,ellipticF(Math.atan(sinhPsi),1-m)*Math.sign(psi)];
}

function guyouComplexAtan(x,y){
  const x2=x*x, y1=y+1, t=1-x2-y*y;
  return [
    .5*((x>=0 ? HALF_PI : -HALF_PI)-Math.atan2(t,2*x)),
    -.25*Math.log(t*t+4*x2)+.5*Math.log(y1*y1+x2)
  ];
}

const GUYOU_KP = (Math.SQRT2-1)/(Math.SQRT2+1);
const GUYOU_M = 1-GUYOU_KP*GUYOU_KP;
const GUYOU_K = ellipticF(HALF_PI,GUYOU_M);

function guyouRawForward(lambda,phi){
  const psi = Math.log(Math.tan(QUARTER_PI+Math.abs(phi)/2));
  const r = Math.exp(psi)/Math.sqrt(GUYOU_KP);
  const at = guyouComplexAtan(r*Math.cos(lambda),-r*Math.sin(lambda));
  const t = ellipticFi(at[0],at[1],GUYOU_M);
  return [-t[1],(phi>=0 ? 1 : -1)*(.5*GUYOU_K-t[0])];
}

const GUYOU_DX = guyouRawForward(HALF_PI,0)[0]-guyouRawForward(-HALF_PI,0)[0];
const PEIRCE_D = GUYOU_DX*Math.SQRT1_2;
const peirceNormalAspect = makeRotator(-90,-90,45);

function peirceQuincuncialRaw(lambda,phi){
  const inside = Math.abs(lambda)<HALF_PI;
  const p = guyouRawForward(
    inside ? lambda : lambda>0 ? lambda-PI : lambda+PI,
    phi
  );
  let x=(p[0]-p[1])*Math.SQRT1_2;
  let y=(p[0]+p[1])*Math.SQRT1_2;
  if (inside) return [x,y];
  const s = (x>0)!==(y>0) ? -1 : 1;
  return [
    s*x-Math.sign(y)*PEIRCE_D,
    s*y-Math.sign(x)*PEIRCE_D
  ];
}

// Forward mapping paired with squareToSphere below. The final swap/sign
// aligns the D3 Guyou convention with this page's x-right/y-down canonical
// square: lon 0° at the bottom, 90°E right, 180° top and 90°W left.
function sphereToSquare(lambda,phi){
  const normal = peirceNormalAspect(lambda,phi);
  const p = peirceQuincuncialRaw(normal[0],normal[1]);
  return [p[1]/PEIRCE_D,-p[0]/PEIRCE_D];
}

// Inverse mapping: square coords (sx,sy in [-1,1]) -> sphere (lambda, phi) radians
function squareToSphere(sx, sy){
  const u = Ke*(sx-1), v = Ke*sy;
  const w = ellipticJi(u, v, M)[1]; // cn(z, m)
  const re = w[0], im = w[1];
  const lambda = Math.atan2(re, im);
  const r = Math.hypot(re, im);
  // Snap the exact canonical loci. The complex cn formula has removable
  // numerical singularities at the four equatorial side midpoints and at
  // the poles, although the limiting spherical coordinates are exact.
  const onEquator = Math.abs(Math.abs(sx)+Math.abs(sy)-1) < 1e-12;
  const phi = onEquator ? 0
    : r < EPS ? HALF_PI
    : r > 1/EPS ? -HALF_PI
    : HALF_PI - 2*Math.atan(r);
  return [lambda, phi];
}

// d3-geo style spherical rotation, applied to an already-obtained sphere point
function makeRotator(deltaLambdaDeg, deltaPhiDeg, deltaGammaDeg){
  const dL = deltaLambdaDeg*PI/180, dP = deltaPhiDeg*PI/180, dG = deltaGammaDeg*PI/180;
  const cosDP=Math.cos(dP), sinDP=Math.sin(dP), cosDG=Math.cos(dG), sinDG=Math.sin(dG);
  return function(lambda, phi){
    lambda += dL;
    const cosPhi = Math.cos(phi),
          x = Math.cos(lambda)*cosPhi,
          y = Math.sin(lambda)*cosPhi,
          z = Math.sin(phi),
          k = z*cosDP + x*sinDP;
    return [
      Math.atan2(y*cosDG - k*sinDG, x*cosDP - z*sinDP),
      asinC(k*cosDG + y*sinDG)
    ];
  };
}

function makeInverseRotator(deltaLambdaDeg, deltaPhiDeg, deltaGammaDeg){
  const dL=deltaLambdaDeg*PI/180, dP=deltaPhiDeg*PI/180, dG=deltaGammaDeg*PI/180;
  const cosDP=Math.cos(dP), sinDP=Math.sin(dP), cosDG=Math.cos(dG), sinDG=Math.sin(dG);
  return function(lambda,phi){
    const cosPhi=Math.cos(phi);
    const x=Math.cos(lambda)*cosPhi;
    const y=Math.sin(lambda)*cosPhi;
    const z=Math.sin(phi);
    const k=z*cosDG-y*sinDG;
    return [
      Math.atan2(y*cosDG+z*sinDG,x*cosDP+k*sinDP)-dL,
      asinC(k*cosDP-x*sinDP)
    ];
  };
}

/* ---------------------------------------------------------------------- */
