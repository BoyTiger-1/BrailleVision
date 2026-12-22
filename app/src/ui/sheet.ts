/**
 * The sheet of braille on the landing page. Every dot is computed in the fragment shader, so it stays sharp
 * at any size. The dots have no ink: what you see is only the shading of the light, as on real paper.
 */
export type NoteWord = [english: string, braille: string];
export interface Placed { text: string; row: number; col: number; len: number }
export interface SheetText { cols: number; rows: number; cells: Uint8Array; words: Placed[] }

export function place(words: NoteWord[], cols: number, rows?: number): SheetText {
  const out: Placed[] = []; let r = 0, c = 0;
  for (const [text, b] of words) { if (c && c + b.length > cols) { r++; c = 0; } out.push({ text, row: r, col: c, len: b.length }); c += b.length + 1; }
  const n = rows ?? r + 1, cells = new Uint8Array(cols * n);
  out.forEach((w, i) => { if (w.row < n) [...words[i][1]].forEach((ch, k) => { cells[w.row * cols + w.col + k] = ch.charCodeAt(0) - 0x2800; }); });
  return { cols, rows: n, cells, words: out };
}

export interface Pose { /** page units are dot pitches; screen units are CSS pixels */ scale: number; x: number; y: number; tiltX: number; tiltY: number; spin: number }
export interface Look { light: [number, number]; height: number; marks: number; back: number; gloom: number }

export const CELL_W = 2.5, ROW_H = 4.6, PAD = 2, TOP = 5.4;

const VS = `#version 300 es
in vec2 a; void main(){ gl_Position = vec4(a,0.,1.); }`;
const FS = `#version 300 es
precision highp float; precision highp usampler2D;
uniform mat3 H; uniform vec2 res, size, grid; uniform float dpr, lh, marks, back, gloom, flip; uniform vec2 light;
uniform usampler2D front, rear; out vec4 o;
uint cellAt(usampler2D t, ivec2 c){ return (c.x<0||c.y<0||c.x>=int(grid.x)||c.y>=int(grid.y)) ? 0u : texelFetch(t,c,0).r; }
// height and slope of the dots of one side at page point p
vec3 dots(usampler2D t, vec2 p){
  vec2 q = p - vec2(${PAD}.,${TOP}); ivec2 c = ivec2(floor(q.x/${CELL_W.toFixed(1)}), floor((q.y+.8)/${ROW_H.toFixed(1)}));
  uint d = cellAt(t,c); if(d==0u) return vec3(0.);
  vec2 l = q - vec2(float(c.x)*${CELL_W.toFixed(1)}+.75, float(c.y)*${ROW_H.toFixed(1)}+.5);
  vec2 n = clamp(floor(l+.5), vec2(0.), vec2(1.,2.)); int k = int(n.x)*3+int(n.y);
  if(((d>>uint(k))&1u)==0u) return vec3(0.);
  vec2 e = l-n; float r = length(e), R = .42; if(r>=R) return vec3(0.);
  // paper stretched over a pin: a round top that eases back into the flat sheet
  float s = r/R, h = .5+.5*cos(3.14159*pow(s,1.25)); return vec3(-e/max(r,1e-3)*2.3*sin(3.14159*pow(s,1.25))*smoothstep(0.,.12,s), h);
}
float hash(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
void main(){
  vec2 s = vec2(gl_FragCoord.x, res.y*dpr-gl_FragCoord.y)/dpr;
  vec3 w = H*vec3(s,1.); vec2 p = w.xy/w.z; float px = fwidth(p.x)+fwidth(p.y);
  vec2 e = min(p, size-p); float edge = min(e.x,e.y);
  if(w.z<0.) { o=vec4(.02,.02,.02,1.); return; }
  vec2 m = vec2(size.x-p.x,p.y);
  vec3 a = flip<.5 ? dots(front,p) : dots(rear,m);
  vec3 b = flip<.5 ? dots(rear,m-vec2(0.,1.15)) : dots(front,p-vec2(0.,1.15));
  if(flip>.5) a.x=-a.x; if(flip<.5) b.x=-b.x;
  vec2 g = a.xy - b.xy*.55*back;            // slope of the paper: bumps from this side, dents from the other
  vec3 L = vec3(light - p, lh); float dist = length(L.xy); L = normalize(L);
  vec3 N = normalize(vec3(-g,1.));
  float flat0 = L.z, lit = max(dot(N,L),0.);
  // shadow thrown away from the light: walk a little towards the light and see if a dot is in the way
  vec2 dir = normalize(light-p+1e-4); float reach = min(.62, .42*length(L.xy)/max(L.z,.2)), sh = 0.;
  for(int i=1;i<=14;i++){ float t=float(i)/14.*reach; vec3 q = flip<.5 ? dots(front,p+dir*t) : dots(rear, vec2(size.x-(p.x+dir.x*t), p.y+dir.y*t)); sh = max(sh, smoothstep(.0,.7,q.z - t*.62)*(1.-t*.45)); }
  float fall = 1./(1.+dist*dist*.0016*gloom);
  float shade = (.80 + .62*(lit-flat0))*mix(1.,fall,gloom) - sh*.30*(1.-a.z);
  shade += (noise(p*9.)-.5)*.018 + (noise(p*2.3)-.5)*.014;
  shade += pow(max(lit,0.),12.)*a.z*.10;
  vec3 col = vec3(clamp(shade+.13,0.,1.));
  // yellow marks on cells that have been read
  vec2 q = (flip<.5?p:m) - vec2(${PAD}.,${TOP}); ivec2 c = ivec2(floor(q.x/${CELL_W.toFixed(1)}), floor((q.y+.8)/${ROW_H.toFixed(1)}));
  uint d = flip<.5 ? cellAt(front,c) : cellAt(rear,c);
  float order = (float(c.y)+float(c.x)/grid.x)/grid.y; float on = d>0u ? smoothstep(0.,.02,marks*1.05-order) : 0.;
  vec2 l = q - vec2(float(c.x)*${CELL_W.toFixed(1)}+1.25, float(c.y)*${ROW_H.toFixed(1)}+1.5); vec2 bx = abs(l)-vec2(1.12,1.72);
  float inside = 1.-smoothstep(-px,px,max(bx.x,bx.y));
  col = mix(col, col*vec3(1.,.83,.0)*1.04, on*inside);
  float cover = smoothstep(-px,px,edge); vec3 ground = vec3(.027);
  o = vec4(mix(ground,col,cover),1.);
}`;

