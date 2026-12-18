"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import * as THREE from "three";
import { cssColor, onTheme } from "@/lib/theme";

/**
 * Фон всего сайта — гипсовый барельеф на всю высоту страницы, просто картинка (как было раньше):
 * три снимка (розы и жасмин с бантом; лаванда и пионы; ирисы и плетистая роза с бабочкой) друг под другом,
 * без повторов. Снимки подготовлены заранее: освещение выровнено до ровной бумаги (128 ≈ «как бумага»),
 * сверху и снизу — плавный переход в ровную бумагу, поэтому стыков не видно.
 * Снимок кладётся на бумагу как есть — с объёмом и тенями (темнее/светлее бумаги), без подсветки за курсором.
 * Рельеф едет с прокруткой медленнее страницы (параллакс). Кадры — только при прокрутке, смене размера и темы.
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

const vertexShader = /* glsl */ `
void main() { gl_Position = vec4(position, 1.0); }`;

const fragmentShader = /* glsl */ `
precision highp float;
uniform sampler2D r0;
uniform sampler2D r1;
uniform sampler2D r2;
uniform vec2 res;      // экран, px
uniform vec2 page;     // ширина страницы рельефа, px
uniform float sheetH;  // высота одного снимка на странице, px
uniform float scroll;  // прокрутка, px
uniform vec3 paperC;   // цвет бумаги (светлая или тёмно-серая тема)
uniform float dpr;     // плотность пикселей холста
uniform float lift;    // на тёмной бумаге рельеф проявляем сильнее
uniform float k;       // сила рельефа: 0 — ровная бумага, 1 — снимок как есть
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float sheet(float i, vec2 uv){ return i < 0.5 ? texture2D(r0, uv).r : i < 1.5 ? texture2D(r1, uv).r : texture2D(r2, uv).r; }
void main(){
  vec2 fc = gl_FragCoord.xy / dpr;               // в CSS-пикселях, как страница
  float py = scroll + res.y - fc.y;                 // точка страницы рельефа, сверху вниз
  float i = mod(floor(py / sheetH), 3.0);
  vec2 uv = vec2(fc.x / page.x, fract(py / sheetH));
  float ratio = 0.45 + sheet(i, uv) * 0.8;          // как в подготовке снимков: 1.0 — ровная бумага
  vec3 col = paperC * mix(1.0, ratio, k) + (ratio - 1.0) * k * lift;
  col -= 0.012 * (hash(floor(fc)) - 0.5);           // зерно бумаги
  gl_FragColor = vec4(col, 1.0);
}`;

/** цвет токена (#rrggbb) → значения как есть, без перевода в линейное — шейдер выводит их напрямую */
const rgb = (hex: string) => {
  const n = parseInt(hex.replace("#", ""), 16);
  return new THREE.Vector3(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
};

export function ReliefPaper({ className = "" }: { className?: string }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    // WebGL нет — фон остаётся цветом страницы, страница не падает
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: "low-power" });
    } catch {
      return;
    }
    // картинка видна вся — рисуем чётко (до 2×)
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(dpr);
    renderer.domElement.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block";
    el.appendChild(renderer.domElement);

    const blank = new THREE.DataTexture(new Uint8Array([140, 140, 140, 255]), 1, 1);
    blank.needsUpdate = true;
    const uniforms = {
      r0: { value: blank as THREE.Texture },
      r1: { value: blank as THREE.Texture },
      r2: { value: blank as THREE.Texture },
      res: { value: new THREE.Vector2(1, 1) },
      page: { value: new THREE.Vector2(1, 1) },
      sheetH: { value: 1 },
      scroll: { value: 0 },
      paperC: { value: rgb(cssColor("--color-paper") || "#f1efea") },
      lift: { value: document.documentElement.dataset.theme === "dark" ? LIFT_DARK : 0 },
      k: { value: STRENGTH },
      dpr: { value: dpr },
    };
    const scene = new THREE.Scene();
    const camera = new THREE.Camera();
    const geometry = new THREE.PlaneGeometry(2, 2);
    const material = new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader });
    scene.add(new THREE.Mesh(geometry, material));

    let loaded = 0;
    const draw = () => {
      if (loaded < SHEETS.length) return; // пока снимки грузятся — ровная бумага (фон блока)
      uniforms.scroll.value = window.scrollY * DEPTH;
      renderer.render(scene, camera);
    };

    // снимки грузим, когда браузер освободится после первой отрисовки страницы
    const textures: THREE.Texture[] = [];
    const load = () => {
      const loader = new THREE.TextureLoader();
      // узкий экран (телефон): листы 1080 px — по ширине экрана хватает, а весят на треть меньше
      const small = window.innerWidth * (window.devicePixelRatio || 1) <= 1240;
      SHEETS.forEach((src, i) =>
        loader.load(BASE + (small ? src.replace("/relief/", "/relief/m/") : src), (t) => {
          t.flipY = false; // строки сверху вниз
          t.colorSpace = THREE.NoColorSpace; // значения как есть — это не цвет, а «во сколько раз темнее бумаги»
          t.minFilter = THREE.LinearMipmapLinearFilter;
          t.anisotropy = 4;
          textures.push(t);
          (uniforms[`r${i}` as "r0" | "r1" | "r2"].value as THREE.Texture) = t;
          loaded++;
          draw();
        }),
      );
    };
    const idleId = typeof window.requestIdleCallback === "function" ? window.requestIdleCallback(load, { timeout: 2500 }) : window.setTimeout(load, 600);

    const fit = () => {
      const pw = document.documentElement.clientWidth;
      uniforms.page.value.set(pw, 1);
      uniforms.sheetH.value = pw * ASPECT;
    };

    // прокрутка: перерисовать (рельеф едет со страницей)
    let sraf = 0;
    const onScroll = () => {
      if (sraf) return;
      sraf = requestAnimationFrame(() => {
        sraf = 0;
        draw();
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });

    const resize = () => {
      renderer.setSize(el.clientWidth, el.clientHeight, false);
      uniforms.res.value.set(renderer.domElement.width / dpr, renderer.domElement.height / dpr);
      fit();
      draw();
    };
    // смена темы: бумага плавно перетекает в новый цвет
    let traf = 0;
    const offTheme = onTheme(() => {
      const from = uniforms.paperC.value.clone();
      const to = rgb(cssColor("--color-paper") || "#f1efea");
      const lift0 = uniforms.lift.value;
      const lift1 = document.documentElement.dataset.theme === "dark" ? LIFT_DARK : 0;
      const t0 = performance.now();
      cancelAnimationFrame(traf);
      const step = () => {
        const k = Math.min(1, (performance.now() - t0) / 700);
        const e = k * k * (3 - 2 * k);
        uniforms.paperC.value.lerpVectors(from, to, e);
        uniforms.lift.value = lift0 + (lift1 - lift0) * e;
        draw();
        if (k < 1) traf = requestAnimationFrame(step);
      };
      traf = requestAnimationFrame(step);
    });

    const ro = new ResizeObserver(resize);
    ro.observe(el);
    resize();

    return () => {
      if (typeof window.cancelIdleCallback === "function") window.cancelIdleCallback(idleId);
      window.clearTimeout(idleId);
      cancelAnimationFrame(sraf);
      cancelAnimationFrame(traf);
      ro.disconnect();
      offTheme();
      window.removeEventListener("scroll", onScroll);
      el.removeChild(renderer.domElement);
      renderer.dispose();
      geometry.dispose();
      material.dispose();
      blank.dispose();
      textures.forEach((t) => t.dispose());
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
