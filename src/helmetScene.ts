// Coordinates are in the original art's 1100 × 458 composition.
// A shallow, textured helmet shell rotates about the collar in 3D.
// Kept separate from the still so no animation runtime blocks the form.
const outline = [
  [653, 34],
  [684, 8],
  [711, -1],
  [832, -1],
  [864, 15],
  [888, 44],
  [908, 76],
  [921, 117],
  [922, 143],
  [916, 160],
  [902, 161],
  [908, 189],
  [900, 214],
  [889, 229],
  [847, 262],
  // Follow the fabric all the way into the collar. A straight segment
  // between the chin and visor used to pick up a triangle of the backdrop.
  [767, 319],
  [739, 321],
  [720, 318],
  [711, 312],
  [705, 304],
  [698.8, 292],
  [690, 278],
  [684, 267],
  [677, 252],
  [672, 242],
  [669, 236],
  [668, 231],
  [661, 228],
  [655, 222],
  [648, 212],
  [640, 198],
  [635, 187],
  [631.8, 183],
  [633, 181],
  [641, 178],
  [637, 174],
  [620, 172],
  [615, 169],
  [615, 123],
  [609, 107],
  [623, 71],
  [638, 51],
];

function geometry() {
  const vertices: number[] = [];
  // Sample the outline with extra vertices along long edges. The three
  // convex surfaces share an anchored seam around the neck and temples.
  const rim = outline.flatMap(([x, y], i) => {
    const [u, v] = outline[(i + 1) % outline.length];
    const n = Math.ceil(Math.hypot(u - x, v - y) / 9);
    return Array.from({ length: n }, (_, j) => [
      x + ((u - x) * j) / n,
      y + ((v - y) * j) / n,
    ]);
  });
  const rings = 28;
  const vertex = (i: number, k: number) => {
    const [u, v] = rim[i % rim.length],
      angle = (k * Math.PI) / (rings * 2);
    const x = 761 + (u - 761) * Math.sin(angle),
      y = 149 + (v - 149) * Math.sin(angle);
    const dome = (x0: number, y0: number, w: number, h: number) => {
      const r = (x - x0) ** 2 / (w * w) + (y - y0) ** 2 / (h * h);
      return Math.max(0, 1 - r) ** 2;
    };
    const visor = dome(700, 182 - (x - 700) * 0.29, 104, 51);
    const cup = dome(853, 168, 66, 81);
    const brow = dome(744, 94 - (x - 744) * 0.28, 164, 51);
    const z =
      93 * Math.cos(angle) +
      Math.min(1, (1 - k / rings) * 6) * (19 * visor + 27 * cup + 12 * brow);
    vertices.push(x, y, z);
  };
  for (let k = 0; k < rings; k++)
    for (let i = 0; i < rim.length; i++) {
      vertex(i, k);
      vertex(i + 1, k);
      vertex(i, k + 1);
      vertex(i + 1, k);
      vertex(i + 1, k + 1);
      vertex(i, k + 1);
    }
  // Two triangles for the backdrop, outside the depth range of the portrait.
  for (const i of [0, 1, 2, 2, 1, 3])
    vertices.push((i & 1) * 1100, (i >> 1) * 458, -1);
  return new Float32Array(vertices);
}
// Interior edge of the glass, inset from the nose bridge and the metal rim.
// Both renderers sample this contour in the visor's own texture space.
const glassPath =
  "M1143 326 Q1167 326 1192 317 Q1255 289 1326 270 L1343 314 Q1294 352 1248 377 Q1239 381 1195 348 Q1176 339 1168 355 L1168 371 Q1150 351 1143 326 Z";
