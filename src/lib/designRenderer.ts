import type {
  BatikFillLayersConfig,
  CanvasObjectItem,
  GarmentTemplate,
  MotifItem,
  ViewSide,
} from "@/types/bintik";
import { buildFillUnderlayForSide } from "@/lib/batikFillEngine";
import {
  buildGarmentLayers,
  fetchSvgText,
  loadMotifSvg,
  loadSvgImage,
  resolveItemTransform,
  yieldToMain,
} from "@/lib/garmentLayers";
import { splitAndRecolorTemplateSvg } from "@/lib/svgTintService";

/** Desain yang dibekukan saat dialog cetak dibuka: dasar pratinjau dan ekspor yang sama. */
export interface RenderableDesign {
  template: GarmentTemplate;
  baseColorHex: string;
  fillLayersConfig: BatikFillLayersConfig;
  items: CanvasObjectItem[];
  motifs: MotifItem[];
}

const PREVIEW_SCALE = 1;
const PRODUCTION_SCALE = 2;

async function drawSide(
  design: RenderableDesign,
  side: ViewSide,
  scale: number,
  drawBase: (ctx: CanvasRenderingContext2D, width: number, height: number) => Promise<{
    details: CanvasImageSource;
    clipPathD: string | null;
  }>
): Promise<{ canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D }> {
  const width = design.template.calibrasi_kanvas.widthPx || 900;
  const height = design.template.calibrasi_kanvas.heightPx || 740;
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) throw new Error("Memori perangkat tidak cukup untuk menyiapkan gambar.");
  ctx.imageSmoothingQuality = "high";
  ctx.scale(scale, scale);
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, width, height);

  const { details, clipPathD } = await drawBase(ctx, width, height);

  for (const item of design.items) {
    if (item.viewSide !== side) continue;
    const motif = design.motifs.find((m) => m.id === item.motifId);
    // Lebih baik gagal daripada menjual gambar yang motifnya hilang.
    if (!motif) throw new Error(`Motif ${item.motifName} tidak ditemukan.`);
    const image = await loadMotifSvg(motif, item.roleColors);
    const size = { width: image.naturalWidth, height: image.naturalHeight };
    const t = resolveItemTransform(item, size);
    ctx.save();
    if (clipPathD) ctx.clip(new Path2D(clipPathD));
    ctx.translate(t.centerX, t.centerY);
    ctx.rotate((item.angleDeg * Math.PI) / 180);
    ctx.scale(item.flipX ? -t.scaleX : t.scaleX, item.flipY ? -t.scaleY : t.scaleY);
    ctx.drawImage(image, -size.width / 2, -size.height / 2, size.width, size.height);
    ctx.restore();
  }

  ctx.drawImage(details, 0, 0, width, height);
  return { canvas, ctx };
}

function drawWatermark(ctx: CanvasRenderingContext2D, text: string, width: number, height: number) {
  ctx.save();
  ctx.font = "bold 16px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#18181B";
  ctx.globalAlpha = 0.14;
  for (let y = 90; y < height; y += 195) {
    for (let x = 120; x < width; x += 420) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate((-24 * Math.PI) / 180);
      ctx.fillText(text, 0, 0);
      ctx.restore();
    }
  }
  ctx.restore();
}

function toBlob(canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => {
        canvas.width = 0;
        canvas.height = 0;
        if (blob) resolve(blob);
        else reject(new Error("Gambar gagal dikodekan."));
      },
      type,
      quality
    )
  );
}

/** Pratinjau ringan untuk dialog. `watermark` null hanya dipakai setelah pembayaran terverifikasi. */
export async function renderPreview(
  design: RenderableDesign,
  side: ViewSide,
  watermark: string | null,
  layerScale: number
): Promise<Blob> {
  await yieldToMain();
  const { canvas, ctx } = await drawSide(design, side, PREVIEW_SCALE, async (target, w, h) => {
    const layers = await buildGarmentLayers({
      template: design.template,
      side,
      baseColorHex: design.baseColorHex,
      fill: design.fillLayersConfig,
      items: design.items.filter((i) => i.viewSide === side),
      motifs: design.motifs,
      scale: layerScale,
    });
    for (const bitmap of layers.base) target.drawImage(bitmap, 0, 0, w, h);
    return layers;
  });
  if (watermark) {
    drawWatermark(
      ctx,
      watermark,
      design.template.calibrasi_kanvas.widthPx || 900,
      design.template.calibrasi_kanvas.heightPx || 740
    );
  }
  return toBlob(canvas, "image/jpeg", 0.88);
}

/** Gambar produksi tanpa watermark, digambar langsung dari vektor pada skala 2x. */
export async function renderProduction(design: RenderableDesign, side: ViewSide): Promise<Blob> {
  await yieldToMain();
  const { canvas } = await drawSide(design, side, PRODUCTION_SCALE, async (target, w, h) => {
    const rawSvg = await fetchSvgText(design.template.tampilan[side].svg_path);
    const underlay = buildFillUnderlayForSide({
      template: design.template,
      side,
      baseColorHex: design.baseColorHex,
      fillLayersConfig: design.fillLayersConfig,
      sideItems: design.items.filter((i) => i.viewSide === side),
      motifs: design.motifs,
    });
    await yieldToMain();
    const layers = splitAndRecolorTemplateSvg(rawSvg, design.baseColorHex, underlay);
    const [base, details] = await Promise.all([
      loadSvgImage(layers.fabricBaseSvgString),
      loadSvgImage(layers.detailsSvgString),
    ]);
    await yieldToMain();
    target.drawImage(base, 0, 0, w, h);
    return { details, clipPathD: layers.clipPathD };
  });
  await yieldToMain();
  return toBlob(canvas, "image/png");
}
