import type {
  FillZoneSummary,
  GarmentTemplate,
  MotifItem,
  PlacementZoneBox,
  ViewSide,
  CanvasObjectItem,
} from "@/types/bintik";
import { detectOccupiedZones, type RectBox } from "@/lib/pakemEngine";
import { resolveFillPaletteForFabric } from "@/lib/batikFillPalette";
import {
  collectStrictAndMainBoxes,
  getStructuralForbiddenBoxes,
  hasPlacementCollision,
  isBoxInsideGarmentSilhouette,
} from "@/lib/batikCollisionEngine";

export interface GenerateIsenLayerParams {
  template: GarmentTemplate;
  side: ViewSide;
  baseColorHex: string;
  sideItems: CanvasObjectItem[];
  motifs: MotifItem[];
  rng: () => number;
  strictOccupiedBoxes?: RectBox[];
}

export interface BajakahIsenLayerResult {
  svgMarkup: string;
  counts: {
    total: number;
    besar: number;
    sedang: number;
    kecil: number;
  };
  colorsUsed: string[];
  zoneSummaries: FillZoneSummary[];
  placedBoxes: RectBox[];
}

interface IsenTierSpec {
  tierKey: "isen_besar" | "isen_sedang" | "isen_kecil";
  jenisLabel: string;
  minCm: number;
  maxCm: number;
  gridSpacingCm: number;
  opacityRange: [number, number];
  fillGapCm: number;
}

const BAJAKAH_TIERS: IsenTierSpec[] = [
  {
    tierKey: "isen_besar",
    jenisLabel: "Bajakah Kalalawit Besar (Pendukung)",
    minCm: 4.0,
    maxCm: 5.0,
    gridSpacingCm: 6.0,
    opacityRange: [0.3, 0.42],
    fillGapCm: 0.7,
  },
  {
    tierKey: "isen_sedang",
    jenisLabel: "Bajakah Kalalawit Sedang (Isen Utama)",
    minCm: 2.5,
    maxCm: 3.5,
    gridSpacingCm: 4.0,
    opacityRange: [0.24, 0.34],
    fillGapCm: 0.45,
  },
  {
    tierKey: "isen_kecil",
    jenisLabel: "Bajakah Kalalawit Kecil (Isen Halus)",
    minCm: 1.0,
    maxCm: 1.5,
    gridSpacingCm: 2.3,
    opacityRange: [0.18, 0.28],
    fillGapCm: 0.25,
  },
];

/**
 * Membangun satu unit vektor ringkas Bajakah Kalalawit (sulur S-silang, 4 kait kalalawit,
 * dan simpul ketupat inti) pada pusat (0, 0) berdasar kotak kanonik 24x24 (-12..12).
 */