function glass() {
  const mask = document.createElement("canvas");
  mask.width = 256;
  mask.height = 160;
  const c = mask.getContext("2d")!;
  c.translate(-1110, -240);
  c.fillStyle = "white";
  c.fill(new Path2D(glassPath));
  return mask;
}
const vertexShader = `
attribute vec3 p;
uniform float time;
varying vec2 uv;
varying float head;
varying float motion;
varying vec3 normal;

void main(){
 vec3 point=p;
 head=step(0.,p.z);
 uv=p.xy/vec2(1100.,458.);
 normal=vec3(0.,0.,1.);
 float breath=sin(time*1.31+.25*sin(time*.48))+.12*sin(time*2.62);
 float push=.014*(.5-.5*cos(.61*time))+.004*sin(time*.86);
 // Use the same piecewise affine projection as the two background
 // triangles. Shared pixels at the collar must agree even during a zoom.
 vec2 torso=p.xy;
 torso.y-=.004*breath*458.*max(0.,uv.x+uv.y-1.);
 float turnWeight=0.;
 if(head>0.){
  // Asymmetric holds and a delayed return around the neck pivot.
  float beat=mod(time,17.8);

  float turnLeft=smoothstep(1.35,2.46,beat)-smoothstep(4.15,6.4,beat);
  float turnBack=smoothstep(9.27,10.69,beat)-smoothstep(13.9,15.5,beat);
  float settle=smoothstep(1.58,2.38,beat)-smoothstep(2.52,3.78,beat);
  float yaw=.080*turnLeft-.068*turnBack+.014*sin(time*.83)+.006*breath;
  float nod=.014*breath+.029*settle-.019*turnBack+.006*sin(time*1.84);
  float lean=.007*breath-.016*turnLeft+.011*turnBack;
  mat3 turn=mat3(cos(yaw),0.,-sin(yaw),0.,1.,0.,sin(yaw),0.,cos(yaw))
           *mat3(1.,0.,0.,0.,cos(nod),sin(nod),0.,-sin(nod),cos(nod));
  vec3 shell=normalize((p-vec3(761.,149.,0.))/vec3(154.,170.,92.));
  vec2 cup=(p.xy-vec2(853.,168.))/vec2(54.,71.);
  vec2 glass=(p.xy-vec2(700.,182.-(p.x-700.)*.29))/vec2(102.,46.);
  vec3 shaped=mix(shell,normalize(vec3(cup,.63)),1.-smoothstep(.58,1.1,length(cup)));
  shaped=mix(shaped,normalize(vec3(glass.x*.81-.31,glass.y*.48,.79)),1.-smoothstep(.42,1.,length(glass)));
  normal=turn*shaped;
  vec3 neck=vec3(799.,284.,0.);
  point=neck+turn*(p-neck);
  point.xy=neck.xy+mat2(cos(lean),sin(lean),-sin(lean),cos(lean))*(point.xy-neck.xy);
  point.y-=1.55*breath;
  vec2 origin=vec2(761.,149.);
  // Reproject from the rest camera. The source texture remains fixed on
  // the mesh and the near surface moves farther than the silhouette.
  point.xy=origin+(point.xy-origin)*1.024*(1650.-p.z)/(1650.-point.z);
  // Blend out before the bright stitch meets the chin. Keep both
  // perspective and breathing locked to the coat across that junction.
  float seam=311.-41.*(1.-smoothstep(712.,754.,p.x))-54.*smoothstep(771.,857.,p.x);
  turnWeight=1.-smoothstep(seam-45.,seam,p.y);
 }
 motion=turnWeight;
 point.xy=mix(torso,point.xy,turnWeight);
 point.xy=vec2(770.,182.)+(point.xy-vec2(770.,182.))*(1.008+push*(.76+.24*turnWeight));
 gl_Position=vec4(point.xy/vec2(550.,-229.)+vec2(-1.,1.),0.,1.);
}`;
const fragmentShader = `
precision highp float;
uniform float time;
uniform sampler2D photo;
uniform sampler2D visor;
varying vec2 uv;
varying float head;
varying float motion;
varying vec3 normal;

float hash(vec2 p) {
 vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));
 q+=dot(q,q.yzx+33.33);
 return fract((q.x+q.y)*q.z);
}
float noise(vec2 p) {
 vec2 a=floor(p),u=fract(p);
 u=u*u*(3.-2.*u);
 return mix(mix(hash(a),hash(a+vec2(1,0)),u.x),
            mix(hash(a+vec2(0,1)),hash(a+vec2(1,1)),u.x),u.y);
}
void main(){
 vec3 col=texture2D(photo,uv).rgb;
 vec2 p=uv*vec2(1100.,458.);
 if(head>.5){
  // The collar is already rendered on the lower layer. Shade the
  // turning shell only, leaving the contact point in a single pass.
  if(motion<=0.) discard;
  vec3 n=normalize(normal);
  vec2 lens=uv*vec2(1942.,809.)-vec2(1110.,240.);
  float glass=texture2D(visor,lens/vec2(256.,160.)).a;
  vec3 reflected=reflect(vec3(0.,0.,-1.),n);
  float sweep=112.+89.*sin(time*.71-.51)+14.*sin(time*1.42-1.02)-86.*reflected.x;
  float glint=lens.x+.22*(lens.y-68.)+.0017*pow(abs(lens.y-64.),2.)-sweep-44.*n.x;
  float strobe=.46+.18*cos(time*1.42);
  float light=exp(-glint*glint*.0012)+.86*exp(-.085*glint*glint)+.4*exp(-.026*(glint+17.)*(glint+17.));
  col+=glass*strobe*light*vec3(.31,.133,.086)*smoothstep(30.,58.,lens.y)*(1.-smoothstep(81.,148.,lens.y));
  float sheen=pow(max(0.,dot(reflected,normalize(vec3(-.41,-.22,.88)))),18.);
  col+=glass*vec3(.092,.113,.14)*sheen;
  float rim=pow(max(0.,dot(n,normalize(vec3(.92,-.39,.15)))),7.);
  float roll=dot(n,normalize(vec3(-.53+.19*sin(time*.79),-.65,.52)));
  float metal=smoothstep(.015,.36,col.g);
  // A broad, slow reflection on the curved shell and the visor edge.
  vec3 softbox=normalize(vec3(-.60+.19*sin(time*.45),-.57,.67));
  float highlight=pow(max(0.,dot(reflected,softbox)),28.);
  col+=motion*(vec3(.12,.155,.19)*highlight*max(metal*.72,glass)+
       vec3(.165,.025,.012)*rim*(.86+.44*sin(time*.71))+
       vec3(.18,.21,.24)*pow(max(0.,roll),19.)*metal*(.72+.28*cos(time*1.3)));

 }else if(uv.x>.32){
  // Behind the bridge, the plate still contains the original bright rim.
  // Extend the adjacent backdrop into this small disocclusion zone.
  if(abs(p.x-634.)<19. && abs(p.y-182.)<10.){
   float bridge=1.-smoothstep(8.,15.,length((p-vec2(634.,182.))*vec2(.82,1.6)));
   col=mix(col,texture2D(photo,uv-vec2(16./1100.,0.)).rgb,bridge);
  }
  float mask=(1.-smoothstep(218.,350.,p.y))*smoothstep(936.,1024.,p.x);
  mask+=smoothstep(351.,500.,p.x)*(1.-smoothstep(552.,713.,p.x));
  vec2 q=p*.012+time*vec2(-.118,.234);
  float drift=noise(q+vec2(time*.065,0.));
  float curl=noise(q*2.4+drift*2.+vec2(0.,time*.096));
  float mist=smoothstep(.31,.84,drift*.54+curl*.32+.14*noise(6.*q+curl));
  col+=mask*mist*vec3(.167,.034,.026);
  vec2 s=(p+time*vec2(-26.,32.))/78.;
  vec2 cell=floor(s);
  vec2 v=(fract(s)-.5)*78.;
  v+=19.*(vec2(hash(cell),hash(cell+.23))-.5);
  v.x+=sin(time+cell.y)*5.;
  v=mat2(.8,.6,-.6,.8)*v;
  col+=mask*vec3(.8,.19,.049)*exp(-v.x*v.x*.038-v.y*v.y*.85)*smoothstep(.46,.91,hash(cell+11.))*abs(sin(time*1.3+cell.x));
  col.r*=1.+.085*mask*sin(.85*time+uv.y*4.);
 }
 gl_FragColor=vec4(col,1.);
}`;

