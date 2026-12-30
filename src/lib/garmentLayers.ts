import type {
  BatikFillLayersConfig,
  CanvasObjectItem,
  ColorRoleMap,
  GarmentTemplate,
  MotifItem,
  ViewSide,
} from "@/types/bintik";
import { composeBatikFillLayers } from "@/lib/batikFillEngine";
import { recolorMotifSvg, splitAndRecolorTemplateSvg } from "@/lib/svgTintService";

/**
 * Latar batik berisi 6.000 sampai 19.000 elemen vektor. Di sini vektor itu dirasterkan sekali
 * per lapisan lalu disimpan, sehingga menggeser motif hanya menempel gambar jadi.
 * Ekspor produksi tidak memakai modul raster ini (lihat designRenderer.ts).
 */
export type Bitmap = ImageBitmap | HTMLCanvasElement;

const FETCH_TIMEOUT_MS = 12000;
const svgTextCache = new Map<string, Promise<string>>();

async function requestSvg(url: string): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) throw new Error(`Gagal memuat SVG (${res.status}): ${url}`);
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

export function fetchSvgText(url: string): Promise<string> {
  const hit = svgTextCache.get(url);
  if (hit) return hit;
  // Jaringan seluler sering putus sesaat: coba sekali lagi sebelum menyerah.
  const pending = requestSvg(url).catch(() => requestSvg(url));
  svgTextCache.set(url, pending);
  pending.catch(() => svgTextCache.delete(url));
  return pending;
}

/** Memberi browser kesempatan menggambar dan membaca sentuhan di antara pekerjaan berat. */
export function yieldToMain(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

export async function loadSvgImage(svg: string): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  try {
    return await new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error("Gambar SVG tidak bisa dibaca"));
      image.src = url;
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function rasterizeSvg(svg: string, width: number, height: number): Promise<Bitmap> {
  const image = await loadSvgImage(svg);
  await yieldToMain();
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width);
  canvas.height = Math.round(height);
  // Raster di CPU: ribuan path tidak dikirim ke GPU HP, jadi tidak ada petak yang gagal digambar.
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("Kanvas pratinjau tidak tersedia");
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  if (typeof createImageBitmap !== "function") return canvas;
  const bitmap = await createImageBitmap(canvas);
  canvas.width = 0;
  canvas.height = 0;
  return bitmap;
}

export function isBitmapUsable(bitmap: Bitmap): boolean {
  return bitmap.width > 0 && bitmap.height > 0;
}

function releaseBitmap(bitmap: Bitmap) {
  if ("close" in bitmap) bitmap.close();
  else bitmap.width = 0;
}

/** Cache kecil yang menutup bitmap terlama, kecuali yang masih dipakai kanvas. */
class BitmapCache<T> {
  private entries = new Map<string, Promise<T>>();
  private inUse = new Set<Bitmap>();

  constructor(private bitmapOf: (value: T) => Bitmap) {}

  get(key: string, create: () => Promise<T>): Promise<T> {
    const hit = this.entries.get(key);
    if (hit) {
      this.entries.delete(key);
      this.entries.set(key, hit);
      return hit;
    }
    const pending = create();
    this.entries.set(key, pending);
    pending.catch(() => {
      if (this.entries.get(key) === pending) this.entries.delete(key);
    });
    return pending;
  }

  /** Dipanggil setelah kanvas berganti gambar, agar bitmap lama aman dilepas. */
  trim(limit: number, inUse: Bitmap[]) {
    const previous = this.inUse;
    this.inUse = new Set(inUse);
    const evicted = [...this.entries.keys()].slice(0, Math.max(0, this.entries.size - limit));
    for (const key of evicted) {
      const pending = this.entries.get(key)!;
      this.entries.delete(key);
      void pending.then(
        (value) => {
          const bitmap = this.bitmapOf(value);
          if (this.inUse.has(bitmap)) this.orphans.add(bitmap);
          else releaseBitmap(bitmap);
        },
        () => undefined
      );
    }
    for (const bitmap of previous) {
      if (!this.inUse.has(bitmap) && this.orphans.delete(bitmap)) releaseBitmap(bitmap);
    }
  }

  private orphans = new Set<Bitmap>();
}

const layerCache = new BitmapCache<Bitmap>((b) => b);
const motifCache = new BitmapCache<MotifBitmap>((m) => m.bitmap);

export interface GarmentLayers {
  key: string;
  /** Digambar di bawah motif, urut dari bawah. */
  base: Bitmap[];
  /** Kerah, kancing, dan jahitan di atas motif. */
  details: Bitmap;
  clipPathD: string | null;
}

export interface GarmentLayerParams {
  template: GarmentTemplate;
  side: ViewSide;
  baseColorHex: string;
  /** null = pola polos tanpa isian batik. */
  fill: BatikFillLayersConfig | null;
  items: CanvasObjectItem[];
  motifs: MotifItem[];
  /** Piksel bitmap per piksel templat. */
  scale: number;
}

