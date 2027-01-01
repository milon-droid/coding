// Рисует объёмного Барсика на WebGL 2. Шерсть — несколько слоёв поверх тела, в каждом видны только кончики волосков.
import { N, solve, type Extra } from './rig';
export const VERT = `#version 300 es
precision highp float;
layout(location=0) in vec3 q; layout(location=1) in float b; layout(location=2) in vec3 n; layout(location=3) in vec4 c;
uniform mat4 B[${N}]; uniform mat4 V; uniform float S; uniform vec3 eye;
out vec3 col; out vec3 nor; out vec3 pos; out vec3 root; out float h; out float fur;
void main(){ vec3 p=q/256.; mat4 m=B[int(b+.5)]; h=S<1.5?0.:float(gl_InstanceID)/(S-1.); fur=c.a;
 vec3 w=(m*vec4(p,1.)).xyz, k=normalize(mat3(m)*n); vec3 d=normalize(k+vec3(0.,-.55,0.)*h*h); w+=d*c.a*h*2.1;
 if(m[3][3]<.5) w=vec3(1e6); col=c.rgb; nor=k; pos=w; root=p; gl_Position=V*vec4(w,1.); }`;
export const FRAG = `#version 300 es
precision highp float;
in vec3 col; in vec3 nor; in vec3 pos; in vec3 root; in float h; in float fur; uniform vec3 eye; uniform float S; uniform float A; out vec4 o;
float rnd(vec3 q){ q=fract(q*.1031); q+=dot(q,q.zyx+31.32); return fract((q.x+q.y)*q.z); }
void main(){ vec3 c=col*col; vec3 n=normalize(nor), v=normalize(eye-pos); float shade=1.;
 if(S>1.5&&h>0.){ vec3 g=root*2.3, i=floor(g); float r=rnd(i), d=length(fract(g)-.5); if(fur<.03||r<h*.86||d>.74*(1.12-h)) discard; shade=.62+.5*h; c*=.9+.2*rnd(i+7.); } else if(fur>.03) shade=.62;
 vec3 l=normalize(vec3(-.45,.8,.62)); float k=dot(n,l), w=fur>.03?clamp((k+.45)/1.45,0.,1.):max(k,0.); float up=n.y*.5+.5;
 vec3 a=mix(vec3(.30,.33,.42),vec3(.62,.70,.82),up); c*=shade*(a+w*vec3(1.05,.98,.88));
 float rim=pow(1.-max(dot(n,v),0.),3.); c+=rim*(fur>.03?.16:.05)*vec3(.8,.9,1.);
 if(fur<=.03){ float s=pow(max(dot(n,normalize(l+v)),0.),60.); c+=s*.55; }
 o=vec4(pow(clamp(c,0.,1.),vec3(1./2.2))*A,A); }`;
export const SV = `#version 300 es
layout(location=0) in vec2 p; uniform mat4 V; out vec2 q; void main(){ q=p*85.; gl_Position=V*vec4(q.x,0.05,q.y,1.); }`;
export const SF = `#version 300 es
precision highp float; in vec2 q; uniform vec3 F[5]; out vec4 o;
void main(){ float a=1.; for(int i=0;i<5;i++){ float r=i==0?15.:8.; vec2 d=(q-F[i].xz)/vec2(r*1.35,r); a*=1.-.5*exp(-dot(d,d))*clamp(1.-F[i].y/34.,0.,1.); } o=vec4(.03,.06,.13,1.)*(1.-a)*.8; o.a=(1.-a)*.8; }`;

export interface Cub { verts: Uint8Array<ArrayBuffer>; index: Uint16Array<ArrayBuffer>; fur: number; wall: number }
let data: Promise<Cub> | null = null;
export const cub = () => (data ??= fetch('irbis/cub.bin').then(async (r) => {
  if (!r.ok) throw new Error('нет модели'); const b = await r.arrayBuffer(), n = new DataView(b).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n)));
  return <Cub>{ verts: new Uint8Array(b, 4 + n, h.verts * 20), index: new Uint16Array(b, 4 + n + h.verts * 20, h.index), fur: h.fur, wall: h.wall };
}).catch((e) => { data = null; throw e; }));

