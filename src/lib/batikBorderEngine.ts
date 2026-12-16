import type {
  CanvasObjectItem,
  FillZoneSummary,
  GarmentTemplate,
  MotifItem,
  ViewSide,
} from "@/types/bintik";
import { type RectBox } from "@/lib/pakemEngine";
import { resolveFillPaletteForFabric } from "@/lib/batikFillPalette";
import {
  boxesOverlap,
  collectStrictAndMainBoxes,
  expandBox,
} from "@/lib/batikCollisionEngine";

export interface CrossDiamondLayerResult {
  svgMarkup: string;
  elementCount: number;
  strokeWidthCm: number;
  colorsUsed: string[];
  zoneSummaries: FillZoneSummary[];
  occupiedBoxes: RectBox[];
}

/**
 * Menggambar satu unit motif silang & belah ketupat (ceplok/kawung tipis pembatas antarzona).
 */
function renderDiamondCrossCell(params: {
  cx: number;
  cy: number;
  halfSizePx: number;
  strokeWidthPx: number;
  primaryColor: string;
  secondaryColor: string;
  opacity: number;
}): string {
  const { cx, cy, halfSizePx, strokeWidthPx, primaryColor, secondaryColor, opacity } =
    params;
  const r = halfSizePx;
  const ir = r * 0.45;
  const ptsOuter = `${cx.toFixed(1)},${(cy - r).toFixed(1)} ${(cx + r).toFixed(
    1
  )},${cy.toFixed(1)} ${cx.toFixed(1)},${(cy + r).toFixed(1)} ${(cx - r).toFixed(
    1
  )},${cy.toFixed(1)}`;
  const ptsInner = `${cx.toFixed(1)},${(cy - ir).toFixed(1)} ${(cx + ir).toFixed(
    1
  )},${cy.toFixed(1)} ${cx.toFixed(1)},${(cy + ir).toFixed(1)} ${(cx - ir).toFixed(
    1
  )},${cy.toFixed(1)}`;

  return `<g opacity="${opacity.toFixed(2)}">
    <polygon points="${ptsOuter}" fill="none" stroke="${primaryColor}" stroke-width="${strokeWidthPx.toFixed(
    2
  )}"/>
    <line x1="${(cx - r * 0.72).toFixed(1)}" y1="${(cy - r * 0.72).toFixed(
    1
  )}" x2="${(cx + r * 0.72).toFixed(1)}" y2="${(cy + r * 0.72).toFixed(
    1
  )}" stroke="${secondaryColor}" stroke-width="${(strokeWidthPx * 0.85).toFixed(2)}"/>
    <line x1="${(cx + r * 0.72).toFixed(1)}" y1="${(cy - r * 0.72).toFixed(
    1
  )}" x2="${(cx - r * 0.72).toFixed(1)}" y2="${(cy + r * 0.72).toFixed(
    1
  )}" stroke="${secondaryColor}" stroke-width="${(strokeWidthPx * 0.85).toFixed(2)}"/>
    <polygon points="${ptsInner}" fill="none" stroke="${primaryColor}" stroke-width="${(
    strokeWidthPx * 0.8
  ).toFixed(2)}"/>
  </g>`;
}

/**
 * Menghasilkan Lapisan 2: Pola Silang & Belah Ketupat Tipis (0,05-0,10 cm) sebagai pembatas
 * antarzona (mengapit plaket, garis yoke belakang, garis pembatas kelim, dan tepi kain) tanpa menimpa STRICT.
 */