function layerKeys({ template, side, baseColorHex, fill, items, scale }: GarmentLayerParams) {
  const context = [template.id, side, baseColorHex, scale].join("|");
  const texture = fill?.enableBintikTexture ? `${fill.bintikPattern}:${fill.seed}` : "polos";
  const hasOrnament =
    fill && (fill.enableIsenIsen || fill.enableCrossDiamond || fill.enableTumpalBorder);
  // Isen-isen menghindari motif, jadi hanya letak dan ukuran motif yang memengaruhinya.
  const boxes = items
    .map((i) => `${i.motifId},${i.leftPx},${i.topPx},${i.widthPx},${i.heightPx}`)
    .sort()
    .join(";");
  return {
    details: `detail|${context}`,
    texture: `latar|${context}|${texture}`,
    ornament: hasOrnament
      ? `isen|${context}|${fill.seed}|${+fill.enableIsenIsen}${+fill.enableCrossDiamond}${+fill.enableTumpalBorder}|${
          fill.enableIsenIsen || fill.enableCrossDiamond ? boxes : ""
        }`
      : null,
  };
}

export function garmentLayersKey(params: GarmentLayerParams): string {
  const keys = layerKeys(params);
  return [keys.texture, keys.ornament].join("\n");
}

export async function buildGarmentLayers(params: GarmentLayerParams): Promise<GarmentLayers> {
  const { template, side, baseColorHex, fill, items, motifs, scale } = params;
  const width = template.calibrasi_kanvas.widthPx || 900;
  const height = template.calibrasi_kanvas.heightPx || 740;
  const rawSvg = await fetchSvgText(template.tampilan[side].svg_path);
  const plain = splitAndRecolorTemplateSvg(rawSvg, baseColorHex);
  const keys = layerKeys(params);
  const raster = (svg: string) => rasterizeSvg(svg, width * scale, height * scale);
  const compose = (config: BatikFillLayersConfig) =>
    composeBatikFillLayers({
      template,
      side,
      baseColorHex,
      fillLayersConfig: config,
      sideItems: items,
      motifs,
    }).svgMarkup;

  const details = await layerCache.get(keys.details, () => raster(plain.detailsSvgString));

  const texture = await layerCache.get(keys.texture, async () => {
    if (!fill?.enableBintikTexture) return raster(plain.fabricBaseSvgString);
    await yieldToMain();
    const markup = compose({
      ...fill,
      enableIsenIsen: false,
      enableCrossDiamond: false,
      enableTumpalBorder: false,
    });
    await yieldToMain();
    return raster(splitAndRecolorTemplateSvg(rawSvg, baseColorHex, markup).fabricBaseSvgString);
  });

  const base = [texture];
  if (fill && keys.ornament) {
    base.push(
      await layerCache.get(keys.ornament, async () => {
        await yieldToMain();
        const markup = compose({ ...fill, enableBintikTexture: false });
        await yieldToMain();
        const defs = rawSvg.match(/<defs>[\s\S]*?<\/defs>/)?.[0] ?? "";
        return raster(
          `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${template.calibrasi_kanvas.viewBox || `0 0 ${width} ${height}`}" width="${width}" height="${height}">${defs}${markup}</svg>`
        );
      })
    );
  }

  return { key: garmentLayersKey(params), base, details, clipPathD: plain.clipPathD };
}

export function trimGarmentLayers(limit: number, active: GarmentLayers | null) {
  layerCache.trim(limit, active ? [...active.base, active.details] : []);
}

export interface MotifBitmap {
  bitmap: Bitmap;
  /** Ukuran asli SVG motif, dasar perhitungan skala di kanvas dan ekspor. */
  width: number;
  height: number;
}

export async function loadMotifSvg(motif: MotifItem, colors: ColorRoleMap) {
  const svg = recolorMotifSvg(await fetchSvgText(motif.svg_path), colors);
  return loadSvgImage(svg);
}

export function loadMotifBitmap(
  motif: MotifItem,
  colors: ColorRoleMap,
  maxSidePx: number
): Promise<MotifBitmap> {
  const key = [motif.id, maxSidePx, ...Object.entries(colors).sort().flat()].join("|");
  return motifCache.get(key, async () => {
    const svg = recolorMotifSvg(await fetchSvgText(motif.svg_path), colors);
    const [, width, height] = svg.match(/viewBox="\s*\S+\s+\S+\s+(\S+)\s+([^"\s]+)/) ?? [];
    const w = Number(width) || 220;
    const h = Number(height) || 220;
    const scale = maxSidePx / Math.max(w, h);
    return { bitmap: await rasterizeSvg(svg, w * scale, h * scale), width: w, height: h };
  });
}

export function trimMotifBitmaps(limit: number, inUse: Bitmap[]) {
  motifCache.trim(limit, inUse);
}

/** Letak akhir motif. Item Auto-Generate hanya menyimpan lebar, jadi skala dihitung dari sana. */
export function resolveItemTransform(
  item: CanvasObjectItem,
  size: { width: number; height: number }
) {
  const rad = (item.angleDeg * Math.PI) / 180;
  const fallback =
    item.widthPx /
    (Math.abs(size.width * Math.cos(rad)) + Math.abs(size.height * Math.sin(rad)) || 1);
  const explicit = typeof item.scaleX === "number" && typeof item.scaleY === "number";
  return {
    centerX: item.centerXPx ?? item.leftPx + item.widthPx / 2,
    centerY: item.centerYPx ?? item.topPx + item.heightPx / 2,
    scaleX: explicit ? item.scaleX! : fallback,
    scaleY: explicit ? item.scaleY! : fallback,
  };
}