function renderBajakahGlyphSvg(params: {
  cx: number;
  cy: number;
  sizePx: number;
  angleDeg: number;
  flipX: boolean;
  flipY: boolean;
  opacity: number;
  tierKey: "isen_besar" | "isen_sedang" | "isen_kecil";
  palette: ReturnType<typeof resolveFillPaletteForFabric>["isenPalette"];
}): string {
  const { cx, cy, sizePx, angleDeg, flipX, flipY, opacity, tierKey, palette } = params;
  const scale = sizePx / 24;
  const sx = (flipX ? -scale : scale).toFixed(4);
  const sy = (flipY ? -scale : scale).toFixed(4);

  const strokePrimary = tierKey === "isen_besar" ? palette.primary : palette.secondary;
  const strokeVine = tierKey === "isen_kecil" ? palette.secondary : palette.outline;

  // Untuk ukuran kecil (<1,5 cm), pakai glif ringkas tanpa kontur tebal agar tetap halus seperti canting
  if (tierKey === "isen_kecil") {
    return `<g transform="translate(${cx.toFixed(1)},${cy.toFixed(1)}) rotate(${angleDeg.toFixed(
      1
    )}) scale(${sx},${sy})" opacity="${opacity.toFixed(2)}">
      <path d="M -9 -9 Q -2 -3 0 0 Q 2 3 9 9 M 9 -9 Q 2 -3 0 0 Q -2 3 -9 9" fill="none" stroke="${strokeVine}" stroke-width="1.5" stroke-linecap="round"/>
      <path d="M -5 -2 A 3 3 0 1 1 -8 -5 M 5 -2 A 3 3 0 1 0 8 -5 M -5 2 A 3 3 0 1 0 -8 5 M 5 2 A 3 3 0 1 1 8 5" fill="none" stroke="${strokePrimary}" stroke-width="1.35" stroke-linecap="round"/>
      <polygon points="0,-3 3,0 0,3 -3,0" fill="${palette.detail}"/>
    </g>`;
  }

  return `<g transform="translate(${cx.toFixed(1)},${cy.toFixed(1)}) rotate(${angleDeg.toFixed(
    1
  )}) scale(${sx},${sy})" opacity="${opacity.toFixed(2)}">
    <path d="M -10 -10 Q -2 -3 0 0 Q 2 3 10 10 M 10 -10 Q 2 -3 0 0 Q -2 3 -10 10" fill="none" stroke="${palette.outline}" stroke-width="1.8" stroke-linecap="round"/>
    <path d="M -10 -10 Q -2 -3 0 0 Q 2 3 10 10 M 10 -10 Q 2 -3 0 0 Q -2 3 -10 10" fill="none" stroke="${strokePrimary}" stroke-width="1.15" stroke-linecap="round"/>
    <path d="M 0 -11 Q 1.5 -5 0 0 Q -1.5 5 0 11 M -11 0 Q -5 -1.5 0 0 Q 5 1.5 11 0" fill="none" stroke="${palette.secondary}" stroke-width="0.9" stroke-linecap="round"/>
    <path d="M -6 -2 A 3.2 3.2 0 1 1 -9.2 -5.2 M 6 -2 A 3.2 3.2 0 1 0 9.2 -5.2 M -6 2 A 3.2 3.2 0 1 0 -9.2 5.2 M 6 2 A 3.2 3.2 0 1 1 9.2 5.2" fill="none" stroke="${palette.primary}" stroke-width="1.3" stroke-linecap="round"/>
    <polygon points="0,-3.2 3.2,0 0,3.2 -3.2,0" fill="${palette.detail}" stroke="${palette.outline}" stroke-width="0.6"/>
    <circle cx="0" cy="0" r="1.1" fill="${palette.accent}"/>
  </g>`;
}

/**
 * Menghasilkan Lapisan 3: Motif Pengisi (Isen-Isen) Bajakah Kalalawit dalam 3 tingkat ukuran
 * (besar 4-5 cm, sedang 2,5-3,5 cm, kecil 1-1,5 cm) pola half-drop diagonal berdeteksi tabrakan.
 */
