import * as THREE from "three";

/**
 * Зал витрины — круглая ротонда из белого гипса, настоящая 3D-сцена вокруг стола (не картинка на фоне):
 * по кругу — греческая стена из белого гипса: пролёты между парными коринфскими пилястрами под карнизом, в каждом —
 * барельеф «парфюмерных цветов» (магнолия, ирис, жасмин, тубероза); пролёт напротив зрителя — с надписью
 * «Парфюмерный бутик · Ташкент / Витрина ароматов», высеченной в гипсе (Higgsfield GPT Image 2.6, края сведены бесшовно);
 * над стеной — гладкая гипсовая стена; пол — та же штукатурка, вокруг стола врезанные кольца медальона.
 * Когда стол вращается или камера спускается внутрь витрины, зал виден со всех сторон.
 *
 * Стены рисуются только изнутри (BackSide): камера снаружи ротонды видит её дальнюю половину — ближняя
 * сторона «срезана», как у макета зала. Текстуры с запечённым светом — без освещения (MeshBasic), с лёгкой дымкой (fog).
 */

const TAU = Math.PI * 2;
/** соотношение сторон плитки стены (ширина / высота): один букет с полями штукатурки */
const BAY = 3072 / 1344;
/** внутреннее кольцо медальона (stucco-rings.webp: центр колец — центр картинки) — в долях радиуса диска */
export const MEDAL_RING = 0.55;

export class Rotunda {
  readonly group = new THREE.Group();
  /** радиус ротонды */
  readonly Rw: number;
  private keep: { dispose(): void }[] = [];
  private wallTex: THREE.Texture;
  private wall: THREE.Mesh;
  private upper: THREE.Mesh;
  private mats: THREE.MeshBasicMaterial[] = [];
  private plain: THREE.MeshBasicMaterial;
  private pal = { t: 1, from: [] as THREE.Color[], to: [] as THREE.Color[] };
  readonly fog: THREE.Fog;
  /** пролёт с высеченной надписью напротив зрителя (витрина и арка на главной) */
  private title: THREE.Mesh | null = null;
  private titleN = 0;
  private Rmesh = 0;
  /** во сколько раз пролёт с надписью крупнее обычного (арка на главной: видна только надпись, колонны — за краями арки) */
  private titleScale = 1;
  private fogFrom = new THREE.Color();
  private fogTo = new THREE.Color();

  constructor(opts: { Rw: number; Rm: number; yFloor: number; base: string; aniso: number; onLoad: () => void; /** телефон: фото стены вдвое легче, на его экране разницы нет */ small?: boolean; title?: boolean; titleScale?: number }) {
    const { Rw, Rm, yFloor } = opts;
    this.Rw = Rw;
    const k = <T extends { dispose(): void }>(x: T) => (this.keep.push(x), x);
    const tex = (url: string) => {
      const t = k(new THREE.TextureLoader().load(`${opts.base}${url}`, opts.onLoad, undefined, opts.onLoad));
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = opts.aniso;
      return t;
    };
    const mat = (p: THREE.MeshBasicMaterialParameters) => {
      const m = k(new THREE.MeshBasicMaterial({ toneMapped: false, ...p }));
      this.mats.push(m);
      return m;
    };
    const mesh = (g: THREE.BufferGeometry, m: THREE.Material, order = 0) => {
      const o = new THREE.Mesh(k(g), m);
      o.renderOrder = order;
      this.group.add(o);
      return o;
    };

    // пол: гипс плиткой до горизонта (виден и перед срезанной стороной зала)
    const ground = tex("/room/stucco.webp");
    ground.wrapS = ground.wrapT = THREE.RepeatWrapping;
    const Rf = Rw * 4;
    const tile = Rm * 0.9;
    ground.repeat.set((Rf * 2) / tile, (Rf * 2) / tile);
    mesh(new THREE.CircleGeometry(Rf, 96).rotateX(-Math.PI / 2).translate(0, yFloor - 0.006, 0), mat({ map: ground }));
    // медальон вокруг стола: центр колец — точно под осью стола; края плавно растворяются в полу
    const medal = tex("/room/stucco-rings.webp");
    const fade = document.createElement("canvas");
    fade.width = fade.height = 256;
    const fx = fade.getContext("2d")!;
    const g = fx.createRadialGradient(128, 128, 0, 128, 128, 128);
    g.addColorStop(0, "#fff");
    g.addColorStop(0.955, "#fff");
    g.addColorStop(1, "#000");
    fx.fillStyle = g;
    fx.fillRect(0, 0, 256, 256);
    mesh(
      new THREE.CircleGeometry(Rm, 160).rotateX(-Math.PI / 2).translate(0, yFloor - 0.003, 0),
      mat({ map: medal, alphaMap: k(new THREE.CanvasTexture(fade)), alphaTest: 0.002, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }),
      -3,
    );

    // стены: букеты по кругу; высоту и число букетов подгоняет fit() под кадр
    this.wallTex = tex(`/room/${opts.small ? "m/" : ""}greek-wall.webp`);
    this.wallTex.wrapS = THREE.RepeatWrapping;
    this.wall = mesh(new THREE.CylinderGeometry(Rw, Rw, 1, 384, 1, true).translate(0, 0.5, 0), mat({ map: this.wallTex, side: THREE.BackSide }));
    this.wall.position.y = yFloor;
    if (opts.title) {
      // пролёт с надписью — поверх одного пролёта стены, ровно по его границам (геометрию строит fit())
      const t = tex(`/room/${opts.small ? "m/" : ""}greek-wall-title.webp`);
      // изнутри цилиндра картинка зеркальна — разворачиваем
      t.repeat.set(-1, 1);
      t.offset.set(1, 0);
      this.title = mesh(new THREE.BufferGeometry(), mat({ map: t, side: THREE.BackSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }), 1);
      this.title.position.y = yFloor;
      this.Rmesh = Rw;
      this.titleScale = opts.titleScale ?? 1;
    }
    // над карнизом — гладкая гипсовая стена до потолка
    this.plain = mat({ color: "#edebe6", side: THREE.BackSide });
    this.upper = mesh(new THREE.CylinderGeometry(Rw, Rw, 1, 192, 1, true).translate(0, 0.5, 0), this.plain);
    const ceil = mesh(new THREE.CircleGeometry(Rw, 96).rotateX(Math.PI / 2), this.plain);
    ceil.position.y = yFloor + Rw * 6;
    this.upper.scale.y = Rw * 6;
    this.fit(Rw * 0.8);

    this.fog = new THREE.Fog("#f0eee9", Rw * 2, Rw * 8);
    this.fogTo.copy(this.fog.color);
  }

