"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { bindQuad, getGL, Program, quad, rgb } from "@/lib/mini-gl";
import { cssColor, onTheme } from "@/lib/theme";

/**
 * Фон всего сайта — гипсовый барельеф на всю высоту страницы, просто картинка (как было раньше):
 * три снимка (розы и жасмин с бантом; лаванда и пионы; ирисы и плетистая роза с бабочкой) друг под другом,
 * без повторов. Снимки подготовлены заранее: освещение выровнено до ровной бумаги (128 ≈ «как бумага»),
 * сверху и снизу — плавный переход в ровную бумагу, поэтому стыков не видно.
 * Снимок кладётся на бумагу как есть — с объёмом и тенями (темнее/светлее бумаги), без подсветки за курсором.
 * Рельеф едет с прокруткой медленнее страницы (параллакс). Кадры — только при прокрутке, смене размера и темы.
 * Снимки грузятся по одному, когда до них доходит экран: сначала верхний, следующие — при прокрутке.
 */

const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
const SHEETS = ["/relief/r1.webp", "/relief/r2.webp", "/relief/r3.webp"];
const ASPECT = 2560 / 1440; // высота снимка к ширине
/** параллакс: бумага с рельефом едет медленнее страницы — кажется, что она глубже */
const DEPTH = 0.55;
/** сила рельефа на бумаге (как была у неподвижной картинки) */
const STRENGTH = 0.62;
/** на тёмной бумаге рельеф проявляем сильнее */
const LIFT_DARK = 0.09;

const vert = /* glsl */ `
in vec2 pos;
void main() { gl_Position = vec4(pos * 2.0, 0.0, 1.0); }`;

const frag = /* glsl */ `
precision highp float;
uniform sampler2D r0;
uniform sampler2D r1;
uniform sampler2D r2;
uniform vec2 res;      // экран, px
uniform float page;    // ширина страницы рельефа, px
uniform float sheetH;  // высота одного снимка на странице, px
uniform float scroll;  // прокрутка, px
uniform vec3 paperC;   // цвет бумаги (светлая или тёмно-серая тема)
uniform float dpr;     // плотность пикселей холста
uniform float lift;    // на тёмной бумаге рельеф проявляем сильнее
uniform vec3 k;        // сила рельефа каждого снимка: 0 — ровная бумага (ещё не загружен), 1 — снимок как есть
out vec4 color;
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main(){
  vec2 fc = gl_FragCoord.xy / dpr;               // в CSS-пикселях, как страница
  float py = scroll + res.y - fc.y;                 // точка страницы рельефа, сверху вниз
  float i = mod(floor(py / sheetH), 3.0);
  // мип-уровень считаем до ветвления: на стыке снимков координата прыгает
  vec2 at = vec2(fc.x / page, py / sheetH);
  vec2 dx = dFdx(at), dy = dFdy(at);
  vec2 uv = vec2(at.x, fract(at.y));
  float s = i < 0.5 ? textureGrad(r0, uv, dx, dy).r : i < 1.5 ? textureGrad(r1, uv, dx, dy).r : textureGrad(r2, uv, dx, dy).r;
  float on = i < 0.5 ? k.x : i < 1.5 ? k.y : k.z;
  float ratio = 0.45 + s * 0.8;                     // как в подготовке снимков: 1.0 — ровная бумага
  vec3 col = paperC * mix(1.0, ratio, on) + (ratio - 1.0) * on * lift;
  col -= 0.012 * (hash(floor(fc)) - 0.5);           // зерно бумаги
  color = vec4(col, 1.0);
}`;

