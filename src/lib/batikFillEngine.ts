import type {
  BatikFillLayersConfig,
  BintikPatternStyle,
  BintikTextureLayerResult,
  CanvasObjectItem,
  CompositeFillLayersResult,
  FillZoneSummary,
  GarmentTemplate,
  MotifItem,
  PlacementZoneBox,
  ViewSide,
} from "@/types/bintik";
import {
  BINTIK_PATTERN_PRESETS,
  createSeededRng,
  generateBintikPatternLayer,
} from "@/lib/batikBintikPatterns";
import { generateBajakahIsenLayer } from "@/lib/batikIsenEngine";
import {
  generateCrossDiamondLayer,
  generateTumpalBorderLayer,
} from "@/lib/batikBorderEngine";

export { BINTIK_PATTERN_PRESETS, createSeededRng };

export interface GenerateBintikTextureParams {
  widthPx: number;
  heightPx: number;
  pxPerCm: number;
  baseColorHex: string;
  clipPathId: string;
  placementZones: PlacementZoneBox[];
  seed: number;
  patternStyle?: BintikPatternStyle;
  viewSide?: ViewSide;
}

/**
 * Menghasilkan Lapisan 1: Latar Tekstur Bintik berpola sesuai templat bintik terpilih.
 */
export function generateBintikTextureLayer(
  params: GenerateBintikTextureParams
): BintikTextureLayerResult & { zoneSummaries: FillZoneSummary[] } {
  return generateBintikPatternLayer(params);
}

/**
 * Orkestrator 4 lapisan pola pengisi Benang Bintik (deterministik untuk satu sisi pola):
 * Lapisan 1: Latar Bintik -> Lapisan 2: Silang & Belah Ketupat ->
 * Lapisan 3: Isen-Isen Bajakah Kalalawit (3 ukuran) -> Lapisan 4: Border Tumpal Segitiga.
 */
export function composeBatikFillLayers(params: {
  template: GarmentTemplate;
  side: ViewSide;
  baseColorHex: string;
  fillLayersConfig: BatikFillLayersConfig;
  sideItems: CanvasObjectItem[];
  motifs: MotifItem[];
}): CompositeFillLayersResult {
  const { template, side, baseColorHex, fillLayersConfig, sideItems, motifs } = params;
  const viewConfig = template.tampilan[side];
  const baseSeed =
    side === "tampak_depan" ? fillLayersConfig.seed : fillLayersConfig.seed + 101;

  const layersSvg: string[] = [];
  const zoneSummaries: FillZoneSummary[] = [];
  const colorsSet = new Set<string>();

  let bintikDotCount = 0;
  let crossDiamondCount = 0;
  let tumpalTriangleCount = 0;
  const isenCounts = { total: 0, besar: 0, sedang: 0, kecil: 0 };

  // Lapisan 1: Tekstur Latar Bintik (sesuai templat motif latar bintik yang dipilih)
  if (fillLayersConfig.enableBintikTexture) {
    const bintikRes = generateBintikPatternLayer({
      widthPx: template.calibrasi_kanvas.widthPx || 900,
      heightPx: template.calibrasi_kanvas.heightPx || 740,
      pxPerCm: template.calibrasi_kanvas.pxPerCm || 7.0,
      baseColorHex,
      clipPathId: viewConfig.clip_region_id,
      placementZones: viewConfig.placementZones,
      seed: baseSeed,
      patternStyle: fillLayersConfig.bintikPattern,
      viewSide: side,
    });
    if (bintikRes.svgMarkup) layersSvg.push(bintikRes.svgMarkup);
    bintikDotCount = bintikRes.dotCount;
    zoneSummaries.push(...bintikRes.zoneSummaries);
    bintikRes.colorsUsed.forEach((c) => colorsSet.add(c));
  }

  // Lapisan 2: Pola Silang & Belah Ketupat Tipis (pembatas antarzona)
  let crossOccupiedBoxes = [] as ReturnType<
    typeof generateCrossDiamondLayer
  >["occupiedBoxes"];
  if (fillLayersConfig.enableCrossDiamond) {
    const crossRes = generateCrossDiamondLayer({
      template,
      side,
      baseColorHex,
      sideItems,
      motifs,
    });
    if (crossRes.svgMarkup) layersSvg.push(crossRes.svgMarkup);
    crossDiamondCount = crossRes.elementCount;
    crossOccupiedBoxes = crossRes.occupiedBoxes;
    zoneSummaries.push(...crossRes.zoneSummaries);
    crossRes.colorsUsed.forEach((c) => colorsSet.add(c));
  }

  // Lapisan 3: Motif Pengisi (Isen-Isen) Bajakah Kalalawit 3 Tingkat Ukuran
  if (fillLayersConfig.enableIsenIsen) {
    const isenRng = createSeededRng(baseSeed + 709);
    const isenRes = generateBajakahIsenLayer({
      template,
      side,
      baseColorHex,
      sideItems,
      motifs,
      rng: isenRng,
      strictOccupiedBoxes: crossOccupiedBoxes,
    });
    if (isenRes.svgMarkup) layersSvg.push(isenRes.svgMarkup);
    isenCounts.total = isenRes.counts.total;
    isenCounts.besar = isenRes.counts.besar;
    isenCounts.sedang = isenRes.counts.sedang;
    isenCounts.kecil = isenRes.counts.kecil;
    zoneSummaries.push(...isenRes.zoneSummaries);
    isenRes.colorsUsed.forEach((c) => colorsSet.add(c));
  }

  // Lapisan 4: Border Tumpal Segitiga Kelim Bawah & Manset Lengan
  if (fillLayersConfig.enableTumpalBorder) {
    const tumpalRes = generateTumpalBorderLayer({
      template,
      side,
      baseColorHex,
    });
    if (tumpalRes.svgMarkup) layersSvg.push(tumpalRes.svgMarkup);
    tumpalTriangleCount = tumpalRes.triangleCount;
    zoneSummaries.push(...tumpalRes.zoneSummaries);
    tumpalRes.colorsUsed.forEach((c) => colorsSet.add(c));
  }

  return {
    svgMarkup: layersSvg.join("\n"),
    bintikDotCount,
    isenCounts,
    crossDiamondCount,
    tumpalTriangleCount,
    zoneSummaries,
    colorsUsed: Array.from(colorsSet),
  };
}

/**
 * Helper terpusat untuk menghasilkan markup SVG seluruh lapisan pengisi pada satu sisi pola.
 */
export function buildFillUnderlayForSide(params: {
  template: GarmentTemplate;
  side: ViewSide;
  baseColorHex: string;
  fillLayersConfig: BatikFillLayersConfig;
  sideItems?: CanvasObjectItem[];
  motifs?: MotifItem[];
}): string | null {
  const {
    template,
    side,
    baseColorHex,
    fillLayersConfig,
    sideItems = [],
    motifs = [],
  } = params;

  const composite = composeBatikFillLayers({
    template,
    side,
    baseColorHex,
    fillLayersConfig,
    sideItems,
    motifs,
  });

  return composite.svgMarkup.trim().length > 0 ? composite.svgMarkup : null;
}