export function generateCrossDiamondLayer(params: {
  template: GarmentTemplate;
  side: ViewSide;
  baseColorHex: string;
  sideItems: CanvasObjectItem[];
  motifs: MotifItem[];
}): CrossDiamondLayerResult {
  const { template, side, baseColorHex, sideItems, motifs } = params;
  const pxPerCm = template.calibrasi_kanvas.pxPerCm || 7.0;
  const palette = resolveFillPaletteForFabric(baseColorHex);
  const viewConfig = template.tampilan[side];
  const { strictBoxes } = collectStrictAndMainBoxes(sideItems, motifs);
  const strictMarginPx = 0.8 * pxPerCm;

  const strokeWidthCm = 0.08; // Dalam rentang 0,05 - 0,10 cm
  const strokeWidthPx = Math.max(0.55, strokeWidthCm * pxPerCm);
  const stepPx = 1.65 * pxPerCm;
  const halfSizePx = Math.max(2.6, 0.56 * pxPerCm);

  const elements: string[] = [];
  const occupiedBoxes: RectBox[] = [];
  const zoneCounts = new Map<string, { label: string; count: number }>();

  const tryPlaceCell = (
    cx: number,
    cy: number,
    zoneId: string,
    zoneLabel: string,
    opacity = 0.28
  ) => {
    const cellBox: RectBox = {
      left: cx - halfSizePx,
      top: cy - halfSizePx,
      width: halfSizePx * 2,
      height: halfSizePx * 2,
    };

    // Wajib bebas dari motif STRICT agar tidak menimpa simbol sakral
    const hitsStrict = strictBoxes.some((sb) =>
      boxesOverlap(cellBox, expandBox(sb, strictMarginPx))
    );
    if (hitsStrict) return;

    occupiedBoxes.push(cellBox);
    elements.push(
      renderDiamondCrossCell({
        cx,
        cy,
        halfSizePx,
        strokeWidthPx,
        primaryColor: palette.crossColor,
        secondaryColor: palette.crossSecondary,
        opacity,
      })
    );

    const prev = zoneCounts.get(zoneId);
    if (prev) prev.count += 1;
    else zoneCounts.set(zoneId, { label: zoneLabel, count: 1 });
  };

  if (template.id === "lembaran_kain_utuh") {
    // Garis pembatas bidang atas (y = 82) & bawah sebelum tumpal (y = 442)
    for (let x = 104; x <= 956; x += stepPx) {
      tryPlaceCell(x, 82, "bidang_atas_kain", "Pembatas Atas Kain", 0.3);
      tryPlaceCell(x, 442, "bidang_bawah_kain", "Pembatas Bawah Sebelum Tumpal", 0.3);
    }
    // Pembatas kepala kain vertikal kiri & kanan
    for (let y = 96; y <= 428; y += stepPx) {
      tryPlaceCell(92, y, "pinggiran_kiri_kanan", "Pembatas Kepala Kain Kiri", 0.28);
      tryPlaceCell(968, y, "pinggiran_kiri_kanan", "Pembatas Kepala Kain Kanan", 0.28);
    }
  } else {
    const isBlouse = template.id === "blus_wanita";
    const leftEdge = isBlouse ? 286 : 268;
    const rightEdge = isBlouse ? 614 : 632;
    const lowerDividerY = isBlouse ? 526 : 550;

    // 1. Pembatas di atas kelim tumpal bawah
    for (let x = leftEdge; x <= rightEdge; x += stepPx) {
      tryPlaceCell(x, lowerDividerY, "badan_bawah", "Pembatas Kelim Bawah", 0.28);
    }

    if (side === "tampak_depan") {
      // 2. Pembatas mengapit kanan-kiri plaket kancing tengah
      const plaketLeftX = isBlouse ? 430 : 424;
      const plaketRightX = isBlouse ? 470 : 476;
      const startY = isBlouse ? 164 : 148;
      const endY = lowerDividerY - stepPx * 0.8;
      for (let y = startY; y <= endY; y += stepPx) {
        tryPlaceCell(
          plaketLeftX,
          y,
          "plaket_kancing",
          "Pembatas Sisi Kanan Plaket Kancing",
          0.27
        );
        tryPlaceCell(
          plaketRightX,
          y,
          "plaket_kancing",
          "Pembatas Sisi Kiri Plaket Kancing",
          0.27
        );
      }
    } else {
      // 3. Garis pembatas yoke punggung atas belakang
      const yokeY = isBlouse ? 202 : 206;
      const yokeLeft = isBlouse ? 298 : 278;
      const yokeRight = isBlouse ? 602 : 622;
      for (let x = yokeLeft; x <= yokeRight; x += stepPx) {
        tryPlaceCell(x, yokeY, "punggung_atas", "Pembatas Garis Yoke Punggung", 0.28);
      }
    }
  }

  const zoneSummaries: FillZoneSummary[] = Array.from(zoneCounts.entries()).map(
    ([zoneId, info]) => ({
      viewSide: side,
      zoneId,
      zoneLabel: info.label,
      layerKind: "silang_ketupat",
      jenisLabel: "Pola Silang & Belah Ketupat Tipis",
      count: info.count,
      sizeRangeCm: `${strokeWidthCm.toFixed(2)} cm (garis)`,
      gridSpacingCm: `${(stepPx / pxPerCm).toFixed(1)} cm`,
    })
  );

  const safeClipId = viewConfig.clip_region_id || "clip-garment-body";
  /* Lapisan 2: Pola Silang & Belah Ketupat Tipis Pembatas Antarzona */
  const svgMarkup =
    elements.length > 0
      ? `<!-- Lapisan 2: Pola Silang & Belah Ketupat Tipis Pembatas Antarzona -->\n<g id="cross-diamond-layer" clip-path="url(#${safeClipId})" pointer-events="none">${elements.join(
          ""
        )}</g>`
      : "";

  return {
    svgMarkup,
    elementCount: elements.length,
    strokeWidthCm,
    colorsUsed: [palette.crossColor, palette.crossSecondary],
    zoneSummaries,
    occupiedBoxes,
  };
}