function invert(m: number[]): number[] {
  const [a, b, c, d, e, f, g, h, i] = m, A = e * i - f * h, B = f * g - d * i, C = d * h - e * g, D = a * A + b * B + c * C;
  return [A, c * h - b * i, b * f - c * e, B, a * i - c * g, c * d - a * f, C, b * g - a * h, a * e - b * d].map((v) => v / D);
}

export class Sheet {
  private gl: WebGL2RenderingContext; private u: Record<string, WebGLUniformLocation | null> = {}; private w = 0; private h = 0; private dpr = 1; private tex: (WebGLTexture | null)[] = [null, null];
  size: [number, number] = [1, 1]; private grid: [number, number] = [1, 1];
  constructor(private canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'low-power' });
    if (!gl) throw new Error('no webgl2');
    this.gl = gl;
    const sh = (t: number, s: string) => { const x = gl.createShader(t)!; gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x) ?? 'shader'); return x; };
    const p = gl.createProgram()!; gl.attachShader(p, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(p); gl.useProgram(p);
    for (const n of ['H', 'res', 'size', 'grid', 'dpr', 'lh', 'marks', 'back', 'gloom', 'flip', 'light', 'front', 'rear']) this.u[n] = gl.getUniformLocation(p, n);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.bindAttribLocation(p, 0, 'a'); gl.vertexAttribPointer(gl.getAttribLocation(p, 'a'), 2, gl.FLOAT, false, 0, 0);
  }
  setText(front: SheetText, rear: SheetText) {
    const gl = this.gl; this.grid = [front.cols, front.rows]; this.size = [front.cols * CELL_W + 2 * PAD, front.rows * ROW_H + TOP + PAD - 1];
    [front, rear].forEach((t, i) => {
      gl.deleteTexture(this.tex[i]); this.tex[i] = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, this.tex[i]); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8UI, t.cols, t.rows, 0, gl.RED_INTEGER, gl.UNSIGNED_BYTE, t.cells);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    });
    gl.uniform1i(this.u.front, 0); gl.uniform1i(this.u.rear, 1);
  }
  /** Browsers allow only a few live WebGL canvases, so give this one back. */
  free() { this.gl.getExtension('WEBGL_lose_context')?.loseContext(); }
  resize(w: number, h: number) {
    this.w = w; this.h = h; this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(w * this.dpr); this.canvas.height = Math.round(h * this.dpr); this.gl.viewport(0, 0, this.canvas.width, this.canvas.height);
  }
  /** Page point -> screen point, as a matrix. x,y place the page centre on screen. */
  matrix(p: Pose): number[] {
    const [W, H] = this.size, cx = Math.cos(p.tiltX), sx = Math.sin(p.tiltX), cy = Math.cos(p.tiltY), sy = Math.sin(p.tiltY), cz = Math.cos(p.spin), sz = Math.sin(p.spin);
    // columns of Rx * Ry * Rz applied to the page axes
    const X = [cy * cz, sx * sy * cz + cx * sz, -cx * sy * cz + sx * sz], Y = [-cy * sz, -sx * sy * sz + cx * cz, cx * sy * sz + sx * cz];
    const s = p.scale, D = 1500, col = (v: number[]) => [s * v[0] * D + p.x * s * v[2], s * v[1] * D + p.y * s * v[2], s * v[2]];
    const a = col(X), b = col(Y), t = [p.x * D, p.y * D, D], o = [0, 1, 2].map((i) => t[i] - a[i] * W / 2 - b[i] * H / 2);
    return [a[0], b[0], o[0], a[1], b[1], o[1], a[2], b[2], o[2]];
  }
  toScreen(m: number[], x: number, y: number): [number, number] { const w = m[6] * x + m[7] * y + m[8]; return [(m[0] * x + m[1] * y + m[2]) / w, (m[3] * x + m[4] * y + m[5]) / w]; }
  toPage(m: number[], x: number, y: number): [number, number] { return this.toScreen(invert(m), x, y); }
  draw(pose: Pose, look: Look) {
    const gl = this.gl, u = this.u, m = this.matrix(pose), i = invert(m), s = i[6] * pose.x + i[7] * pose.y + i[8] < 0 ? -1 : 1;
    gl.uniformMatrix3fv(u.H, true, i.map((v) => v * s)); gl.uniform2f(u.res, this.w, this.h); gl.uniform2f(u.size, ...this.size); gl.uniform2f(u.grid, ...this.grid);
    gl.uniform1f(u.dpr, this.dpr); gl.uniform1f(u.lh, look.height); gl.uniform1f(u.marks, look.marks); gl.uniform1f(u.back, look.back); gl.uniform1f(u.gloom, look.gloom);
    gl.uniform1f(u.flip, Math.cos(pose.tiltY) * Math.cos(pose.tiltX) < 0 ? 1 : 0); gl.uniform2f(u.light, ...look.light);
    gl.drawArrays(gl.TRIANGLES, 0, 3); return m;
  }
}
