// Changing the picture of a sound. The old one comes apart into mist of its own
// colours, the mist takes on the colours of the next one, and that one comes
// into focus from the lower left corner. One small shader. It only runs during
// a change: at rest the page shows a plain image.

const VERT = '#version 300 es\nin vec2 p;out vec2 v;void main(){v=p*.5+.5;gl_Position=vec4(p,0.,1.);}';
const FRAG = `#version 300 es
precision highp float;
in vec2 v; out vec4 o;
uniform sampler2D was, next; uniform vec2 size, crop; uniform float fog, dye, t, back;
float h(vec2 p){ p = fract(p * vec2(127.34, 311.7)); p += dot(p, p + 34.5); return fract(p.x * p.y); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*f*(f*(f*6.-15.)+10.); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
float smoke(vec2 p){ float s = 0., a = .5; for (int i = 0; i < 4; i++) { s += a * n(p); p = mat2(1.6,1.2,-1.2,1.6) * p; a *= .5; } return s; }
vec3 pick(vec2 u, float lod){ u = (u - .5) * crop + .5; return mix(textureLod(was, u, lod).rgb, textureLod(next, u, lod).rgb, dye); }
// Eight looks round a point: far smoother than the small copies by themselves.
vec3 soft(vec2 u, float lod){ float r = exp2(lod) / 420. * .8; vec3 c = vec3(0.); for (int i = 0; i < 8; i++) { float a = float(i) * .7854 + .39; c += pick(u + vec2(cos(a) * .44, sin(a)) * r * (i % 2 == 0 ? 1. : .55), lod); } return c / 8.; }
void main(){
  vec2 a = vec2(size.x / size.y, 1.), q = v * a;
  float far = clamp((v.x * .78 + v.y * .62) / 1.4 + (smoke(q * 2.2 + 3.) - .47) * .5, 0., 1.);
  far = mix(far, 1. - far, back);
  float m = smoothstep(0., 1., clamp((fog * 1.75 - (1. - far)) / .75, 0., 1.)); // 0 is the picture, 1 is mist
  vec2 w = vec2(smoke(q * 1.6 + vec2(t * .16, -t * .1)), smoke(q * 1.6 + vec2(5.2 - t * .12, t * .14))) - .47;
  vec3 c = m < .002 ? pick(v, 0.) : soft(v + w * m * vec2(.34, .5), m * 5.6);
  float body = smoke(q * 2.1 + w * 2.4 + vec2(0., -t * .22));
  c = mix(c, c * (.35 + 1.5 * body) + vec3(.05, .004, .008) * body, m);
  // Embers: one to a cell, each with its own place, pace and moment to glow.
  float e = 0.;
  for (int k = 0; k < 2; k++) {
    vec2 g = q * (k == 0 ? 46. : 78.) + vec2(w.x * 7., -t * (k == 0 ? 1.5 : 2.4)), id = floor(g);
    float r = h(id + float(k) * 17.), s = h(id + 9.1);
    vec2 d = fract(g) - vec2(.3 + .4 * s, .3 + .4 * h(id + 4.7));
    e += smoothstep(.2, .02, length(d)) * smoothstep(.8, 1., r) * pow(.5 + .5 * sin(t * (3. + 5. * s) + s * 40.), 2.);
  }
  c += vec3(1., .5, .4) * e * m * (.25 + 1.1 * body);
  c += vec3(1., .3, .24) * .34 * m * (1. - m) * 4. * smoothstep(.3, .75, body); // the edge of the change glows
  o = vec4(c, 1.);
}`;

/** Resolves to `{ to }`, or to null when this browser should simply cross-fade. */
export async function mist(canvas) {
  // Resizing a WebGL canvas waits for the graphics process, up to 240 ms here.
  // So it gets its size before WebGL starts, and another only if it changed.
  const fit = () => {
    const k = Math.min(1.5, devicePixelRatio);
    const [w, h] = [Math.round(canvas.offsetWidth * k), Math.round(canvas.offsetHeight * k)];
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
  };
  fit();
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, powerPreference: 'low-power' });
  if (!gl) return null;
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  if (/swiftshader|llvmpipe|software|basic render/i.test(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER))) return null;
  const prog = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    gl.attachShader(prog, s);
  }
  gl.linkProgram(prog);
  // Asking for the result too early makes the page wait for the driver, which
  // took 200 ms here. So look in once per frame until it says it is done.
  const later = gl.getExtension('KHR_parallel_shader_compile');
  do await new Promise((r) => setTimeout(r, later ? 30 : 400)); while (later && !gl.getProgramParameter(prog, later.COMPLETION_STATUS_KHR));
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const at = Object.fromEntries(['was', 'next', 'size', 'crop', 'fog', 'dye', 't', 'back'].map((k) => [k, gl.getUniformLocation(prog, k)]));
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  const load = (img) => {
    const x = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, x);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return { x, wide: img.naturalWidth / img.naturalHeight };
  };

  let was = null; // the picture on show, or the one the mist is made of
  let next = null; // the one its colours are turning into
  let goal = null; // the newest wish: { img, done }
  let fog = 0;
  let dye = 0;
  let t = 0;
  let last = 0;
  let busy = false;
  let back = 1; // 1 while mist spreads from the corner, 0 while it clears from there
  const ease = (x) => x * x * (3 - 2 * x);

  function frame(ms) {
    const dt = Math.min(0.04, (ms - last) / 1000 || 0.016);
    last = ms;
    t += dt;
    // Clearing waits until the colours have turned. A new wish turns it back.
    const clearing = next && !goal && dye >= 1;
    if (clearing) fog = Math.max(0, fog - dt / 1.05);
    else fog = Math.min(1, fog + dt / 0.42);
    if (fog >= 1) back = 0;
    if (goal && fog >= 1 && (!next || dye >= 1)) {
      if (next) {
        gl.deleteTexture(was.x);
        was = next;
      }
      next = { ...load(goal.img), done: goal.done };
      goal = null;
      dye = 0;
    }
    if (next && !clearing) dye = Math.min(1, dye + dt / 0.5);

    gl.viewport(0, 0, canvas.width, canvas.height);
    const wide = canvas.width / canvas.height;
    const { wide: own } = next ?? was;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, was.x);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, (next ?? was).x);
    gl.uniform1i(at.was, 0);
    gl.uniform1i(at.next, 1);
    gl.uniform2f(at.size, canvas.width, canvas.height);
    gl.uniform2f(at.crop, Math.min(1, wide / own), Math.min(1, own / wide));
    gl.uniform1f(at.fog, ease(fog));
    gl.uniform1f(at.dye, ease(dye));
    gl.uniform1f(at.t, t);
    gl.uniform1f(at.back, back);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (clearing && fog <= 0) {
      const { done } = next;
      gl.deleteTexture(was.x);
      gl.deleteTexture(next.x);
      was = next = null;
      busy = false;
      done(); // the plain image takes over
      return;
    }
    requestAnimationFrame(frame);
  }

  return {
    /** From the image on show to another one. `done` runs when it is clear. */
    to(from, img, done) {
      goal = { img, done };
      if (busy) return;
      fit();
      was = load(from);
      fog = dye = 0;
      back = 1;
      busy = true;
      last = performance.now();
      frame(last);
    },
  };
}