export function generateBajakahIsenLayer(
  params: GenerateIsenLayerParams
): BajakahIsenLayerResult {
  const { template, side, baseColorHex, sideItems, motifs, rng, strictOccupiedBoxes } =
    params;
  const pxPerCm = template.calibrasi_kanvas.pxPerCm || 7.0;
  const widthPx = template.calibrasi_kanvas.widthPx || 900;
  const heightPx = template.calibrasi_kanvas.heightPx || 740;
  const viewConfig = template.tampilan[side];
  const palette = resolveFillPaletteForFabric(baseColorHex).isenPalette;

  const { strictBoxes, otherBoxes } = collectStrictAndMainBoxes(sideItems, motifs);
  const allStrictBoxes = [...strictBoxes, ...(strictOccupiedBoxes ?? [])];
  const forbiddenBoxes = getStructuralForbiddenBoxes(template, side);

  const strictMarginPx = 1.5 * pxPerCm; // Jarak aman minimal 1,5 cm dari motif STRICT
  const otherMarginPx = 0.7 * pxPerCm;
  const placedFillBoxes: RectBox[] = [];

  const glyphs: string[] = [];
  const counts = { total: 0, besar: 0, sedang: 0, kecil: 0 };
  const zoneBucket = new Map<
    string,
    {
      zone: PlacementZoneBox;
      spec: IsenTierSpec;
      count: number;
    }
  >();

  for (const spec of BAJAKAH_TIERS) {
    const stepPx = spec.gridSpacingCm * pxPerCm;
    const rows = Math.ceil(heightPx / (stepPx * 0.88)) + 1;
    const cols = Math.ceil(widthPx / stepPx) + 1;
    const fillGapPx = spec.fillGapCm * pxPerCm;

    for (let row = 0; row < rows; row += 1) {
      // Half-drop diagonal offset antarbaris
      const halfDropX = row % 2 === 1 ? stepPx * 0.5 : 0;

      for (let col = 0; col < cols; col += 1) {
        const jitterX = (rng() - 0.5) * 0.24 * stepPx;
        const jitterY = (rng() - 0.5) * 0.24 * stepPx;
        const cx = col * stepPx + halfDropX + jitterX;
        const cy = row * (stepPx * 0.88) + jitterY;

        const sizeCm = spec.minCm + rng() * (spec.maxCm - spec.minCm);
        const sizePx = sizeCm * pxPerCm;
        const angleDeg = (rng() * 360) - 180;
        const flipX = rng() > 0.5;
        const flipY = rng() > 0.5;
        const opacity =
          spec.opacityRange[0] +
          rng() * (spec.opacityRange[1] - spec.opacityRange[0]);

        const candidateBox: RectBox = {
          left: cx - sizePx / 2,
          top: cy - sizePx / 2,
          width: sizePx,
          height: sizePx,
        };

        if (!isBoxInsideGarmentSilhouette(candidateBox, template)) continue;

        const collided = hasPlacementCollision(candidateBox, {
          strictBoxes: allStrictBoxes,
          strictMarginPx,
          otherBoxes,
          otherMarginPx,
          forbiddenBoxes,
          placedFillBoxes,
          fillGapPx,
        });

        if (collided) continue;

        placedFillBoxes.push(candidateBox);
        counts.total += 1;
        if (spec.tierKey === "isen_besar") counts.besar += 1;
        else if (spec.tierKey === "isen_sedang") counts.sedang += 1;
        else counts.kecil += 1;

        glyphs.push(
          renderBajakahGlyphSvg({
            cx,
            cy,
            sizePx,
            angleDeg,
            flipX,
            flipY,
            opacity,
            tierKey: spec.tierKey,
            palette,
          })
        );

        const { primaryZone } = detectOccupiedZones(
          candidateBox,
          viewConfig.placementZones
        );
        const zId = primaryZone?.id ?? "area_bebas";
        const zLabel = primaryZone?.label ?? "Area Umum Kain";
        const key = `${spec.tierKey}::${zId}`;
        const existing = zoneBucket.get(key);
        if (existing) {
          existing.count += 1;
        } else {
          zoneBucket.set(key, {
            zone: primaryZone ?? {
              id: zId,
              label: zLabel,
              x: 0,
              y: 0,
              width: 0,
              height: 0,
            },
            spec,
            count: 1,
          });
        }
      }
    }
  }

  const zoneSummaries: FillZoneSummary[] = Array.from(zoneBucket.values()).map(
    (entry) => ({
      viewSide: side,
      zoneId: entry.zone.id,
      zoneLabel: entry.zone.label,
      layerKind: entry.spec.tierKey,
      jenisLabel: entry.spec.jenisLabel,
      count: entry.count,
      sizeRangeCm: `${entry.spec.minCm.toFixed(1)}-${entry.spec.maxCm.toFixed(1)} cm`,
      gridSpacingCm: `${entry.spec.gridSpacingCm.toFixed(1)} cm (half-drop)`,
    })
  );

  const colorsUsed = Array.from(
    new Set([
      palette.primary,
      palette.secondary,
      palette.outline,
      palette.detail,
      palette.accent,
    ])
  );

  const safeClipId = viewConfig.clip_region_id || "clip-garment-body";
  /* Lapisan 3: Motif Pengisi Isen-Isen Bajakah Kalalawit 3 Tingkat Ukuran */
  const svgMarkup =
    glyphs.length > 0
      ? `<!-- Lapisan 3: Isen-Isen Bajakah Kalalawit (Besar/Sedang/Kecil, jarak aman >= 1,5 cm dari STRICT) -->\n<g id="isen-bajakah-layer" clip-path="url(#${safeClipId})" pointer-events="none">${glyphs.join(
          ""
        )}</g>`
      : "";

  return {
    svgMarkup,
    counts,
    colorsUsed,
    zoneSummaries,
    placedBoxes: placedFillBoxes,
  };
}