export interface TumpalBorderLayerResult {
  svgMarkup: string;
  triangleCount: number;
  colorsUsed: string[];
  zoneSummaries: FillZoneSummary[];
}

function drawTumpalAlongSegment(params: {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  inwardX: number;
  inwardY: number;
  triWidthPx: number;
  triHeightPx: number;
  colorA: string;
  colorB: string;
  strokeColor: string;
}): { paths: string[]; count: number } {
  const {
    x1,
    y1,
    x2,
    y2,
    inwardX,
    inwardY,
    triWidthPx,
    triHeightPx,
    colorA,
    colorB,
    strokeColor,
  } = params;

  const totalLen = Math.hypot(x2 - x1, y2 - y1);
  const count = Math.max(2, Math.floor(totalLen / triWidthPx));
  const stepX = (x2 - x1) / count;
  const stepY = (y2 - y1) / count;

  const paths: string[] = [];
  for (let i = 0; i < count; i += 1) {
    const bx1 = x1 + stepX * i;
    const by1 = y1 + stepY * i;
    const bx2 = x1 + stepX * (i + 1);
    const by2 = y1 + stepY * (i + 1);
    const midX = (bx1 + bx2) / 2;
    const midY = (by1 + by2) / 2;
    const tipX = midX + inwardX * triHeightPx;
    const tipY = midY + inwardY * triHeightPx;

    // Segitiga bagian dalam tipis untuk detail tradisional tumpal Pucuk Rabung
    const in1x = bx1 + (bx2 - bx1) * 0.25 + inwardX * (triHeightPx * 0.14);
    const in1y = by1 + (by2 - by1) * 0.25 + inwardY * (triHeightPx * 0.14);
    const in2x = bx1 + (bx2 - bx1) * 0.75 + inwardX * (triHeightPx * 0.14);
    const in2y = by1 + (by2 - by1) * 0.75 + inwardY * (triHeightPx * 0.14);
    const inTipX = midX + inwardX * (triHeightPx * 0.72);
    const inTipY = midY + inwardY * (triHeightPx * 0.72);

    const fill = i % 2 === 0 ? colorA : colorB;
    const accentStroke = i % 2 === 0 ? colorB : colorA;

    paths.push(
      `<polygon points="${bx1.toFixed(1)},${by1.toFixed(1)} ${bx2.toFixed(
        1
      )},${by2.toFixed(1)} ${tipX.toFixed(1)},${tipY.toFixed(
        1
      )}" fill="${fill}" stroke="${strokeColor}" stroke-width="1.2" stroke-linejoin="round"/>`,
      `<polygon points="${in1x.toFixed(1)},${in1y.toFixed(1)} ${in2x.toFixed(
        1
      )},${in2y.toFixed(1)} ${inTipX.toFixed(1)},${inTipY.toFixed(
        1
      )}" fill="none" stroke="${accentStroke}" stroke-width="0.9" stroke-linejoin="round"/>`
    );
  }

  return { paths, count };
}

