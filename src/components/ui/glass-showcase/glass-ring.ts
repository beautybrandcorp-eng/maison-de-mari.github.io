import * as THREE from "three";
import { buildBottle, HT, softboxEnv, type Bottle3DSpec } from "./bottle3d";
import { buildPhotoBottle } from "./photo-bottle";
import { TurnTable } from "./turntable";
import { MEDAL_RING, Rotunda } from "./rotunda";
import { getTheme, onTheme } from "@/lib/theme";
import { isCovered, onCovered } from "@/lib/cover";
import type { PhotoBottleData } from "@/data/photo-bottles";
import { FRONT_ONLY } from "@/data/aromas";

/** флакон витрины: стеклянный 3D (Bottle3DSpec) или фото-флакон с листа снимков */
export type RingSpec = Bottle3DSpec | { photo: PhotoBottleData };
type RingBottle = {
  scene: THREE.Scene;
  state: { ttx: number; ttz: number; yaw: number };
  step(dt: number): void;
  energy(): number;
  dispose(): void;
  setLiquid?(on: boolean): void;
};
const widthOf = (s: RingSpec) =>
  "photo" in s ? ((Math.max(...s.photo.rows.map((r) => r[1])) * 2) / s.photo.size[1]) * HT : s.shape.aspect * HT;
/** половина глубины флакона (от ряда кольца к воде по радиусу) */
const depthOf = (s: RingSpec) =>
  "photo" in s ? (Math.max(...s.photo.rows.map((r) => r[2])) / s.photo.size[1]) * HT : (s.shape.aspect * HT * (s.shape.body.depth ?? 0.6)) / 2;

/**
 * Круглая витрина на фотореалистичных стеклянных флаконах (Three.js).
 * Флаконы стоят по кругу на подставках стола-карусели (turntable.ts) в гипсовой ротонде (rotunda.ts) лицом наружу;
 * в покое стол сам медленно вращается, его крутят пальцем/мышью с инерцией.
 * Когда кольцо разгоняется, флаконы чуть кренятся и жидкость в них раскачивается, потом успокаивается.
 * Выбор флакона — кольцо доворачивает его к зрителю, камера подъезжает.
 * Пока кольцо трогают — до 60 кадров в секунду; в покое вода живёт в ~30 кадрах (на телефоне ~24);
 * вне экрана и на скрытой вкладке — ни одного кадра. При «уменьшить движение» в покое кадров нет.
 * Тот же интерфейс, что у PerfumeRing: select, turn, dispose + события.
 */

export type GlassRingEvents = {
  onFront: (i: number) => void;
  onPick: (i: number) => void;
  onEmpty: () => void;
  onReady: () => void;
  /** кадры не успевают — пора на лёгкий режим (вызывается один раз) */
  onSlow?: () => void;
};

const BG = new THREE.Color("#f5f1ea");
const FOV = 30;
/** скорость вращения стола в покое, рад/с (≈ 80 с на оборот) */
const AUTO = 0.08;
/** в арке на главной — чуть живее (≈ 60 с на оборот) и сразу с загрузки */
const HERO_AUTO = 0.1;

