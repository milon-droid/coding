// Плюшевый Барсик из его окна, но живой: картинка мягко гнётся — голова качается, хвост виляет, бока дышат, глаза моргают.
const V = `attribute vec2 p;varying vec2 v;void main(){v=vec2(p.x*.5+.5,.5-p.y*.5);gl_Position=vec4(p,0.,1.);}`;
const F = `precision highp float;varying vec2 v;uniform sampler2D a,b,z;uniform float mixing,lid,head,tail,puff,hop,eye;
vec2 turn(vec2 q,vec2 c,float r){vec2 d=q-c;float s=sin(r),k=cos(r);return c+vec2(d.x*k+d.y*s,d.y*k-d.x*s);}

void main(){vec2 q=v;
 float floor_=.87,bowl=smoothstep(.31,.26,q.x)*smoothstep(.72,.76,q.y),free=1.-bowl;
 q.y+=hop*free*.07;q.y=floor_-(floor_-q.y)/(1.+(puff-hop*.25)*free);q.x=.48+(q.x-.48)/(1.+(hop*-.04+puff*.5)*free*smoothstep(.9,.6,q.y));
 float h=smoothstep(.60,.47,q.y)*smoothstep(.0,.16,q.x)*smoothstep(1.,.82,q.x);q=turn(q,vec2(.485,.54),head*h);
 float t=smoothstep(.69,.80,q.x)*smoothstep(.50,.60,q.y);q=turn(q,vec2(.70,.77),tail*t);
 vec4 c=mix(texture2D(a,q),texture2D(b,q),mixing);
 vec2 l=(q-vec2(.405,eye))/vec2(.078,.085),r=(q-vec2(.570,eye))/vec2(.078,.085);float w=max(smoothstep(1.,.72,length(l)),smoothstep(1.,.72,length(r)))*lid;
 gl_FragColor=mix(c,texture2D(z,q),w);if(q.x<0.||q.y<0.||q.x>1.||q.y>1.)gl_FragColor=vec4(0.);}`;
const pics = new Map<string, Promise<HTMLImageElement>>();
const load = (src: string) => { let p = pics.get(src); if (!p) { p = new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => { pics.delete(src); no(new Error('нет картинки')); }; i.src = src; }); pics.set(src, p); } return p; };
export interface Sway { mixing: number; lid: number; head: number; tail: number; puff: number; hop: number; eye: number }

export class Plush {
  private g: WebGLRenderingContext; private p: WebGLProgram; private u: Record<string, WebGLUniformLocation | null> = {}; private t = new Map<string, WebGLTexture>();
  constructor(public canvas: HTMLCanvasElement) {
    const g = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true }); if (!g) throw new Error('Нет WebGL'); this.g = g; const p = this.p = g.createProgram()!;
    for (const [k, s] of [[g.VERTEX_SHADER, V], [g.FRAGMENT_SHADER, F]] as const) { const x = g.createShader(k)!; g.shaderSource(x, s); g.compileShader(x); g.attachShader(p, x); }
    g.linkProgram(p); if (!g.getProgramParameter(p, g.LINK_STATUS)) throw new Error(g.getProgramInfoLog(p) ?? 'не рисуется'); g.useProgram(p);
    g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), g.STATIC_DRAW); const at = g.getAttribLocation(p, 'p'); g.enableVertexAttribArray(at); g.vertexAttribPointer(at, 2, g.FLOAT, false, 0, 0);
    for (const n of ['a', 'b', 'z', 'mixing', 'lid', 'head', 'tail', 'puff', 'hop', 'eye']) this.u[n] = g.getUniformLocation(p, n); ['a', 'b', 'z'].forEach((n, i) => g.uniform1i(this.u[n], i));
  }
  /** Готовит картинку; пока она грузится, рисуем прежнюю. */
  async want(src: string) { if (this.t.has(src)) return; const i = await load(src), g = this.g, t = g.createTexture()!; if (g.isContextLost()) return; g.activeTexture(g.TEXTURE3); g.bindTexture(g.TEXTURE_2D, t); g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, i); for (const [k, v] of [[g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]] as const) g.texParameteri(g.TEXTURE_2D, k, v); this.t.set(src, t); }
  has(src: string) { return this.t.has(src); }
  draw(a: string, b: string, z: string, m: Sway) {
    const g = this.g; g.viewport(0, 0, this.canvas.width, this.canvas.height); [a, b, z].forEach((s, i) => { g.activeTexture(g.TEXTURE0 + i); g.bindTexture(g.TEXTURE_2D, this.t.get(s) ?? this.t.get(a)!); });
    for (const k of ['mixing', 'lid', 'head', 'tail', 'puff', 'hop', 'eye'] as const) g.uniform1f(this.u[k], m[k]); g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT); g.drawArrays(g.TRIANGLE_STRIP, 0, 4);
  }
  free() { this.g.getExtension('WEBGL_lose_context')?.loseContext(); }
}