/**
 * Menghasilkan Lapisan 4: Border Tumpal Segitiga selang-seling #B91C1C dan #D99B1E
 * bergaris tepi #18181B di kelim bawah depan/belakang serta ujung manset lengan.
 */
export function generateTumpalBorderLayer(params: {
  template: GarmentTemplate;
  side: ViewSide;
  baseColorHex: string;
}): TumpalBorderLayerResult {
  const { template, side, baseColorHex } = params;
  const pxPerCm = template.calibrasi_kanvas.pxPerCm || 7.0;
  const palette = resolveFillPaletteForFabric(baseColorHex);
  const viewConfig = template.tampilan[side];

  const allPaths: string[] = [];
  const zoneSummaries: FillZoneSummary[] = [];
  let totalTriangles = 0;

  if (template.id === "lembaran_kain_utuh") {
    const triW = 3.2 * pxPerCm;
    const triH = 5.4 * pxPerCm;
    const hemSeg = drawTumpalAlongSegment({
      x1: 96,
      y1: 491,
      x2: 964,
      y2: 491,
      inwardX: 0,
      inwardY: -1,
      triWidthPx: triW,
      triHeightPx: triH,
      colorA: palette.tumpalA,
      colorB: palette.tumpalB,
      strokeColor: palette.tumpalStroke,
    });
    allPaths.push(...hemSeg.paths);
    totalTriangles += hemSeg.count;
    zoneSummaries.push({
      viewSide: side,
      zoneId: "tepi_bawah_kain",
      zoneLabel: "Tepi Bawah Kain (Tumpal Segitiga)",
      layerKind: "tumpal",
      jenisLabel: "Border Tumpal Segitiga (#B91C1C / #D99B1E)",
      count: hemSeg.count,
      sizeRangeCm: `3.2 x 5.4 cm`,
      gridSpacingCm: `3.2 cm (kontinu)`,
    });
  } else {
    const isBlouse = template.id === "blus_wanita";
    const isShort = template.id === "kemeja_lengan_pendek";

    // 1. Border tumpal kelim bawah melengkung mengikuti siluet pakaian
    const startX = isBlouse ? 276 : 264;
    const endX = isBlouse ? 624 : 636;
    const endY = isBlouse ? 574 : 595;
    const ctrlY = isBlouse ? 588 : 612;
    const hemTriW = 2.6 * pxPerCm; // ~18.2 px
    const hemTriH = 3.2 * pxPerCm; // ~22.4 px
    const hemCount = Math.max(8, Math.floor((endX - startX) / hemTriW));
    const stepX = (endX - startX) / hemCount;

    const evalHemY = (x: number) => {
      const t = (x - startX) / (endX - startX);
      return (1 - t) * (1 - t) * endY + 2 * (1 - t) * t * ctrlY + t * t * endY;
    };

    for (let i = 0; i < hemCount; i += 1) {
      const bx1 = startX + i * stepX;
      const bx2 = startX + (i + 1) * stepX;
      const by1 = evalHemY(bx1) - 3;
      const by2 = evalHemY(bx2) - 3;
      const midX = (bx1 + bx2) / 2;
      const midY = (by1 + by2) / 2;
      const tipY = midY - hemTriH;

      const fill = i % 2 === 0 ? palette.tumpalA : palette.tumpalB;
      const accentStroke = i % 2 === 0 ? palette.tumpalB : palette.tumpalA;
      const in1x = bx1 + (bx2 - bx1) * 0.25;
      const in2x = bx1 + (bx2 - bx1) * 0.75;
      const inY = midY - hemTriH * 0.14;

      allPaths.push(
        `<polygon points="${bx1.toFixed(1)},${by1.toFixed(1)} ${bx2.toFixed(
          1
        )},${by2.toFixed(1)} ${midX.toFixed(1)},${tipY.toFixed(
          1
        )}" fill="${fill}" stroke="${palette.tumpalStroke}" stroke-width="1.2" stroke-linejoin="round"/>`,
        `<polygon points="${in1x.toFixed(1)},${inY.toFixed(1)} ${in2x.toFixed(
          1
        )},${inY.toFixed(1)} ${midX.toFixed(1)},${(midY - hemTriH * 0.7).toFixed(
          1
        )}" fill="none" stroke="${accentStroke}" stroke-width="0.9" stroke-linejoin="round"/>`
      );
    }
    totalTriangles += hemCount;
    zoneSummaries.push({
      viewSide: side,
      zoneId: "ujung_bawah",
      zoneLabel:
        side === "tampak_depan"
          ? "Kelim / Ujung Bawah Depan"
          : "Kelim / Ujung Bawah Belakang",
      layerKind: "tumpal",
      jenisLabel: "Border Tumpal Segitiga (#B91C1C / #D99B1E)",
      count: hemCount,
      sizeRangeCm: "2.6 x 3.2 cm",
      gridSpacingCm: "2.6 cm (kontinu)",
    });

    // 2. Border tumpal pada ujung manset lengan kiri & kanan layar
    const cuffTriW = 2.0 * pxPerCm;
    const cuffTriH = 2.2 * pxPerCm;

    // Koordinat tepi bawah manset kiri layar serta vektor normal mengarah naik ke lengan
    const leftCuff = isBlouse
      ? { x1: 117, y1: 465, x2: 170, y2: 495, ix: 0.49, iy: -0.87 }
      : isShort
      ? { x1: 173, y1: 297, x2: 232, y2: 330, ix: 0.49, iy: -0.87 }
      : { x1: 81, y1: 486, x2: 141, y2: 520, ix: 0.49, iy: -0.87 };

    const cuffLeftRes = drawTumpalAlongSegment({
      ...leftCuff,
      inwardX: leftCuff.ix,
      inwardY: leftCuff.iy,
      triWidthPx: cuffTriW,
      triHeightPx: cuffTriH,
      colorA: palette.tumpalA,
      colorB: palette.tumpalB,
      strokeColor: palette.tumpalStroke,
    });

    const cuffRightRes = drawTumpalAlongSegment({
      x1: 900 - leftCuff.x2,
      y1: leftCuff.y2,
      x2: 900 - leftCuff.x1,
      y2: leftCuff.y1,
      inwardX: -leftCuff.ix,
      inwardY: leftCuff.iy,
      triWidthPx: cuffTriW,
      triHeightPx: cuffTriH,
      colorA: palette.tumpalA,
      colorB: palette.tumpalB,
      strokeColor: palette.tumpalStroke,
    });

    allPaths.push(...cuffLeftRes.paths, ...cuffRightRes.paths);
    const cuffTotal = cuffLeftRes.count + cuffRightRes.count;
    totalTriangles += cuffTotal;
    zoneSummaries.push({
      viewSide: side,
      zoneId: "ujung_lengan",
      zoneLabel:
        side === "tampak_depan"
          ? "Manset Lengan Kanan & Kiri (Depan)"
          : "Manset Lengan Kiri & Kanan (Belakang)",
      layerKind: "tumpal",
      jenisLabel: "Border Tumpal Segitiga (#B91C1C / #D99B1E)",
      count: cuffTotal,
      sizeRangeCm: "2.0 x 2.2 cm",
      gridSpacingCm: "2.0 cm (kontinu)",
    });
  }

  const safeClipId = viewConfig.clip_region_id || "clip-garment-body";
  /* Lapisan 4: Border Tumpal Segitiga di Kelim Bawah & Ujung Manset Lengan */
  const svgMarkup =
    allPaths.length > 0
      ? `<!-- Lapisan 4: Border Tumpal Segitiga Kelim Bawah & Manset -->\n<g id="tumpal-border-layer" clip-path="url(#${safeClipId})" pointer-events="none">${allPaths.join(
          ""
        )}</g>`
      : "";

  return {
    svgMarkup,
    triangleCount: totalTriangles,
    colorsUsed: [palette.tumpalA, palette.tumpalB, palette.tumpalStroke],
    zoneSummaries,
  };
}