  /** высота стены h (от пола до верха барельефа): число букетов по кругу — чтобы букет сохранял пропорции */
  fit(h: number) {
    const n = Math.max(8, Math.min(28, Math.round((TAU * this.Rw) / (h * BAY))));
    // изнутри цилиндра картинка зеркальна — отрицательный повтор возвращает её как есть
    this.wallTex.repeat.set(-n, 1);
    // напротив зрителя (u = 0.5, дальняя стена) — середина пролёта
    this.wallTex.offset.x = (n / 2 + 0.5) % 1;
    this.wall.scale.y = h;
    if (this.title) {
      if (n !== this.titleN) {
        this.titleN = n;
        this.title.geometry.dispose();
        // дальняя стена — угол π; пролёт занимает 1/n круга
        const k = this.titleScale;
        this.title.geometry = new THREE.CylinderGeometry(this.Rmesh, this.Rmesh, 1, 48, 1, true, Math.PI - (Math.PI * k) / n, (TAU * k) / n).translate(0, 0.5, 0);
      }
      // верх пролёта — по карнизу стены; если пролёт крупнее, его низ уходит под пол
      this.title.scale.y = h * this.titleScale;
      this.title.position.y = this.wall.position.y + h - h * this.titleScale;
    }
    this.upper.position.y = this.wall.position.y + h;
  }

  /** дымка: начинается за столом, к дальней стене зала чуть светлеет */
  setFog(near: number, far: number) {
    this.fog.near = near;
    this.fog.far = far;
  }

  setDark(dark: boolean, instant = false) {
    const to = this.mats.map((m) => (m === this.plain ? new THREE.Color(dark ? "#3a3633" : "#edebe6") : new THREE.Color(dark ? "#5c5751" : "#ffffff")));
    this.fogTo.set(dark ? "#1c1a18" : "#f0eee9");
    if (instant) {
      this.mats.forEach((m, i) => m.color.copy(to[i]));
      this.fog.color.copy(this.fogTo);
      this.pal.t = 1;
      return;
    }
    this.fogFrom.copy(this.fog.color);
    this.pal = { t: 0, from: this.mats.map((m) => m.color.clone()), to };
  }

  get fading() {
    return this.pal.t < 1;
  }

  update(dt: number) {
    if (this.pal.t >= 1) return;
    this.pal.t = Math.min(1, this.pal.t + dt / 0.7);
    const e = this.pal.t * this.pal.t * (3 - 2 * this.pal.t);
    this.mats.forEach((m, i) => m.color.lerpColors(this.pal.from[i], this.pal.to[i], e));
    this.fog.color.lerpColors(this.fogFrom, this.fogTo, e);
  }

  dispose() {
    this.title?.geometry.dispose();
    this.keep.forEach((x) => x.dispose());
    this.group.clear();
  }
}