export class GlassRing {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 200);
  // spin — свой поворот флакона (крутят в крупном плане), spinV — его инерция; spread — насколько отодвинут в сторону
  private bottles: { b: RingBottle; g: THREE.Group; box: THREE.Box3; fo: boolean; spin: number; spinV: number; spread: number; lift: number; landed: boolean; rose: boolean; refl: THREE.Mesh[]; under: { o: THREE.Object3D; y: number; m: THREE.Material | null; op: number }[] }[] = [];
  /** появление: флаконы по очереди спускаются сверху в воду (−1 — ещё не началось) */
  private introT = -1;
  private spinning = false; // тянут открытый флакон, а не кольцо
  private env: THREE.Texture;
  private R: number;
  private step: number;
  private n: number;
  /** мест на кольце: не меньше трёх — при двух флаконах второй иначе стоит точно за первым */
  private slots: number;
  /** масштаб флаконов на кольце: при многих флаконах — меньше, чтобы им было просторно */
  private S: number;
  private extra: { dispose(): void }[] = [];
  private living: TurnTable;
  /** зал вокруг стола; на главной его нет — там только стол с флаконами на фоне страницы */
  private room: Rotunda | null = null;
  /** радиус подставки под каждым флаконом */
  private standR: number[];
  /** стол-карусель: текущая скорость самовращения и сколько секунд витрину не трогают */
  private autoW = 0;
  private idleT = 0;
  private autoOnly = false;
  /** вода живёт и в покое (нет «уменьшить движение») */
  private alive: boolean;
  private touch: boolean;
  private calm = false;
  /** сколько секунд ничего не происходит; после ~5 с вода плавно затихает и кадры прекращаются */
  private still = 0;
  /** скорость «жизни» воды и лепестков: 1 — живёт, 0 — замерла */
  private pace = 1;
  /** отражение перерисовать ещё раз (после движения флаконов) */
  private reflDirty = true;
  private wakeT = 0;
  private wakeI = 0;
  private dropT = 2;
  private spinT = 0;
  private dropAt = -1;
  private hoverI: number | null = null;
  private stirAt: { x: number; z: number; t: number } | null = null;
  private hitP = new THREE.Vector3();
  private offTheme: () => void;
  private offCover: () => void;
  private ema = 16;
  private busyFrames = 0;
  private slowSent = false;
  /** чёткие листы снимков: грузятся только для флакона в крупном плане и того, на который смотрим изнутри */
  private hd = new Map<number, { tex: THREE.Texture | null; used: number }>();
  private hdSrc = new Map<number, { url: string; pb: { setPic(t: THREE.Texture): void; pic: THREE.Texture } }>();
  private loader = new THREE.TextureLoader();
  /** главная: фото флаконов ещё грузятся — кадры не рисуем */
  private waiting = false;
  /** раскрытие витрины прокруткой: цель (от ScrollTrigger) и плавное текущее значение, 0 … 1 */
  private unfoldT = 0;
  /** флакон выбран изнутри витрины: только карточка — кольцо и камера стоят, соседи не расходятся */
  private peek = false;
  /** куда флаконы смотрят при спуске внутрь: камера снаружи (до спуска) и в центре кольца (после), доля спуска */
  private camOut = new THREE.Vector3();
  private camIn = new THREE.Vector3();
  private descent = 0;
  private unfold = 0;
  /** кольцо остановлено на время «внутрь витрины»; psi — куда смотрит камера из центра */
  private frozen = false;
  private psi = Math.PI;
  private q = new THREE.Vector3();
  private cp = new THREE.Vector3();

  private ring = 0;
  private vel = 0;
  private target: number | null = null;
  private front = -1;
  private sel: number | null = null;
  private focus = 0;
  private portrait = false;
  private base = { pos: new THREE.Vector3(), look: new THREE.Vector3() };
  private near = { pos: new THREE.Vector3(), look: new THREE.Vector3() };
  private look = new THREE.Vector3();

  private down = false;
  private dragging = false;
  private startX = 0;
  private prevX = 0;
  private prevT = 0;
  private hover: { i: number; px: number; py: number } | null = null;
  private ray = new THREE.Raycaster();
  private ndc = new THREE.Vector2();

  private raf = 0;
  private last = 0;
  private lastDraw = 0;
  /** экран: средний интервал между его кадрами (мс), время прошлого кадра экрана, сколько их прошло с нашего кадра */
  private vs = 16.7;
  private tickAt = 0;
  private ticks = 0;
  private odd = 0;
  private force = true;
  private visible = true;
  private disposed = false;
  private ro: ResizeObserver;
  private io: IntersectionObserver;

  /**
   * lite — слабая видеокарта или телефон: меньше пикселей (бюджет ~2.2 Мп против ~4.5 Мп), без сглаживания на ПК,
   * отражение в воде мельче, в покое ~24 кадра. Внешне почти то же, а нагрузка в разы меньше.
   */
  constructor(
    private host: HTMLElement,
    specs: RingSpec[],
    private ev: GlassRingEvents,
    private root = "",
    private lite = false,
    /**
     * hero — витрина на главной: тот же стол, но без появления (флаконы уже стоят) и без зала —
     * только круглый стол с флаконами на фоне страницы, целиком в кадре.
     */
    private hero = false,
  ) {
    this.n = specs.length;
    this.slots = Math.max(3, this.n);
    // на главной стол виден целиком и мелко — флаконы на нём крупнее, чтобы читались этикетки
    this.S = this.n > 3 ? (hero ? 0.76 : 0.68) : 1;
    this.step = (Math.PI * 2) / this.slots;
    const touch = (this.touch = window.matchMedia("(pointer: coarse)").matches);
    this.alive = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // сглаживание краёв и на телефоне: мобильные видеокарты делают его почти бесплатно, а без него флаконы «рваные»
    // сглаживание: на мобильных видеокартах почти бесплатно; на слабой видеокарте ПК (большой экран) — дорого
    // сглаживание краёв всегда: без него тонкие золотые линии вращающегося стола «мерцают» лесенкой
    const r = (this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" }));
    // проверка шейдеров нужна только при разработке: она останавливает страницу, пока видеокарта их собирает
    r.debug.checkShaderErrors = process.env.NODE_ENV !== "production";
    r.setClearColor(0x000000, 0); // прозрачный — за витриной виден фон страницы (сетка)
    // на телефоне кольцо по ширине экрана и флаконы мелкие — рисуем в 2× (было 1.5×, выходило мыльно)
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, touch ? 2 : 1.75));
    r.toneMapping = THREE.NeutralToneMapping;
    r.toneMappingExposure = 1.05;
    const cv = r.domElement;
    cv.setAttribute("role", "img");
    cv.setAttribute("aria-label", "Круглая витрина ароматов в стекле: потяните в сторону, чтобы повернуть, нажмите на флакон, чтобы открыть");
    cv.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:pan-y;cursor:grab;outline:none";
    host.appendChild(cv);

    this.env = softboxEnv(r);
    this.scene.environment = this.env;

    // флаконы по кругу: радиус — чтобы соседние не касались
    const sizes = specs.map(widthOf);
    const maxW = Math.max(...sizes);
    const avgW = sizes.reduce((x, y) => x + y, 0) / sizes.length;
    // мало флаконов — просторно; много — по средней ширине, чтобы кольцо не разрасталось из-за самых широких
    const gap = this.n <= 3 ? maxW * 1.6 : avgW * 1.3;
    this.R = Math.max(maxW * 1.05, gap / (2 * Math.sin(this.step / 2)));
    // канал воды: флаконы стоят посередине, по бокам — место для лепестков
    const dh = Math.max(...specs.map(depthOf)) * this.S;
    // стол-карусель: гипсовая столешница, у каждого флакона своя подставка; вокруг — белая гипсовая ротонда
    // анизотропия 16: каннелюры и кольца под острым углом остаются чёткими, без ряби
    const aniso = Math.min(16, r.capabilities.getMaxAnisotropy());
    const wake = () => {
      this.force = true;
      this.loop();
    };
    // на главной тень стола теснее (ореол вокруг не съедает место в кадре — стол крупнее)
    this.living = new TurnTable({ R: this.R, half: dh + Math.max(0.75, HT * this.S * 0.22), bh: HT * this.S, n: this.n, base: this.root, aniso, onLoad: wake, shadow: hero ? 2.15 : 2.5 });
    this.scene.add(this.living.group);
    // медальон пола: внутреннее кольцо — сразу за цоколем стола, точно вокруг его оси
    const Rm = (this.living.Rt * 1.1) / MEDAL_RING;
    // зал просторный: стол стоит посередине, между медальоном и стенами — свободный гипсовый пол;
    // на главной зала нет: круглый стол с флаконами стоит прямо на фоне страницы
    if (!this.hero) {
      this.room = new Rotunda({ Rw: this.living.Rt * 3.3, Rm, yFloor: this.living.yFloor, base: this.root, aniso, onLoad: wake, title: true, small: touch });
      this.scene.add(this.room.group);
      this.scene.fog = this.room.fog;
      this.room.setDark(getTheme() === "dark", true);
    }
    // подставка — чуть шире флакона, но не шире половины промежутка до соседа
    const chord = 2 * this.R * Math.sin(this.step / 2);
    this.standR = specs.map((s) => Math.min(chord * 0.44, Math.max(0.45, widthOf(s) * this.S * 0.5 * 1.16)));
    // тема: подиум и вода перекрашиваются плавно
    this.living.setDark(getTheme() === "dark", true);
    // под окном аромата витрины не видно — не рисуем; окно закрыли — сразу кадр
    this.offCover = onCovered((c) => {
      if (!c) {
        this.force = true;
        this.loop();
      }
    });
    this.offTheme = onTheme(() => {
      this.living.setDark(getTheme() === "dark");
      this.room?.setDark(getTheme() === "dark");
      this.force = true;
      this.loop();
    });

    const loader = new THREE.TextureLoader();
    let pending = specs.reduce((n, s) => n + ("photo" in s ? 2 : (s.label ? 1 : 0) + (s.photoCap ? 1 : 0)), 0);
    // на главной, пока фото флаконов грузятся, виден готовый кадр стола — живой до конца загрузки не рисуем
    this.waiting = this.hero && pending > 0;
    const done = () => {
      if (--pending === 0) {
        this.waiting = false;
        this.ev.onReady();
        if (this.introT < 0) this.introT = this.hero ? 20 : 0;
        if (this.hero && this.alive) {
          this.idleT = 3;
          this.autoW = HERO_AUTO;
        }
      }
      this.force = true;
      this.loop();
    };
    if (!pending)
      queueMicrotask(() => {
        this.ev.onReady();
        this.introT = this.hero ? 20 : 0;
        this.loop();
      });
    const tload = (url: string, srgb: boolean) => {
      // фото уходят в видеокарту по одному, по мере загрузки, — а не все разом в первом кадре (страница замирала)
      const t: THREE.Texture = loader.load(
        `${this.root}${url}`,
        () => {
          if (!this.disposed) this.renderer.initTexture(t);
          done();
        },
        undefined,
        done,
      );
      if (srgb) t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 8;
      this.extra.push(t);
      return t;
    };
    specs.forEach((spec) => {
      if ("photo" in spec) {
        const pb = buildPhotoBottle(spec.photo, HT, tload(spec.photo.sheet, true), tload(spec.photo.glass, false));
        this.hdSrc.set(this.bottles.length, { url: `${this.root}/sheets-hd/${spec.photo.slug}.webp`, pb });
        const g = new THREE.Group();
        g.scale.setScalar(this.S);
        [...pb.scene.children].forEach((c) => g.add(c));
        this.scene.add(g);
        const refl = this.living.mirror(g);
        // fo — есть только настоящий снимок спереди: флакон всегда лицом, без ручного вращения (как на полках)
        this.bottles.push({ b: pb, g, box: new THREE.Box3(), fo: FRONT_ONLY.has(spec.photo.slug), spin: 0, spinV: 0, spread: 0, lift: 0, landed: false, rose: false, refl, under: this.underOf(g) });
        return;
      }
      let tex: THREE.Texture | undefined;
      if (spec.label) {
        tex = loader.load(`${this.root}${spec.label}`, done, undefined, done);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = 8;
        this.extra.push(tex);
      }
      let capTex: THREE.Texture | undefined;
      if (spec.photoCap) {
        capTex = loader.load(`${this.root}${spec.photoCap.src}`, done, undefined, done);
        capTex.colorSpace = THREE.SRGBColorSpace;
        capTex.anisotropy = 8;
        this.extra.push(capTex);
      }
      const b = buildBottle(spec, BG, this.env, tex, capTex);
      b.state.yaw = 0;
      b.step(0.016);
      // всё содержимое сцены флакона (флакон, тень, каустика) — в одну группу на кольце
      const g = new THREE.Group();
      g.scale.setScalar(this.S);
      [...b.scene.children].forEach((c) => g.add(c));
      this.scene.add(g);
      const refl = this.living.mirror(g);
      this.bottles.push({ b, g, box: new THREE.Box3(), fo: false, spin: 0, spinV: 0, spread: 0, lift: 0, landed: false, rose: false, refl, under: this.underOf(g) });
    });

    // «уменьшить движение» — флаконы сразу на местах
    if (!this.alive || this.hero) this.bottles.forEach((x) => (x.landed = true));

    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(host);
    this.io = new IntersectionObserver(([e]) => {
      this.visible = e.isIntersecting;
      if (this.visible) {
        this.force = true;
        this.loop();
      }
    });
    this.io.observe(host);
    cv.addEventListener("pointerdown", this.onDown);
    cv.addEventListener("pointermove", this.onMove);
    cv.addEventListener("pointerup", this.onUp);
    cv.addEventListener("pointercancel", this.onCancel);
    cv.addEventListener("pointerleave", this.onLeave);
    if (this.lite) this.applyLite();
    this.resize();
  }

  /** тень и блик под флаконом: на столе-карусели тень даёт подставка — свои тени флаконов скрыты */
  private underOf(g: THREE.Group) {
    return g.children.slice(1).map((o) => {
      o.visible = false;
      const m = (o as THREE.Mesh).material;
      const mat = m && !Array.isArray(m) ? (m as THREE.Material) : null;
      return { o, y: o.position.y, m: mat, op: mat ? mat.opacity : 1 };
    });
  }

  private resize() {
    const w = this.host.clientWidth;
    const h = this.host.clientHeight;
    if (!w || !h) return;
    // узкий экран (телефон, узкое окно): кольцо целиком по ширине, флаконы мелкие — рисуем вдвое плотнее
    // и даём браузеру ужать: края гладкие, мелкие детали чище. На широком хватает плотности экрана (до 1.75×).
    const dpr = window.devicePixelRatio || 1;
    const want = w < 760 ? 2 : Math.min(dpr, this.touch ? 2 : 1.75);
    // бюджет пикселей: на большом экране со слабой видеокартой не рисуем 4–11 Мп за кадр
    const budget = (this.lite ? 3 : 5) * 1e6;
    // не ниже плотности экрана (1×): иначе картинку растягивает браузер — мыло и мерцание на тонких линиях
    this.renderer.setPixelRatio(Math.max(1, Math.min(want, Math.sqrt(budget / (w * h)))));
    this.renderer.setSize(w, h, false);
    this.living.setSize(this.renderer.domElement.width, this.renderer.domElement.height, this.lite ? 0.33 : 0.5);
    const aspect = w / h;
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
    this.portrait = !this.hero && aspect < 0.85;
    const t = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
    const span = this.R + HT * 0.45;
    if (this.hero) {
      // главная: весь круглый стол целиком (без зала), чуть сверху — чтобы читался круг;
      // по ширине — стол с флаконами и мягкая тень на полу, по высоте — от тени до верха дальних флаконов
      const lv = this.living;
      // угол камеры — по форме кадра: в высоком кадре смотрим выше, круг стола занимает и высоту, а не только ширину.
      // На компьютере (кадр почти квадратный, 0,8–1,25) угол один — 34,4°, как на заглушке vitrina-stol-4.webp:
      // живой стол появляется на месте кадра той же формы на любой ширине окна, без «подрастания»
      const el = THREE.MathUtils.degToRad(aspect < 1.4 ? 34.4 : THREE.MathUtils.clamp(26 + (1.5 - aspect) * 20, 22, 36));
      const top = HT * this.S * 1.04;
      const p = new THREE.Vector3();
      let dist = (lv.Rt * 2.2) / t;
      let ly = lv.yFloor * 0.4;
      for (let k = 0; k < 40; k++) {
        this.camera.position.set(0, ly + Math.sin(el) * dist, Math.cos(el) * dist);
        this.camera.lookAt(0, ly, 0);
        this.camera.updateMatrixWorld();
        let wx = 0;
        let y0 = Infinity;
        let y1 = -Infinity;
        for (let j = 0; j < 48; j++) {
          const a = (j / 48) * Math.PI * 2;
          const sx = Math.sin(a);
          const cz = Math.cos(a);
          // [радиус, высота, предел по краю кадра]: верх флаконов, край столешницы, цоколь — с полем;
          // мягкая тень на полу — целиком, до самого края (обрезанная краем холста, она видна прямоугольником)
          for (const [r, y, m] of [
            [this.R, top, 0.95],
            [lv.Rt, 0, 0.95],
            [lv.Rt, lv.yFloor, 0.95],
            [lv.Rs * 0.97, lv.yFloor, 1],
          ]) {
            p.set(sx * r, y, cz * r).project(this.camera);
            wx = Math.max(wx, Math.abs(p.x) / m);
            y0 = Math.min(y0, p.y / m);
            y1 = Math.max(y1, p.y / m);
          }
        }
        const need = Math.max(wx, (y1 - y0) / 2);
        // по высоте: если остаётся запас — стол ближе к низу кадра (к кнопке под ним), иначе посередине
        const want = -Math.max(0, 1 - (y1 - y0) / 2) * 0.6;
        const off = (y1 + y0) / 2 - want;
        ly += off * dist * t * 0.9;
        if (Math.abs(need - 1) < 0.004 && Math.abs(off) < 0.005) break;
        dist *= need;
      }
      this.base.pos.copy(this.camera.position);
      this.base.look.set(0, ly, 0);
    } else if (this.portrait && this.n > 3) {
      // телефон: всё кольцо целиком, тот же вид, что на компьютере, — по ширине экрана с небольшим полем
      const ro = this.living.ro + 0.3;
      const p = new THREE.Vector3();
      let dist = (HT * 1.35) / t;
      for (let k = 0; k < 120; k++) {
        this.camera.position.set(0, HT * 0.5 + dist * 0.22, dist);
        this.camera.lookAt(0, HT * 0.3, 0);
        this.camera.updateMatrixWorld();
        let wide = 0;
        // край обода по кругу (ближние точки проецируются шире дальних)
        for (let j = 0; j < 24; j++) {
          const a = (j / 24) * Math.PI * 2;
          wide = Math.max(wide, Math.abs(p.set(Math.sin(a) * ro, 0, Math.cos(a) * ro).project(this.camera).x));
        }
        if (wide <= 0.96) break;
        dist *= 1.02;
      }
      this.base.pos.set(0, HT * 0.5 + dist * 0.22, dist);
      this.base.look.set(0, HT * 0.3, 0);
    } else {
      let dist = Math.max(span / (t * aspect) + this.R * 0.5, (HT * 1.35) / t);
      // широкий экран: отодвигаем камеру, пока передний флакон не окажется выше подписи внизу
      const front = new THREE.Vector3();
      for (let k = 0; k < 40; k++) {
        this.camera.position.set(0, HT * 0.5 + dist * 0.22, dist);
        this.camera.lookAt(0, HT * 0.3, 0);
        this.camera.updateMatrixWorld();
        if (front.set(0, 0, this.R + HT * 0.1).project(this.camera).y >= -0.5) break;
        dist *= 1.04;
      }
      this.base.pos.set(0, HT * 0.5 + dist * 0.22, dist);
      this.base.look.set(0, HT * 0.3, 0);
    }
    // зал под кадр: карниз ниш — у верхнего края кадра над дальней стеной; дымка — сразу за столом
    this.camera.position.copy(this.base.pos);
    this.camera.lookAt(this.base.look);
    this.camera.updateMatrixWorld();
    if (this.room) {
      this.ndc.set(0, 1);
      this.ray.setFromCamera(this.ndc, this.camera);
      const far = this.room.Rw;
      const rd = this.ray.ray.direction;
      const yTop = this.base.pos.y + (rd.y * (this.base.pos.z + far)) / Math.max(0.05, -rd.z);
      // карниз с высеченной надписью — ниже шапки сайта, над ним гладкая стена
      this.room.fit(Math.min(far * 1.6, Math.max(far * 0.2, (yTop - this.living.yFloor) * 0.78)));
      const bd = this.base.pos.length();
      this.room.setFog(bd + this.living.Rt, bd + far * 7);
    }

    // крупный план: флакон слева от карточки (компьютер) или над ней (телефон)
    const bh = HT * this.S; // высота флакона на кольце
    if (this.portrait) {
      // телефон: карточка занимает нижнюю половину экрана — флакон целиком в верхней части,
      // между шапкой (верх ≈ +0.74) и карточкой (низ флакона ≈ +0.08)
      let nd = bh * 5;
      let ly = bh * 0.2;
      const top = new THREE.Vector3();
      const foot = new THREE.Vector3();
      for (let k = 0; k < 8; k++) {
        this.camera.position.set(0, bh * 0.55, this.R + nd);
        this.camera.lookAt(0, ly, this.R);
        this.camera.updateMatrixWorld();
        const yt = top.set(0, bh * 1.02, this.R).project(this.camera).y;
        const yb = foot.set(0, 0, this.R).project(this.camera).y;
        nd *= (yt - yb) / 0.66;
        ly += ((yt + yb) / 2 - 0.41) * nd * t;
      }
      this.near.pos.set(0, bh * 0.55, this.R + nd);
      this.near.look.set(0, ly, this.R);
    } else {
      const nd = bh * 2.3;
      const shift = bh * 0.32;
      this.near.pos.set(shift, bh * 0.6, this.R + nd);
      this.near.look.set(shift, bh * 0.46, this.R);
    }
    this.force = true;
    this.loop();
  }

  // ───────────────────────── снаружи

  /** переход в лёгкий режим на ходу — без пересоздания витрины (иначе флаконы заново падают сверху) */
  setLite(lite: boolean) {
    if (lite === this.lite) return;
    this.lite = lite;
    this.applyLite();
    this.resize();
  }

  /** лёгкий режим: без жидкости во флаконах и без лепестков на воде */
  private applyLite() {
    this.bottles.forEach((x) => x.b.setLiquid?.(!this.lite));
    this.living.setPetals(!this.lite);
    this.force = true;
  }

  select(i: number | null) {
    this.sel = i;
    this.vel = 0;
    this.peek = i !== null && this.unfoldT > 0.02;
    if (i === null) {
      this.target = null;
    } else if (this.peek) {
      // изнутри: флакон уже перед глазами — кольцо не поворачиваем, у основания расходится круг
      this.dropAt = this.living.time + 0.1;
    } else {
      const want = -i * this.step;
      this.target = want + Math.PI * 2 * Math.round((this.ring - want) / (Math.PI * 2));
      // флакон доехал вперёд — от него по воде расходится круг
      this.dropAt = this.living.time + 0.75;
    }
    this.loop();
  }

  /**
   * Прогресс прокрутки 0 … 1 (ScrollTrigger, scrub): 0 — овал сверху; дальше камера опускается в центр кольца,
   * флаконы поворачиваются к ней лицом, и прокрутка ведёт взгляд по кругу; обратно — тот же путь до овала.
   */
  setUnfold(p: number) {
    const t = Math.min(1, Math.max(0, p));
    // прокрутили — открытая карточка закрывается (её флакон уходит из вида)
    if (t !== this.unfoldT && t > 0.001 && this.sel !== null) this.ev.onEmpty();
    this.unfoldT = t;
    this.loop();
  }

  turn(d: number) {
    if (this.sel !== null || this.unfold > 0.001) return;
    const from = this.target ?? this.ring;
    let t = Math.round(from / this.step) * this.step - d * this.step;
    // пустые места кольца пропускаем
    for (let k = 0; k < this.slots && this.slotAt(t) >= this.n; k++) t -= d * this.step;
    this.target = t;
    this.vel = 0;
    this.loop();
  }

  private slotAt(ring: number) {
    return ((Math.round(-ring / this.step) % this.slots) + this.slots) % this.slots;
  }

  /** чёткий лист для флакона i (и не больше 6 таких сразу — память видеокарты на телефоне) */
  private wantHD(i: number) {
    const src = this.hdSrc.get(i);
    if (!src) return;
    const have = this.hd.get(i);
    if (have) {
      have.used = performance.now();
      return;
    }
    const rec = { tex: null as THREE.Texture | null, used: performance.now() };
    this.hd.set(i, rec);
    this.loader.load(src.url, (t) => {
      if (this.disposed || this.hd.get(i) !== rec) return t.dispose();
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 8;
      rec.tex = t;
      src.pb.setPic(t);
      this.force = true;
      this.loop();
    });
    if (this.hd.size > 6) {
      // самый давно не нужный — обратно на обычный лист
      let old = -1;
      let t0 = Infinity;
      this.hd.forEach((r, k) => {
        if (k !== i && r.used < t0) {
          t0 = r.used;
          old = k;
        }
      });
      const r = this.hd.get(old);
      if (r) {
        this.hdSrc.get(old)?.pb.setPic(this.hdSrc.get(old)!.pb.pic);
        r.tex?.dispose();
        this.hd.delete(old);
      }
    }
  }

  // ───────────────────────── указатель

  private pick(e: PointerEvent): number | null {
    const r = this.renderer.domElement.getBoundingClientRect();
    this.ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    this.ray.setFromCamera(this.ndc, this.camera);
    let best: number | null = null;
    let bestD = Infinity;
    const hit = new THREE.Vector3();
    this.bottles.forEach((x, i) => {
      if (this.ray.ray.intersectBox(x.box, hit)) {
        const d = hit.distanceTo(this.ray.ray.origin);
        if (d < bestD) {
          bestD = d;
          best = i;
        }
      }
    });
    return best;
  }

  private onDown = (e: PointerEvent) => {
    if (e.button !== 0) return;
    this.down = true;
    this.dragging = false;
    this.startX = this.prevX = e.clientX;
    this.prevT = performance.now();
    this.vel = 0;
    // касание воды мимо флаконов — круг
    if (this.pick(e) === null) {
      const w = this.living.hit(this.ray.ray, this.hitP);
      if (w) this.living.ripple(w.x, w.z, 0.9);
    }
    this.loop();
  };

  private onMove = (e: PointerEvent) => {
    if (this.down) {
      if (!this.dragging && Math.abs(e.clientX - this.startX) > 7 && this.unfold < 0.001) {
        this.dragging = true;
        // первые 7 px (порог «это не нажатие») не догоняем одним кадром — иначе кольцо в начале движения делает рывок
        this.prevX = e.clientX;
        this.prevT = performance.now();
        this.spinning = this.sel !== null;
        if (!this.spinning) this.target = null;
        this.renderer.domElement.setPointerCapture(e.pointerId);
        this.renderer.domElement.style.cursor = "grabbing";
      }
      if (this.dragging) {
        const now = performance.now();
        const dt = Math.max(8, now - this.prevT) / 1000;
        if (this.spinning && this.sel !== null) {
          // крутим открытый флакон вокруг своей оси
          const x = this.bottles[this.sel];
          const da = x.fo ? 0 : ((e.clientX - this.prevX) / this.host.clientWidth) * Math.PI * (this.portrait ? 3 : 2.4);
          x.spin += da;
          x.spinV = x.spinV * 0.6 + (da / dt) * 0.4;
        } else {
          const da = ((e.clientX - this.prevX) / this.host.clientWidth) * Math.PI * (this.portrait ? 2.2 : 1.5);
          this.ring += da;
          this.vel = this.vel * 0.6 + (da / dt) * 0.4;
        }
        this.prevX = e.clientX;
        this.prevT = now;
        this.loop();
      }
      return;
    }
    if (e.pointerType === "touch") return;
    // наведение: флакон под курсором чуть наклоняется к нему, жидкость качается
    const i = this.pick(e);
    const r = this.renderer.domElement.getBoundingClientRect();
    this.hover = i === null ? null : { i, px: ((e.clientX - r.left) / r.width - 0.5) * 2, py: ((e.clientY - r.top) / r.height - 0.5) * 2 };
    // навели на новый флакон — у его основания дрогнула вода
    if (i !== null && i !== this.hoverI && this.sel === null) {
      const p = this.bottles[i].g.position;
      this.living.ripple(p.x, p.z, 0.45);
    }
    this.hoverI = i;
    // мышь скользит над водой — за ней круги, лепестки отплывают
    const w = i === null ? this.living.hit(this.ray.ray, this.hitP) : null;
    if (w) {
      const t = this.living.time;
      const s = this.stirAt;
      const d = s ? Math.hypot(w.x - s.x, w.z - s.z) : 1;
      if (d > 0.32 || (s && t - s.t > 0.4 && d > 0.05)) {
        const dt = s ? Math.max(0.03, t - s.t) : 1;
        if (s) this.living.push(w.x, w.z, (w.x - s.x) / dt, (w.z - s.z) / dt);
        this.living.ripple(w.x, w.z, Math.min(0.7, 0.25 + d * 0.5));
        this.stirAt = { x: w.x, z: w.z, t };
      }
    } else this.stirAt = null;
    this.renderer.domElement.style.cursor = i !== null && i === this.sel ? "grab" : i !== null ? "pointer" : "grab";
    this.loop();
  };

  private onUp = (e: PointerEvent) => {
    if (!this.down) return;
    this.down = false;
    if (this.dragging) {
      this.dragging = false;
      this.renderer.domElement.style.cursor = "grab";
      if (this.spinning) {
        this.spinning = false;
        this.loop();
        return;
      }
      if (Math.abs(this.vel) < 0.35) this.target = this.snap(this.ring);
      this.loop();
      return;
    }
    // и в овале, и изнутри витрины нажатие на флакон открывает его карточку (изнутри — без подъезда камеры)
    const i = this.pick(e);
    if (i !== null) this.ev.onPick(i);
    else this.ev.onEmpty();
  };

  /** ближайшее занятое место кольца */
  private snap(ring: number) {
    let best = Math.round(ring / this.step) * this.step;
    let d = Infinity;
    for (let k = -this.slots; k <= this.slots; k++) {
      const t = (Math.round(ring / this.step) + k) * this.step;
      if (this.slotAt(t) < this.n && Math.abs(t - ring) < d) {
        d = Math.abs(t - ring);
        best = t;
      }
    }
    return best;
  }

  private onCancel = () => {
    this.down = false;
    this.dragging = false;
    this.spinning = false;
  };

  private onLeave = () => {
    this.hover = null;
    this.hoverI = null;
    this.stirAt = null;
    this.loop();
  };

  // ───────────────────────── кадр

  private loop() {
    // любое действие (мышь, касание, прокрутка, тема) будит замершую воду
    this.still = 0;
    if (this.raf || this.waiting || !this.visible || this.disposed || isCovered()) return;
    const tick = (t: number) => {
      this.raf = 0;
      if (!this.visible || this.disposed || isCovered()) return;
      // в покое вода живёт реже: ~30 кадров (телефон ~24)
      // стол вращается сам (больше ничего не движется) — на телефоне и слабой видеокарте хватает ~30 кадров
      const gap = this.calm ? (this.autoOnly || !(this.touch || this.lite) ? 32 : 42) : 15.5;
      // Пропуск считаем в кадрах экрана, а не в миллисекундах: метка времени кадра «дрожит» на 1–2 мс,
      // и при сравнении 16.7 мс с порогом 15.5 кадр изредка пропускался зря — кольцо на вращении дёргалось.
      // vs — средний интервал экрана (60 Гц ≈ 16.7, 120 Гц ≈ 8.3); выбросы (пропущенные кадры) в него не идут,
      // но если «выбросы» идут подряд — экран сменил частоту, принимаем новую.
      const d = this.tickAt ? t - this.tickAt : 0;
      this.tickAt = t;
      if (d > 3 && d < this.vs * 1.6) {
        this.vs += (d - this.vs) * 0.05;
        this.odd = 0;
      } else if (d >= this.vs * 1.6 && d < 60 && ++this.odd > 20) {
        this.vs = d;
        this.odd = 0;
      }
      this.ticks++;
      const need = Math.max(1, Math.ceil((gap - 1.2) / this.vs));
      if (this.last && this.ticks < need && t - this.lastDraw < gap) {
        this.raf = requestAnimationFrame(tick);
        return;
      }
      this.ticks = 0;
      const dt = Math.min(0.033, this.last ? (t - this.last) / 1000 : 0.016);
      // следим, успевают ли кадры, пока что-то движется: стабильно реже ~28 к/с — просим лёгкий режим
      if (!this.calm && this.last && !this.lite && !this.slowSent) {
        this.ema += (t - this.last - this.ema) * 0.05;
        if (++this.busyFrames > 150 && this.ema > 36) {
          this.slowSent = true;
          this.ev.onSlow?.();
        }
      }
      this.last = t;
      this.lastDraw = t;
      const busy = this.frame(dt);
      this.calm = !busy || (this.autoOnly && (this.touch || this.lite));
      // в покое кадры идут, пока вода не затихла; затихла — последний кадр остаётся на экране, видеокарта отдыхает
      if (busy || (this.alive && this.pace > 0.02)) this.raf = requestAnimationFrame(tick);
      else this.last = this.tickAt = 0;
    };
    this.raf = requestAnimationFrame(tick);
  }

  private frame(dt: number): boolean {
    const damp = (k: number) => 1 - Math.exp(-dt * k);
    let moving = this.down || this.force;
    this.force = false;

    // «внутрь витрины»: мягко догоняем прогресс прокрутки (scrub); кольцо на это время стоит на месте
    const lv = this.living;
    const u0 = this.unfold;
    this.unfold += (this.unfoldT - this.unfold) * damp(14);
    if (Math.abs(this.unfoldT - this.unfold) < 1e-4) this.unfold = this.unfoldT;
    if (this.unfold !== u0) moving = true;
    if (this.unfold > 0 && !this.frozen) {
      // ставим ближайший флакон точно вперёд — тогда точно напротив, на дальней стороне, тоже флакон
      this.frozen = true;
      this.vel = 0;
      this.target = this.snap(this.target ?? this.ring);
    }
    if (this.unfold === 0) this.frozen = false;
    const pu = this.unfold;
    const sm = (a: number, b: number, x: number) => {
      const k = Math.min(1, Math.max(0, (x - a) / (b - a)));
      return k * k * (3 - 2 * k);
    };
    // куда смотрим изнутри: сначала на дальний флакон, потом прокрутка ведёт взгляд по кругу почти на полный оборот
    // равномерно: флакон k — точно при прогрессе 0.3 + 0.7·k/(n−1) (на эти точки доводит прокрутка)
    this.psi = Math.PI + Math.PI * 2 * (1 - 1 / this.n) * Math.min(1, Math.max(0, (pu - 0.3) / 0.7));

    // кольцо: доводка к цели или инерция
    const prevRing = this.ring;
    if (!this.dragging || this.spinning) {
      if (this.target !== null) {
        const d = this.target - this.ring;
        this.ring += d * damp(this.sel !== null ? 3.4 : 6);
        if (Math.abs(d) < 1e-4) {
          this.ring = this.target;
          if (this.sel === null) this.target = null;
        } else moving = true;
      } else {
        this.ring += this.vel * dt;
        this.vel *= Math.exp(-dt * 2.4);
        if (Math.abs(this.vel) > 0.01) moving = true;
        else {
          this.vel = 0;
          // остановились на пустом месте — доводим до ближайшего флакона
          if (this.slotAt(this.ring) >= this.n) {
            this.target = this.snap(this.ring);
            moving = true;
          }
        }
      }
    }
    // стол-карусель: в покое витрина сама медленно вращается; трогают, наводят на флакон, открыт флакон
    // или камера внутри — плавно останавливается, после 2.5 с покоя снова трогается
    const idle =
      this.alive && this.sel === null && pu < 0.002 && !this.down && this.target === null && this.vel === 0 && (this.hover === null || this.hero) && this.introT > 4;
    this.idleT = idle ? this.idleT + dt : 0;
    // в арке на главной стол крутится всегда (наведение не останавливает), после касания — снова через секунду
    const go = this.idleT > (this.hero ? 1 : 2.5);
    const speed = this.hero ? HERO_AUTO : AUTO;
    this.autoW += ((go ? speed : 0) - this.autoW) * damp(go ? 0.9 : 4);
    if (this.autoW < 1e-4) this.autoW = 0;
    else this.ring += this.autoW * dt;
    this.living.spinTo(this.ring);
    const angVel = dt > 0 ? (this.ring - prevRing) / dt : 0;

    if (this.introT >= 0) this.introT += dt;
    const f0 = this.focus;
    this.focus += ((this.sel !== null && !this.peek ? 1 : 0) - this.focus) * damp(2.6);
    if (Math.abs(this.focus - f0) > 1e-4) moving = true;
    const f = this.focus * this.focus * (3 - 2 * this.focus);
    this.camera.position.lerpVectors(this.base.pos, this.near.pos, f);
    this.look.lerpVectors(this.base.look, this.near.look, f);
    // появление: камера медленно опускается сверху — сначала видно кольцо воды почти в плане, потом витрина «встаёт»
    if (this.introT >= 0 && this.introT < 6.5 && this.alive) {
      const k = Math.min(1, this.introT / 6.5);
      const e = k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2;
      this.cp.set(this.base.pos.x, this.base.pos.y + this.base.pos.length() * 0.9, this.base.pos.z * 0.45);
      this.camera.position.lerp(this.cp, 1 - e);
      moving = true;
    }
    this.camOut.copy(this.camera.position);
    this.descent = 0;
    if (pu > 0) {
      // камера перелетает над передним рядом и опускается в центр кольца, к самой воде, глядя на дальний флакон;
      // дальше — стоит в центре и поворачивается вслед за прокруткой
      const bh = HT * this.S;
      const w = sm(0.02, 0.3, pu);
      const dx = Math.sin(this.psi);
      const dz = Math.cos(this.psi);
      this.cp.set(-dx * this.R * 0.32, bh * 0.55 + Math.sin(Math.PI * w) * bh * 1.1, -dz * this.R * 0.32);
      this.q.set(dx * this.R, bh * 0.45, dz * this.R);
      this.camIn.copy(this.cp);
      this.descent = w;
      this.camera.position.lerp(this.cp, w);
      this.look.lerp(this.q, w);
    }
    this.camera.lookAt(this.look);

    // подпись внизу — флакон напротив зрителя; изнутри — тот, на который сейчас смотрим
    const front =
      pu > 0.25 ? ((Math.round((this.psi - this.ring) / this.step) % this.slots) + this.slots) % this.slots : this.slotAt(this.ring);
    // чёткие снимки: открытый флакон; изнутри витрины — тот, на который смотрим, и соседи
    if (this.sel !== null && this.focus > 0.3) this.wantHD(this.sel);
    if (pu > 0.2 && front < this.n) [0, 1, -1].forEach((d) => this.wantHD((front + d + this.n) % this.n));
    if (front < this.n && front !== this.front) {
      this.front = front;
      this.ev.onFront(front);
    }

    this.bottles.forEach((x, i) => {
      let a = i * this.step + this.ring;
      // в крупном плане соседи расходятся в стороны: ближние уходят из кадра, дальние — задний план
      // (плавно — при листании стрелками новый выбранный выезжает на место, прежний отходит)
      const want = this.sel !== null && !this.peek && this.sel !== i ? 1 : 0;
      x.spread += (want - x.spread) * damp(5);
      if (Math.abs(want - x.spread) > 1e-3) moving = true;
      if (x.spread * f > 1e-4) {
        const rel = Math.atan2(Math.sin(a), Math.cos(a));
        a += Math.sign(rel) * 0.55 * f * x.spread * (1 - Math.abs(rel) / Math.PI);
      }
      // свой поворот: открытый флакон крутят с инерцией; остальные плавно возвращаются лицом наружу
      const grabbed = this.spinning && this.sel === i;
      if (!grabbed) {
        if (this.sel === i && Math.abs(x.spinV) > 0.02) {
          x.spin += x.spinV * dt;
          x.spinV *= Math.exp(-dt * 2.2);
          moving = true;
        } else if (this.sel !== i && Math.abs(x.spin) > 1e-3) {
          x.spinV = 0;
          // к ближайшему «лицом наружу», не откручивая лишние обороты
          x.spin = Math.atan2(Math.sin(x.spin), Math.cos(x.spin));
          x.spin -= x.spin * damp(4);
          moving = true;
        } else if (this.sel !== i) x.spin = 0;
      }
      // появление: флаконы медленно поднимаются из воды волной — от переднего в обе стороны к дальним;
      // когда крышка прорезает воду — по ней расходится круг; без поворотов, тихо, как в бутике при открытии
      let drop = 0;
      const twirl = 0;
      let show = 1; // проявление тени при появлении
      if (!x.landed) {
        const rank = Math.min(i, this.n - i);
        const t = this.introT < 0 ? 0 : Math.min(1, Math.max(0, (this.introT - 1.2 - rank * 0.2) / 3.2));
        const e = 1 - (1 - t) ** 4;
        drop = -(1 - e) * HT * this.S * 1.08; // под водой
        show = e * e;
        // круг, когда флакон показался из воды (у тех, что спереди — задних не видно, а кругов в запасе немного)
        if (!x.rose && t > 0.06) {
          x.rose = true;
          if (Math.cos(a) > -0.3) {
            lv.place(a, 0, 0, this.q);
            lv.ripple(this.q.x, this.q.z, 0.75);
          }
        }
        if (t >= 1) {
          x.landed = true;
          drop = 0;
          show = 1;
        } else moving = true;
      }
      // отражение — только у того, что над водой (иначе под водой отражался бы «призрак»)
      for (const r of x.refl) r.visible = x.landed || drop > -HT * this.S * 0.7;
      // флакон под мышкой приподнимается над водой (тень остаётся на воде и бледнеет)
      const wantLift = x.landed && this.hover?.i === i && this.sel === null && !this.down ? 1 : 0;
      x.lift += (wantLift - x.lift) * damp(wantLift ? 7 : 5);
      if (Math.abs(wantLift - x.lift) > 1e-3) moving = true;
      else x.lift = wantLift;
      const up = drop + x.lift * x.lift * (3 - 2 * x.lift) * HT * this.S * 0.1;
      for (const u of x.under) {
        u.o.position.y = u.y - up / this.S;
        if (u.m) u.m.opacity = u.op * show * (1 - 0.4 * x.lift);
      }
      // основание — своя точка подиума (на круге или на дуге); флакон вертикален и всегда смотрит лицом
      // на зрителя — как на полках: видна настоящая лицевая сторона, а не додуманные бока
      const th = lv.theta(a);
      lv.at(th, 0, up, x.g.position);
      lv.setStand(i, x.g.position.x, x.g.position.z, this.standR[i]);
      // при спуске внутрь флакон не крутится следом за пролетающей камерой (это давало резкий оборот переднего ряда),
      // а плавно, в такт прокрутке, поворачивается от прежнего взгляда снаружи к центру кольца
      const gp = x.g.position;
      let yaw = Math.atan2(this.camOut.x - gp.x, this.camOut.z - gp.z);
      if (this.descent > 0) {
        const yIn = Math.atan2(this.camIn.x - gp.x, this.camIn.z - gp.z);
        yaw += Math.atan2(Math.sin(yIn - yaw), Math.cos(yIn - yaw)) * this.descent;
      }
      x.g.rotation.y = yaw + x.spin + twirl;
      const s = x.b.state;
      // крен от вращения кольца (флакон «отстаёт»), плюс наклон к курсору при наведении
      const h = this.hover && this.hover.i === i && this.sel === null ? this.hover : null;
      s.ttz = THREE.MathUtils.clamp(angVel * 0.05 + (this.sel === i ? x.spinV * 0.025 : 0), -0.16, 0.16) + (h ? -h.px * 0.12 : 0);
      s.ttx = h ? h.py * 0.06 : 0;
      if (x.b.energy() > 0.004) {
        x.b.step(dt);
        moving = true;
      }
      x.g.updateMatrixWorld(true);
      x.box.setFromObject(x.g.children[0]);
    });

    // вода: круги от вращения кольца, от открытого флакона, когда его крутят, и редкие «капли» в покое
    if (Math.abs(angVel) > 0.15) {
      this.wakeT += dt;
      if (this.wakeT > 0.09) {
        this.wakeT = 0;
        // по очереди от флаконов передней половины кольца
        for (let k = 0; k < this.n; k++) {
          this.wakeI = (this.wakeI + 7) % this.n;
          const p = this.bottles[this.wakeI].g.position;
          if (p.z > -this.R * 0.25) {
            lv.ripple(p.x, p.z, Math.min(0.9, Math.abs(angVel) * 0.45));
            break;
          }
        }
      }
    }
    if (this.sel !== null) {
      const x = this.bottles[this.sel];
      if (this.dropAt > 0 && lv.time >= this.dropAt) {
        this.dropAt = -1;
        lv.ripple(x.g.position.x, x.g.position.z, 1.3);
      }
      this.spinT += dt;
      if (Math.abs(x.spinV) > 0.8 && this.spinT > 0.2) {
        this.spinT = 0;
        lv.ripple(x.g.position.x, x.g.position.z, Math.min(0.7, Math.abs(x.spinV) * 0.12));
      }
    } else this.dropAt = -1;
    // покой: через 2 с перестают падать «капли», через 5 с вода и лепестки плавно замирают
    this.still = moving ? 0 : this.still + dt;
    const wantPace = this.still > 5 ? 0 : 1;
    this.pace += (wantPace - this.pace) * damp(wantPace ? 4 : 1.4);
    if (this.alive && this.still < 2) {
      this.dropT -= dt;
      if (this.dropT <= 0) {
        this.dropT = 2.2 + Math.random() * 3.5;
        // там, куда смотрит камера: перёд овала или участок дуги
        const th = (pu > 0.25 ? this.psi : 0) + (Math.random() - 0.5) * (pu > 0.25 ? 0.8 : 2.4);
        const r = lv.ri + (lv.ro - lv.ri) * (Math.random() < 0.5 ? 0.15 + Math.random() * 0.15 : 0.7 + Math.random() * 0.15);
        lv.at(th, r - this.R, 0, this.q);
        lv.ripple(this.q.x, this.q.z, 0.3 + Math.random() * 0.3);
      }
    }
    if (lv.fading || this.room?.fading) moving = true;
    lv.update(dt, angVel, this.pace);
    this.room?.update(dt);
    // в отражении только флаконы: стоят — отражение то же, не перерисовываем (ещё кадр после движения)
    if (moving || this.reflDirty) lv.renderReflection(this.renderer, this.camera);
    this.reflDirty = moving;

    this.renderer.render(this.scene, this.camera);
    this.autoOnly = this.autoW > 0 && !moving;
    return moving || this.autoW > 0;
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    this.io.disconnect();
    const cv = this.renderer.domElement;
    cv.removeEventListener("pointerdown", this.onDown);
    cv.removeEventListener("pointermove", this.onMove);
    cv.removeEventListener("pointerup", this.onUp);
    cv.removeEventListener("pointercancel", this.onCancel);
    cv.removeEventListener("pointerleave", this.onLeave);
    this.bottles.forEach((x) => x.b.dispose());
    this.living.dispose();
    this.room?.dispose();
    this.hd.forEach((r) => r.tex?.dispose());
    this.offTheme();
    this.offCover();
    this.extra.forEach((x) => x.dispose());
    this.env.dispose();
    this.renderer.dispose();
    // уходим со страницы витрины — сразу отдаём контекст видеокарты (иначе при переходах туда-обратно копятся)
    this.renderer.forceContextLoss();
    cv.remove();
  }
}
