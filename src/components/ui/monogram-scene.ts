import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { gsap } from "gsap";
import { getTheme, onTheme } from "@/lib/theme";
import { isCovered, onCovered } from "@/lib/cover";
import { MDM_GLYPHS } from "./mdm-glyphs";

/**
 * 3D-часть подписи дома (monogram-3d.tsx подгружает её, когда до подвала долистали) — объёмная монограмма «MDM» (Three.js):
 * настоящие 3D-буквы из шрифта Gilda Display, выдавленные с мягкой фаской: лицевая сторона — полированный
 * кремовый мрамор под лаком, бока и фаска — золото. D стоит чуть впереди и ложится на обе M, как в логотипе.
 * Под буквами — мягкая тень; ниже — золотая надпись «MAISON DE MARI» (HTML, по ней пробегает блик).
 * Когда подпись входит в кадр, буквы по очереди поднимаются и разворачиваются к зрителю;
 * дальше чуть покачиваются и поворачиваются вслед за курсором. Кадры — только пока подпись видна.
 */

const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
// буквы заходят друг на друга: правая ножка первой M — спинка D, чаша D ложится на вторую M (единицы шрифта)
const X = [0, 974 - 370, 974 - 370 + 764 - 210];
const W = X[2] + 974;
const DEPTH = 110;

/** контур буквы из команд SVG (единицы шрифта, y вверх) */
function shapesOf(d: string) {
  const sp = new THREE.ShapePath();
  const t = d.split(/\s+/);
  for (let i = 0; i < t.length; ) {
    const c = t[i][0];
    const a = +t[i].slice(1);
    const n = (k: number) => +t[i + k];
    if (c === "M") {
      sp.moveTo(a, n(1));
      i += 2;
    } else if (c === "L") {
      sp.lineTo(a, n(1));
      i += 2;
    } else if (c === "Q") {
      sp.quadraticCurveTo(a, n(1), n(2), n(3));
      i += 4;
    } else if (c === "C") {
      sp.bezierCurveTo(a, n(1), n(2), n(3), n(4), n(5));
      i += 6;
    } else i += 1;
  }
  return sp.toShapes();
}

