// Heat haze: slow red smoke in ordered dots. It runs at the speed of the demo,
// so pulling the speed down slows the whole page. One small shader, drawn at
// half size, and only on a real graphics card.

const VERT = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
const FRAG = `precision highp float;
uniform vec2 size; uniform float t; uniform vec3 hand; uniform float loud;
float h(vec2 p){ p = fract(p * vec2(127.34, 311.7)); p += dot(p, p + 34.5); return fract(p.x * p.y); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*f*(f*(f*6.-15.)+10.); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
float smoke(vec2 p){ float v = 0., a = .54; mat2 m = mat2(1.6,1.2,-1.2,1.6); for (int i = 0; i < 4; i++) { v += a * n(p); p = m * p; a *= .48; } return v; }
float b2(vec2 a){ a = floor(a); return fract(a.x / 2. + a.y * a.y * .75); }
float bayer(vec2 a){ return b2(.25*a)*.0625 + b2(.5*a)*.25 + b2(a); }
void main(){
  vec2 u = gl_FragCoord.xy / size.y; float w = size.x / size.y;
  vec2 d = u - hand.xy; float near = exp(-dot(d, d) * 9.) * hand.z;
  u += d * near * .55;
  vec2 q = vec2(smoke(u * 1.7 + vec2(0., -t * .05)), smoke(u * 1.7 + vec2(4.7, t * .035)));
  float f = smoke(u * 1.5 + q * 1.9 + vec2(t * .018, -t * .075));
  float from = smoothstep(1.5, .1, distance(u, vec2(w * .84, 1.02)) / max(w * .62, .8));
  float low = smoothstep(.75, 0., distance(u, vec2(w * .04, -.12)));
  float v = pow(smoothstep(.3, .92, f), 1.5) * (from * 1.18 + low * .55) * (1. + loud * .5) + near * .1;
  float s = 5.; v = floor(v * s + bayer(gl_FragCoord.xy) * .94) / s;
  vec3 c = mix(vec3(.024,.012,.016), vec3(.36,.012,.03), smoothstep(0., .4, v)); c = mix(c, vec3(.84,.03,.06), smoothstep(.35, .85, v)); c = mix(c, vec3(1.,.42,.33), smoothstep(.85, 1.25, v));
  gl_FragColor = vec4(c, 1.);
}`;

const frame = () => new Promise((r) => requestAnimationFrame(r));

export async function backdrop(canvas) {
  const gl = canvas.getContext('webgl', { antialias: false, alpha: false, depth: false, powerPreference: 'low-power' });
  if (!gl) return null;
  await frame();
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const card = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  if (/swiftshader|llvmpipe|software|basic render/i.test(card)) return null;
  const prog = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    gl.attachShader(prog, s);
  }
  gl.linkProgram(prog);
  // Let the driver compile on its own thread. Asking for the result sooner
  // would freeze the page until it is done.
  const later = gl.getExtension('KHR_parallel_shader_compile');
  do await frame(); while (later && !gl.getProgramParameter(prog, later.COMPLETION_STATUS_KHR));
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const at = Object.fromEntries(['size', 't', 'hand', 'loud'].map((k) => [k, gl.getUniformLocation(prog, k)]));

  const now = { speed: 1, loud: 0, x: 0.5, y: 0.5, on: 0 };
  const to = { speed: 1, loud: 0, x: 0.5, y: 0.5, on: 0 };
  const fit = () => {
    canvas.width = Math.ceil(innerWidth / 2);
    canvas.height = Math.ceil(innerHeight / 2);
    gl.viewport(0, 0, canvas.width, canvas.height);
  };
  fit();
  addEventListener('resize', fit);
  addEventListener('pointermove', (e) => {
    to.x = e.clientX / innerHeight;
    to.y = 1 - e.clientY / innerHeight;
    to.on = e.pointerType === 'touch' ? 0 : 1;
  }, { passive: true });
  document.documentElement.addEventListener('pointerleave', () => (to.on = 0));

  let t = 40;
  let last = 0;
  const draw = (ms) => {
    const dt = Math.min(0.05, (ms - last) / 1000 || 0);
    last = ms;
    for (const [k, rate] of [['speed', 2.2], ['loud', 7], ['x', 4], ['y', 4], ['on', 2.5]]) now[k] += (to[k] - now[k]) * (1 - Math.exp(-dt * rate));
    t += dt * now.speed ** 2.4;
    gl.uniform2f(at.size, canvas.width, canvas.height);
    gl.uniform1f(at.t, t);
    gl.uniform3f(at.hand, now.x, now.y, now.on);
    gl.uniform1f(at.loud, now.loud);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    requestAnimationFrame(draw);
  };
  requestAnimationFrame(draw);
  canvas.dataset.lit = '';
  return { speed: (v) => (to.speed = v), loud: (v) => (to.loud = v) };
}