export function renderPortrait(
  canvas: HTMLCanvasElement,
  source: HTMLImageElement,
) {
  const gl = canvas.getContext("webgl", {
    alpha: false,
    antialias: true,
    depth: false,
    powerPreference: "low-power",
    failIfMajorPerformanceCaveat: true,
  });
  if (!gl) return lightingOnly(canvas, source);
  const program = gl.createProgram(),
    texture = gl.createTexture(),
    mask = gl.createTexture(),
    buffer = gl.createBuffer();
  const dispose = () => {
    gl.deleteTexture(texture);
    gl.deleteTexture(mask);
    gl.deleteBuffer(buffer);
    gl.deleteProgram(program);
  };
  if (!program || !texture || !mask || !buffer) {
    dispose();
    return;
  }
  try {
    for (const [type, src] of [
      [gl.VERTEX_SHADER, vertexShader],
      [gl.FRAGMENT_SHADER, fragmentShader],
    ] as const) {
      const s = gl.createShader(type);
      if (!s) {
        dispose();
        return;
      }
      gl.shaderSource(s, src);
      gl.compileShader(s);
      gl.attachShader(program, s);
      gl.deleteShader(s);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      dispose();
      return;
    }
    gl.useProgram(program);
    const mesh = geometry(),
      count = mesh.length / 3 - 6;
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, mesh, gl.STATIC_DRAW);
    const pos = gl.getAttribLocation(program, "p");
    gl.enableVertexAttribArray(pos);
    gl.vertexAttribPointer(pos, 3, gl.FLOAT, false, 0, 0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
      gl.texParameteri(gl.TEXTURE_2D, side, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, mask);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
      gl.texParameteri(gl.TEXTURE_2D, side, gl.CLAMP_TO_EDGE);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      glass(),
    );
    gl.uniform1i(gl.getUniformLocation(program, "visor"), 1);
    if (gl.getError() !== gl.NO_ERROR) {
      dispose();
      return;
    }
    const time = gl.getUniformLocation(program, "time");
    const draw = (seconds: number) => {
      gl.uniform1f(time, seconds);
      gl.drawArrays(gl.TRIANGLES, count, 6);
      gl.drawArrays(gl.TRIANGLES, 0, count);
    };
    draw(0);
    return { draw, dispose };
  } catch {
    dispose();
    return;
  }
}