export function ReliefPaper({ className = "" }: { className?: string }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    // WebGL нет — фон остаётся цветом страницы, страница не падает
    const cv = document.createElement("canvas");
    const gl = getGL(cv, { alpha: false, powerPreference: "low-power" });
    if (!gl) return;
    // картинка видна вся — рисуем чётко (до 2×)
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    // холст появляется вместе с первым снимком; до этого — ровная бумага (фон блока)
    cv.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;opacity:0;transition:opacity .7s ease";
    el.appendChild(cv);

    const prog = new Program(gl, vert, frag);
    const buf = bindQuad(gl);
    const aniso = gl.getExtension("EXT_texture_filter_anisotropic");
    const blank = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, blank);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 1, 1, 0, gl.RED, gl.UNSIGNED_BYTE, new Uint8Array([140]));
    const textures: (WebGLTexture | null)[] = SHEETS.map(() => null);
    const shown = SHEETS.map(() => 0); // проявление снимка 0…1
    let paper = rgb(cssColor("--color-paper") || "#f1efea");
    let lift = document.documentElement.dataset.theme === "dark" ? LIFT_DARK : 0;
    let pageW = 1;
    let gone = false;

    const draw = () => {
      if (!textures.some(Boolean)) return; // пока снимков нет — ровная бумага (фон блока)
      gl.viewport(0, 0, cv.width, cv.height);
      prog.use();
      textures.forEach((t, i) => prog.tex(`r${i}`, i, t ?? blank));
      prog
        .set("res", [cv.width / dpr, cv.height / dpr])
        .set("page", pageW)
        .set("sheetH", pageW * ASPECT)
        .set("scroll", window.scrollY * DEPTH)
        .set("paperC", paper)
        .set("dpr", dpr)
        .set("lift", lift)
        .set("k", shown.map((s) => s * STRENGTH));
      quad(gl);
    };

    // узкий экран (телефон): листы 864 px — шире холст там не бывает (2× от ширины экрана)
    const small = window.innerWidth * dpr <= 900;
    const asked = SHEETS.map(() => false);
    let ready = false; // страница показана — можно грузить фон
    const fades = new Set<number>();
    const load = async (i: number) => {
      asked[i] = true;
      try {
        const img = new Image();
        img.src = BASE + (small ? SHEETS[i].replace("/relief/", "/relief/m/") : SHEETS[i]);
        await img.decode(); // раскодирование — не в основном потоке, страница не замирает
        if (gone) return;
        const t = gl.createTexture()!;
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, t);
        // строки сверху вниз; значения как есть — это не цвет, а «во сколько раз темнее бумаги», хватает одного канала
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
        gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, img);
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 4);
        const first = !textures.some(Boolean);
        textures[i] = t;
        if (first) {
          // первый снимок проявляется вместе с холстом
          shown[i] = 1;
          draw();
          cv.style.opacity = "1";
        } else {
          const t0 = performance.now();
          const step = (now: number) => {
            shown[i] = Math.min(1, Math.max(0, (now - t0) / 500));
            draw();
            if (shown[i] < 1) fades.add(requestAnimationFrame(step));
          };
          fades.add(requestAnimationFrame(step));
        }
        need();
      } catch {
        /* снимок не загрузился — на его месте ровная бумага */
      }
    };
    /** какие снимки сейчас на экране или меньше чем в экране от него; грузим по одному, верхний — первым */
    const need = () => {
      if (!ready || gone) return;
      const top = window.scrollY * DEPTH;
      const h = window.innerHeight;
      const sheet = pageW * ASPECT;
      for (let n = Math.floor(top / sheet); n * sheet < top + h * 1.6; n++) {
        const i = n % SHEETS.length;
        if (asked[i]) {
          if (!textures[i]) return; // этот ещё грузится — следующий после него
          continue;
        }
        load(i);
        return;
      }
    };
    // снимки грузим, когда браузер освободится после первой отрисовки страницы
    const begin = () => {
      ready = true;
      need();
    };
    const idleId = typeof window.requestIdleCallback === "function" ? window.requestIdleCallback(begin, { timeout: 2500 }) : window.setTimeout(begin, 600);

    // прокрутка: перерисовать (рельеф едет со страницей)
    let sraf = 0;
    const onScroll = () => {
      if (sraf) return;
      sraf = requestAnimationFrame(() => {
        sraf = 0;
        need();
        draw();
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });

    const resize = () => {
      cv.width = Math.max(1, Math.floor(el.clientWidth * dpr));
      cv.height = Math.max(1, Math.floor(el.clientHeight * dpr));
      pageW = document.documentElement.clientWidth;
      need();
      draw();
    };
    // смена темы: бумага плавно перетекает в новый цвет
    let traf = 0;
    const offTheme = onTheme(() => {
      const from = paper;
      const to = rgb(cssColor("--color-paper") || "#f1efea");
      const lift0 = lift;
      const lift1 = document.documentElement.dataset.theme === "dark" ? LIFT_DARK : 0;
      const t0 = performance.now();
      cancelAnimationFrame(traf);
      const step = () => {
        const x = Math.min(1, (performance.now() - t0) / 700);
        const e = x * x * (3 - 2 * x);
        paper = [0, 1, 2].map((c) => from[c] + (to[c] - from[c]) * e) as typeof paper;
        lift = lift0 + (lift1 - lift0) * e;
        draw();
        if (x < 1) traf = requestAnimationFrame(step);
      };
      traf = requestAnimationFrame(step);
    });

    const ro = new ResizeObserver(resize);
    ro.observe(el);
    resize();

    return () => {
      gone = true;
      if (typeof window.cancelIdleCallback === "function") window.cancelIdleCallback(idleId);
      window.clearTimeout(idleId);
      cancelAnimationFrame(sraf);
      cancelAnimationFrame(traf);
      fades.forEach((f) => cancelAnimationFrame(f));
      ro.disconnect();
      offTheme();
      window.removeEventListener("scroll", onScroll);
      cv.remove();
      textures.forEach((t) => t && gl.deleteTexture(t));
      gl.deleteTexture(blank);
      gl.deleteBuffer(buf);
      prog.dispose();
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    };
  }, []);

  return <div ref={ref} aria-hidden className={`overflow-hidden ${className}`} style={{ background: "var(--color-paper)" }} />;
}

export default ReliefPaper;

/** фон сайта: на 3D-витрине гипса нет — там свой зал с мрамором; на остальных страницах — рельеф */
export function SiteRelief() {
  const path = usePathname();
  if (path?.startsWith("/vitrina") || path?.startsWith("/admin")) return null;
  return <ReliefPaper className="fixed inset-0 -z-10" />;
}