function softShadow() {
  const s = document.createElement("canvas");
  s.width = 512;
  s.height = 128;
  const x = s.getContext("2d")!;
  const g = x.createRadialGradient(256, 64, 0, 256, 64, 256);
  g.addColorStop(0, "rgba(70,52,36,0.42)");
  g.addColorStop(0.55, "rgba(70,52,36,0.16)");
  g.addColorStop(1, "rgba(70,52,36,0)");
  x.setTransform(1, 0, 0, 0.25, 0, 48);
  x.fillStyle = g;
  x.fillRect(0, 0, 512, 512);
  const t = new THREE.CanvasTexture(s);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** ставит монограмму в el; возвращает уборку */
export function mountMonogram(el: HTMLElement): () => void {
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const mouse = window.matchMedia("(pointer: fine)").matches;
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
  } catch {
    return () => {}; // без WebGL остаётся текстовая подпись
  }
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.0;
  const cv = renderer.domElement;
  cv.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block";
  el.appendChild(cv);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = env;
  pmrem.dispose();
  const camera = new THREE.PerspectiveCamera(20, 2, 0.01, 50);

  // материалы: лицо — мрамор под лаком, бока и фаска — золото
  const marble = new THREE.TextureLoader().load(`${BASE}/room/marble.webp`, () => draw());
  marble.colorSpace = THREE.SRGBColorSpace;
  marble.wrapS = marble.wrapT = THREE.RepeatWrapping;
  marble.repeat.set(1 / 1100, 1 / 1100); // UV лица — в единицах шрифта
  marble.anisotropy = 8;
  const face = new THREE.MeshPhysicalMaterial({ map: marble, color: "#fbf7f0", roughness: 0.22, clearcoat: 0.7, clearcoatRoughness: 0.12, envMapIntensity: 1.1 });
  const gold = new THREE.MeshStandardMaterial({ color: "#d9b46e", metalness: 1, roughness: 0.24, envMapIntensity: 1.25 });

  const root = new THREE.Group();
  scene.add(root);
  const letters: THREE.Group[] = [];
  const geos: THREE.BufferGeometry[] = [];
  (["M", "D", "M"] as const).forEach((ch, i) => {
    const geo = new THREE.ExtrudeGeometry(shapesOf(MDM_GLYPHS[ch].d), {
      depth: DEPTH,
      bevelEnabled: true,
      bevelThickness: 16,
      bevelSize: 9,
      bevelSegments: 6,
      curveSegments: 18,
    });
    geos.push(geo);
    const m = new THREE.Mesh(geo, [face, gold]);
    // D — впереди обеих M, чтобы ложиться на них
    m.position.set(X[i] - W / 2, 0, i === 1 ? DEPTH * 0.9 : 0);
    const g = new THREE.Group();
    g.add(m);
    root.add(g);
    letters.push(g);
  });
  root.scale.setScalar(1 / 1000);
  const capH = 0.66;
  root.position.y = -capH / 2;

  // мягкая тень под буквами
  const shTex = softShadow();
  const sh = new THREE.Mesh(new THREE.PlaneGeometry(W / 1000 + 0.6, 0.5), new THREE.MeshBasicMaterial({ map: shTex, transparent: true, depthWrite: false, toneMapped: false }));
  sh.rotation.x = -Math.PI / 2;
  sh.position.set(0, -capH / 2 - 0.012, DEPTH / 2000);
  scene.add(sh);

  const themeK = () => {
    const dark = getTheme() === "dark";
    face.color.set(dark ? "#d8cfc2" : "#fbf7f0");
    (sh.material as THREE.MeshBasicMaterial).opacity = dark ? 0.9 : 1;
  };
  themeK();

  // движение: появление (rise 0…1 на каждую букву), покачивание и поворот за курсором
  const state = { rise: letters.map(() => (reduce ? 1 : 0)) };
  const aim = { x: 0, y: 0 };
  const cur = { x: 0, y: 0 };
  let visible = false;
  let raf = 0;
  let t0 = performance.now();
  let shown = reduce;
  // вращение рукой (палец или мышь): пока держишь — 1:1, отпустил — докручивается и встаёт лицом
  let spin = 0;
  let spinAim = 0;
  let drag: { x: number; spin: number; last: number; t: number; v: number } | null = null;

  const resize = () => {
    const w = el.clientWidth;
    const h = el.clientHeight;
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // вся монограмма по ширине с полями, чуть сверху — видна тень на «полке»
    const t = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const dist = Math.max((W / 1000) * 0.6 / (t * camera.aspect), (capH * 0.9) / t);
    camera.position.set(0, dist * 0.09, dist);
    camera.lookAt(0, -0.02, 0);
    camera.updateProjectionMatrix();
    draw();
  };

  const frame = (now: number) => {
    raf = 0;
    if (!visible || isCovered() || document.hidden) return;
    const time = (now - t0) / 1000;
    const k = 1 - Math.exp(-0.06 * 16);
    cur.x += (aim.x - cur.x) * k;
    cur.y += (aim.y - cur.y) * k;
    const sway = reduce ? 0 : Math.sin(time * 0.35) * 0.07;
    // за пальцем — почти сразу, после отпускания — мягко, как тяжёлая латунь
    spin += (spinAim - spin) * (drag ? 0.5 : 0.07);
    root.rotation.set(cur.y * 0.1, cur.x * 0.32 + sway + spin, 0);
    letters.forEach((g, i) => {
      const r = state.rise[i];
      const e = r;
      g.position.y = (1 - e) * -260;
      g.rotation.y = (1 - e) * (i === 1 ? 0.9 : -0.9);
      g.visible = r > 0.001;
    });
    renderer.render(scene, camera);
    if (!reduce || drag || Math.abs(spinAim - spin) > 1e-3) raf = requestAnimationFrame(frame);
  };
  function draw() {
    if (!raf) raf = requestAnimationFrame(frame);
  }

  const appear = () => {
    if (shown) return;
    shown = true;
    letters.forEach((_, i) =>
      gsap.to(state.rise, { [i]: 1, duration: 2.2, delay: i * 0.22, ease: "power3.out", onUpdate: draw }),
    );
  };

  const io = new IntersectionObserver(
    ([e]) => {
      visible = e.isIntersecting;
      if (visible) {
        t0 = performance.now() - 1000;
        draw();
        if (e.intersectionRatio > 0.3) appear();
      }
    },
    { threshold: [0, 0.3] },
  );
  io.observe(el);
  const ro = new ResizeObserver(resize);
  ro.observe(el);
  const onPointer = (e: PointerEvent) => {
    if (!visible) return;
    const r = el.getBoundingClientRect();
    aim.x = Math.max(-1, Math.min(1, (e.clientX - (r.left + r.width / 2)) / (r.width * 0.6)));
    aim.y = Math.max(-1, Math.min(1, (e.clientY - (r.top + r.height / 2)) / r.height));
  };
  if (mouse && !reduce) window.addEventListener("pointermove", onPointer, { passive: true });

  const TURN = Math.PI * 2;
  const onDown = (e: PointerEvent) => {
    if (e.button > 0) return;
    el.setPointerCapture(e.pointerId);
    drag = { x: e.clientX, spin: spinAim, last: e.clientX, t: e.timeStamp, v: 0 };
    el.style.cursor = "grabbing";
    draw();
  };
  const onMove = (e: PointerEvent) => {
    if (!drag) return;
    // полный оборот — примерно на ширину монограммы
    spinAim = drag.spin + ((e.clientX - drag.x) / el.clientWidth) * TURN;
    const dt = e.timeStamp - drag.t;
    if (dt > 0) drag.v = drag.v * 0.6 + (((e.clientX - drag.last) / el.clientWidth) * TURN * 1000 * 0.4) / dt;
    drag.last = e.clientX;
    drag.t = e.timeStamp;
    draw();
  };
  const onUp = () => {
    if (!drag) return;
    // бросок с разгона докручивает дальше, но встаёт всегда лицом
    spinAim = Math.round((spinAim + drag.v * 0.35) / TURN) * TURN;
    drag = null;
    el.style.cursor = "";
    draw();
  };
  el.addEventListener("pointerdown", onDown);
  el.addEventListener("pointermove", onMove);
  el.addEventListener("pointerup", onUp);
  el.addEventListener("pointercancel", onUp);
  const offTheme = onTheme(() => {
    themeK();
    draw();
  });
  const offCover = onCovered((c) => {
    if (!c) draw();
  });
  const onVis = () => draw();
  document.addEventListener("visibilitychange", onVis);
  resize();

  return () => {
    cancelAnimationFrame(raf);
    io.disconnect();
    ro.disconnect();
    offTheme();
    offCover();
    document.removeEventListener("visibilitychange", onVis);
    window.removeEventListener("pointermove", onPointer);
    el.removeEventListener("pointerdown", onDown);
    el.removeEventListener("pointermove", onMove);
    el.removeEventListener("pointerup", onUp);
    el.removeEventListener("pointercancel", onUp);
    gsap.killTweensOf(state.rise);
    geos.forEach((g) => g.dispose());
    sh.geometry.dispose();
    (sh.material as THREE.Material).dispose();
    shTex.dispose();
    marble.dispose();
    face.dispose();
    gold.dispose();
    env.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
    cv.remove();
  };
}