// No software 3D emulation on devices without accelerated WebGL.
// Draw light on the original plate at a reduced rate and keep the subject still.
function lightingOnly(canvas: HTMLCanvasElement, source: HTMLImageElement) {
  const c = canvas.getContext("2d", { alpha: false });
  if (!c) return;
  let frame = -1;
  const draw = (t: number) => {
    if (Math.floor(t * 18) === frame) return;
    frame = Math.floor(t * 18);
    c.setTransform(canvas.width / 1100, 0, 0, canvas.height / 458, 0, 0);
    c.drawImage(source, 0, 0, 1100, 458);
    c.save();
    c.globalCompositeOperation = "screen";
    for (let i = 0; i < 7; i++) {
      const x = (i % 2 ? 1030 : 496) + 47 * Math.sin(0.47 * t + i * 2.3);
      const y = 180 + 100 * Math.cos(0.26 * t + i * 3.1);
      const mist = c.createRadialGradient(
        x,
        y,
        0,
        x,
        y,
        106 + 34 * Math.sin(i + t * 0.3),
      );
      mist.addColorStop(0, "#ff483720");
      mist.addColorStop(1, "#bd141100");
      c.fillStyle = mist;
      c.fillRect(x - 140, y - 140, 280, 280);
    }
    for (let i = 0; i < 13; i++) {
      const x = (i % 2 ? 967 : 461) + 63 * Math.sin(i * 7 + t * 0.54),
        y = 370 - ((t * 25 + i * 71) % 350);
      c.globalAlpha = 0.64 * Math.sin(i + t) ** 2;
      c.strokeStyle = "#f95128";
      c.lineWidth = 1;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + 5, y - 4);
      c.stroke();
    }
    c.globalAlpha = 1;
    c.scale(1100 / 1942, 458 / 809);
    c.clip(new Path2D(glassPath));
    const x =
      1234 + 124 * Math.sin(t * 0.92 - 0.45) + 21 * Math.sin(t * 1.84 - 0.9);
    const g = c.createLinearGradient(x - 44, 309, x + 44, 326);
    for (const [pos, color] of [
      [0, "#fc503100"],
      [0.28, "#f7492823"],
      [0.32, "#ffa2654d"],
      [0.37, "#d5482629"],
      [0.46, "#ed612a52"],
      [0.5, "#ffb38485"],
      [0.55, "#fc654054"],
      [1, "#f5503400"],
    ] as const)
      g.addColorStop(pos, color);
    c.fillStyle = g;
    c.fillRect(1120, 250, 246, 150);
    c.restore();
  };
  draw(0);
  return { draw, dispose() {} };
}