export interface View { yaw: number; pitch: number; zoom?: number; y?: number }
/** Взгляд: вокруг середины фигурки, немного сверху. */
export function camera(v: View, aspect: number): { m: Float32Array; eye: number[] } {
  const D = 330 / (v.zoom ?? 1), cy = v.y ?? 33, cp = Math.cos(v.pitch), eye = [Math.sin(v.yaw) * cp * D, cy + Math.sin(v.pitch) * D, Math.cos(v.yaw) * cp * D];
  const z = [eye[0] / D, (eye[1] - cy) / D, eye[2] / D], x = [z[2], 0, -z[0]], l = Math.hypot(x[0], x[2]) || 1; x[0] /= l; x[2] /= l; const y = [z[1] * x[2], z[2] * x[0] - z[0] * x[2], -z[1] * x[0]];
  const f = 330 / 44, fx = aspect < 1 ? f : f / aspect, fy = aspect < 1 ? f * aspect : f, n = 40, F = 900, t = (a: number[]) => -(a[0] * eye[0] + a[1] * eye[1] + a[2] * eye[2]), A = (F + n) / (n - F), B = (2 * F * n) / (n - F);
  return { eye, m: new Float32Array([x[0] * fx, y[0] * fy, z[0] * A, -z[0], x[1] * fx, y[1] * fy, z[1] * A, -z[1], x[2] * fx, y[2] * fy, z[2] * A, -z[2], t(x) * fx, t(y) * fy, t(z) * A + B, -t(z)]) };
}
function program(g: WebGL2RenderingContext, v: string, f: string) {
  const p = g.createProgram()!; for (const [t, s] of [[g.VERTEX_SHADER, v], [g.FRAGMENT_SHADER, f]] as const) { const x = g.createShader(t)!; g.shaderSource(x, s); g.compileShader(x); g.attachShader(p, x); }
  g.linkProgram(p); if (!g.getProgramParameter(p, g.LINK_STATUS)) throw new Error('Объёмная картинка на этом телефоне не рисуется'); return p;
}
export class Toy {
  private g: WebGL2RenderingContext; private p: WebGLProgram; private s: WebGLProgram; private va; private qa; private u: Record<string, WebGLUniformLocation | null> = {};
  shells = 14;
  constructor(public canvas: HTMLCanvasElement, private c: Cub) {
    const g = canvas.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true }); if (!g) throw new Error('Нет WebGL 2'); this.g = g;
    this.p = program(g, VERT, FRAG); this.s = program(g, SV, SF); for (const n of ['B', 'V', 'S', 'A', 'eye']) this.u[n] = g.getUniformLocation(this.p, n); this.u.SV = g.getUniformLocation(this.s, 'V'); this.u.F = g.getUniformLocation(this.s, 'F');
    this.va = g.createVertexArray(); g.bindVertexArray(this.va); g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, c.verts, g.STATIC_DRAW); g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ELEMENT_ARRAY_BUFFER, c.index, g.STATIC_DRAW);
    for (const [i, n, t, z, o] of [[0, 3, g.SHORT, false, 0], [1, 1, g.UNSIGNED_SHORT, false, 6], [2, 3, g.BYTE, true, 8], [3, 4, g.UNSIGNED_BYTE, true, 12]] as const) { g.enableVertexAttribArray(i); g.vertexAttribPointer(i, n, t, z, 20, o); }
    this.qa = g.createVertexArray(); g.bindVertexArray(this.qa); g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), g.STATIC_DRAW); g.enableVertexAttribArray(0); g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0); g.bindVertexArray(null);
  }
  /** Отпускаем видеопамять сразу: таких холстов браузер держит немного. */
  free() { this.g.getExtension('WEBGL_lose_context')?.loseContext(); }
  draw(id: string, pose: number[], v: View, x: Extra = {}) {
    const g = this.g, { m, feet } = solve(id, pose, x), cam = camera(v, this.canvas.width / this.canvas.height);
    g.viewport(0, 0, this.canvas.width, this.canvas.height); g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT);
    g.disable(g.DEPTH_TEST); g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA); g.useProgram(this.s); g.uniformMatrix4fv(this.u.SV, false, cam.m); g.uniform3fv(this.u.F, feet.flat()); g.bindVertexArray(this.qa); g.drawArrays(g.TRIANGLE_STRIP, 0, 4); g.disable(g.BLEND);
    g.enable(g.DEPTH_TEST); g.useProgram(this.p); g.bindVertexArray(this.va); g.uniformMatrix4fv(this.u.V, false, cam.m); g.uniform3fv(this.u.eye, cam.eye); g.uniformMatrix4fv(this.u.B, false, m);
    g.uniform1f(this.u.A, 1); g.uniform1f(this.u.S, this.shells); g.drawElementsInstanced(g.TRIANGLES, this.c.fur, g.UNSIGNED_SHORT, 0, this.shells); g.uniform1f(this.u.S, 1); const { fur, wall, index } = this.c, end = index.length - wall; g.drawElementsInstanced(g.TRIANGLES, end - fur, g.UNSIGNED_SHORT, fur * 2, 1);
    // Стена не заслоняет: если зритель зашёл за неё, она становится прозрачной.
    const w = 13 * 16; if (!m[w + 15]) return; const back = m[w + 2] ? cam.eye[2] < m[w + 14] : Math.sign(m[w + 12]) * (cam.eye[0] - m[w + 12]) > 0;
    if (back) { g.enable(g.BLEND); g.uniform1f(this.u.A, 0.22); } g.drawElementsInstanced(g.TRIANGLES, wall, g.UNSIGNED_SHORT, end * 2, 1); g.disable(g.BLEND);
  }
}
