/**
 * Крошечная обёртка над WebGL2 для плоских эффектов на каждой странице: фон с рельефом (relief-paper.tsx) и
 * «чернильные» заголовки (heading-smear.tsx). Раньше их рисовал three.js — 150 КБ скриптов на каждой странице
 * ради двух прямоугольников; three.js теперь грузится только там, где есть настоящее 3D.
 */
export type GL = WebGL2RenderingContext;

export function getGL(canvas: HTMLCanvasElement, opts: WebGLContextAttributes): GL | null {
  try {
    return canvas.getContext("webgl2", { depth: false, stencil: false, antialias: false, ...opts });
  } catch {
    return null;
  }
}

type Value = number | readonly number[];

/** программа и её uniform-ы по имени; одно число — float, 2–3 числа — вектор, sampler — через tex() */
export class Program {
  private p: WebGLProgram;
  private at = new Map<string, WebGLUniformLocation | null>();
  constructor(private gl: GL, vert: string, frag: string) {
    const p = (this.p = gl.createProgram()!);
    // оба шейдера — GLSL ES 3.00
    for (const [type, src] of [[gl.VERTEX_SHADER, vert], [gl.FRAGMENT_SHADER, frag]] as const) {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, `#version 300 es\n${src}`);
      gl.compileShader(s);
      gl.attachShader(p, s);
      gl.deleteShader(s);
    }
    gl.bindAttribLocation(p, 0, "pos");
    gl.linkProgram(p);
  }
  /** собралась ли программа (первый вызов дожидается видеокарты) */
  get ok() {
    return !!this.gl.getProgramParameter(this.p, this.gl.LINK_STATUS);
  }
  use() {
    this.gl.useProgram(this.p);
    return this;
  }
  private loc(name: string) {
    let l = this.at.get(name);
    if (l === undefined) this.at.set(name, (l = this.gl.getUniformLocation(this.p, name)));
    return l;
  }
  set(name: string, v: Value) {
    const l = this.loc(name);
    if (typeof v === "number") this.gl.uniform1f(l, v);
    else if (v.length === 2) this.gl.uniform2f(l, v[0], v[1]);
    else this.gl.uniform3f(l, v[0], v[1], v[2]);
    return this;
  }
  tex(name: string, unit: number, t: WebGLTexture | null) {
    const { gl } = this;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.uniform1i(this.loc(name), unit);
    return this;
  }
  dispose() {
    this.gl.deleteProgram(this.p);
  }
}

/** прямоугольник −0.5…0.5 двумя треугольниками, атрибут pos; остаётся включённым — рисовать quad(gl) */
export function bindQuad(gl: GL) {
  const b = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, b);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-0.5, -0.5, 0.5, -0.5, -0.5, 0.5, 0.5, 0.5]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  return b;
}
export const quad = (gl: GL) => gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

/** цвет «rgb(…)» или #rrggbb → 0…1 */
export function rgb(css: string): [number, number, number] {
  if (css.startsWith("#")) {
    const n = parseInt(css.slice(1), 16);
    return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
  }
  const m = css.match(/[\d.]+/g) ?? ["0", "0", "0"];
  return [+m[0] / 255, +m[1] / 255, +m[2] / 255];
}
