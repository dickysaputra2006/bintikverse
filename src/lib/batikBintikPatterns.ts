import type {
  BintikPatternStyle,
  BintikTextureLayerResult,
  FillZoneSummary,
  PlacementZoneBox,
  ViewSide,
} from "@/types/bintik";
import { detectOccupiedZones } from "@/lib/pakemEngine";
import { isColorDark } from "@/lib/svgTintService";
import {
  pickWeightedColor,
  resolveFillPaletteForFabric,
} from "@/lib/batikFillPalette";

export interface BintikPatternPresetMeta {
  id: BintikPatternStyle;
  nama: string;
  deskripsiSingkat: string;
}

/**
 * 6 templat variasi motif latar bintik orisinal berbasis geometri prosedural
 * yang terinspirasi ragam ekspresi budaya komunal Benang Bintik Kalimantan Tengah
 * (bebas hak cipta pihak ketiga; seluruh elemen digenerate matematis).
 */
export const BINTIK_PATTERN_PRESETS: BintikPatternPresetMeta[] = [
  {
    id: "cecek_half_drop",
    nama: "Bintik Cecek Klasik",
    deskripsiSingkat: "Titik canting 0,15–0,4 cm bergeser half-drop taburan Manyanggar",
  },
  {
    id: "cecek_pitu",
    nama: "Cecek Pitu (Kuntum Titik)",
    deskripsiSingkat: "Rumpun 5–7 titik cecek membentuk bunga bintang berulang diagonal",
  },
  {
    id: "sulur_kalalawit_penuh",
    nama: "Sulur Kait Kalalawit",
    deskripsiSingkat: "Sulur kait spiral S/C halus multi-warna merata di seluruh latar kain",
  },
  {
    id: "galaran_ombak",
    nama: "Alur Sungai Kahayan",
    deskripsiSingkat: "Deretan titik bintik & lengkung lembut bergelombang arus sungai",
  },
  {
    id: "kisi_belah_ketupat",
    nama: "Kisi Belah Ketupat",
    deskripsiSingkat: "Kisi tipis belah ketupat geometris Rampang Garantung bertitik inti",
  },
  {
    id: "serat_benang_tenun",
    nama: "Lajur Serat Benang",
    deskripsiSingkat: "Jalur vertikal halus memadukan serat benang tenun Dayak & bintik",
  },
];

/**
 * PRNG deterministik Mulberry32 agar seluruh variasi tekstur bintik identik untuk seed sama.
 */
export function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function isNearAnyPlacementZone(
  x: number,
  y: number,
  zones: PlacementZoneBox[],
  marginPx: number
): boolean {
  if (zones.length === 0) return true;
  return zones.some(
    (z) =>
      x >= z.x - marginPx &&
      x <= z.x + z.width + marginPx &&
      y >= z.y - marginPx &&
      y <= z.y + z.height + marginPx
  );
}

export interface GenerateBintikPatternParams {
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
 * Menghasilkan Lapisan 1 tekstur dasar kain sesuai jenis motif latar bintik yang dipilih,
 * ter-clip presisi pada siluet pakaian/kain dan hanya memakai palet resmi adaptif.
 */
export function generateBintikPatternLayer(
  params: GenerateBintikPatternParams
): BintikTextureLayerResult & { zoneSummaries: FillZoneSummary[] } {
  const {
    widthPx,
    heightPx,
    pxPerCm,
    baseColorHex,
    clipPathId,
    placementZones,
    seed,
    patternStyle = "cecek_half_drop",
    viewSide = "tampak_depan",
  } = params;

  const rng = createSeededRng(seed);
  const darkCloth = isColorDark(baseColorHex);
  const adaptive = resolveFillPaletteForFabric(baseColorHex);
  const minDiameterCm = 0.15;
  const maxDiameterCm = 0.4;
  const minOpacity = 0.12;
  const maxOpacity = darkCloth ? 0.25 : 0.21;
  const zoneBoundMargin = 46;

  const elements: string[] = [];
  const colorsSet = new Set<string>();
  const zoneCounts = new Map<string, { label: string; count: number }>();

  const bumpZoneCount = (cx: number, cy: number) => {
    const { primaryZone } = detectOccupiedZones(
      { left: cx - 1, top: cy - 1, width: 2, height: 2 },
      placementZones
    );
    const zId = primaryZone?.id ?? "badan_umum";
    const zLabel = primaryZone?.label ?? "Bidang Utama Kain";
    const entry = zoneCounts.get(zId);
    if (entry) entry.count += 1;
    else zoneCounts.set(zId, { label: zLabel, count: 1 });
  };

  const randOpacity = (min = minOpacity, max = maxOpacity) =>
    (Math.round((min + rng() * (max - min)) * 100) / 100).toFixed(2);

  let gridSpacingCm = 1.5;

  if (patternStyle === "cecek_half_drop") {
    gridSpacingCm = 1.5;
    const stepPx = Math.max(8, gridSpacingCm * pxPerCm);
    const rows = Math.ceil(heightPx / stepPx) + 1;
    const cols = Math.ceil(widthPx / stepPx) + 1;

    for (let row = 0; row < rows; row += 1) {
      const halfDropX = row % 2 === 1 ? stepPx * 0.5 : 0;
      for (let col = 0; col < cols; col += 1) {
        const cx = col * stepPx + halfDropX + (rng() - 0.5) * 0.22 * stepPx;
        const cy = row * stepPx + (rng() - 0.5) * 0.22 * stepPx;
        if (
          cx < 0 ||
          cx > widthPx ||
          cy < 0 ||
          cy > heightPx ||
          !isNearAnyPlacementZone(cx, cy, placementZones, zoneBoundMargin)
        ) {
          rng();
          rng();
          rng();
          continue;
        }
        const diameterCm = minDiameterCm + rng() * (maxDiameterCm - minDiameterCm);
        const r = Math.max(0.65, (diameterCm / 2) * pxPerCm);
        const fill = pickWeightedColor(adaptive.bintikColors, rng());
        const op = randOpacity();
        colorsSet.add(fill);
        bumpZoneCount(cx, cy);
        elements.push(
          `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${r.toFixed(
            2
          )}" fill="${fill}" fill-opacity="${op}"/>`
        );

        if (rng() < 0.35) {
          const satAngle = rng() * Math.PI * 2;
          const dist = Math.max(2.6, r * 2.1 + 1.4);
          const sx = cx + Math.cos(satAngle) * dist;
          const sy = cy + Math.sin(satAngle) * dist;
          const satR = Math.max(0.6, ((minDiameterCm + rng() * 0.09) / 2) * pxPerCm);
          const satColor = adaptive.bintikColors[1]?.hex ?? adaptive.bintikColors[0].hex;
          colorsSet.add(satColor);
          bumpZoneCount(sx, sy);
          elements.push(
            `<circle cx="${sx.toFixed(1)}" cy="${sy.toFixed(1)}" r="${satR.toFixed(
              2
            )}" fill="${satColor}" fill-opacity="${randOpacity(minOpacity, 0.21)}"/>`
          );
        }
      }
    }
  } else if (patternStyle === "cecek_pitu") {
    // Rumpun bunga 5-7 titik (Cecek Pitu) pola half-drop diagonal
    gridSpacingCm = 2.6;
    const stepPx = Math.max(12, gridSpacingCm * pxPerCm);
    const rows = Math.ceil(heightPx / stepPx) + 1;
    const cols = Math.ceil(widthPx / stepPx) + 1;
    const petalRingPx = Math.max(3.6, 0.55 * pxPerCm);
    const centerR = Math.max(0.9, (0.28 / 2) * pxPerCm);
    const petalR = Math.max(0.7, (0.18 / 2) * pxPerCm);

    for (let row = 0; row < rows; row += 1) {
      const halfDropX = row % 2 === 1 ? stepPx * 0.5 : 0;
      for (let col = 0; col < cols; col += 1) {
        const cx = col * stepPx + halfDropX + (rng() - 0.5) * 0.14 * stepPx;
        const cy = row * stepPx + (rng() - 0.5) * 0.14 * stepPx;
        if (
          cx < 0 ||
          cx > widthPx ||
          cy < 0 ||
          cy > heightPx ||
          !isNearAnyPlacementZone(cx, cy, placementZones, zoneBoundMargin)
        ) {
          continue;
        }
        const centerColor = pickWeightedColor(adaptive.bintikColors, rng());
        const petalColor =
          adaptive.bintikColors[1]?.hex ?? adaptive.bintikColors[0].hex;
        const op = randOpacity(0.14, maxOpacity);
        colorsSet.add(centerColor);
        colorsSet.add(petalColor);
        bumpZoneCount(cx, cy);

        const petals = 6;
        const baseRot = rng() * Math.PI;
        const clusterParts: string[] = [
          `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${centerR.toFixed(
            2
          )}" fill="${centerColor}" fill-opacity="${op}"/>`,
        ];
        for (let p = 0; p < petals; p += 1) {
          const ang = baseRot + (p * Math.PI * 2) / petals;
          const px = cx + Math.cos(ang) * petalRingPx;
          const py = cy + Math.sin(ang) * petalRingPx;
          clusterParts.push(
            `<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="${petalR.toFixed(
              2
            )}" fill="${petalColor}" fill-opacity="${op}"/>`
          );
        }
        elements.push(clusterParts.join(""));
      }
    }
  } else if (patternStyle === "sulur_kalalawit_penuh") {
    // Sulur kait spiral S/C multi-warna halus khas latar Benang Bintik
    gridSpacingCm = 2.8;
    const stepPx = Math.max(14, gridSpacingCm * pxPerCm);
    const rows = Math.ceil(heightPx / stepPx) + 1;
    const cols = Math.ceil(widthPx / stepPx) + 1;
    const unitScale = Math.max(0.65, stepPx / 24);

    for (let row = 0; row < rows; row += 1) {
      const halfDropX = row % 2 === 1 ? stepPx * 0.5 : 0;
      for (let col = 0; col < cols; col += 1) {
        const cx = col * stepPx + halfDropX + (rng() - 0.5) * 0.14 * stepPx;
        const cy = row * stepPx + (rng() - 0.5) * 0.14 * stepPx;
        if (
          cx < 0 ||
          cx > widthPx ||
          cy < 0 ||
          cy > heightPx ||
          !isNearAnyPlacementZone(cx, cy, placementZones, zoneBoundMargin)
        ) {
          continue;
        }
        const cStroke = pickWeightedColor(adaptive.bintikColors, rng());
        const cDot =
          adaptive.bintikColors[Math.floor(rng() * adaptive.bintikColors.length)]?.hex ??
          cStroke;
        const rot = ((row + col) % 4) * 90 + (rng() - 0.5) * 30;
        const flipX = rng() > 0.5 ? -unitScale : unitScale;
        const op = randOpacity(0.14, maxOpacity);

        colorsSet.add(cStroke);
        colorsSet.add(cDot);
        bumpZoneCount(cx, cy);
        elements.push(
          `<g transform="translate(${cx.toFixed(1)},${cy.toFixed(
            1
          )}) rotate(${rot.toFixed(1)}) scale(${flipX.toFixed(
            2
          )},${unitScale.toFixed(2)})" opacity="${op}">
            <path d="M -6 5 Q -8 -2 -1 -5 A 4 4 0 1 1 3 1 M 6 -5 Q 8 2 1 5 A 4 4 0 1 1 -3 -1" fill="none" stroke="${cStroke}" stroke-width="1.35" stroke-linecap="round"/>
            <circle cx="0" cy="0" r="1.4" fill="${cDot}"/>
          </g>`
        );
      }
    }
  } else if (patternStyle === "galaran_ombak") {
    // Alur gelombang arus sungai Kahayan + titik bintik mengikuti irama gelombang
    gridSpacingCm = 1.6;
    const stepX = Math.max(8, 1.3 * pxPerCm);
    const stepY = Math.max(10, 1.8 * pxPerCm);
    const ampPx = Math.max(3, 0.5 * pxPerCm);
    const rows = Math.ceil(heightPx / stepY) + 1;
    const cols = Math.ceil(widthPx / stepX) + 1;

    for (let row = 0; row < rows; row += 1) {
      const waveColor =
        adaptive.bintikColors[row % adaptive.bintikColors.length]?.hex ??
        adaptive.bintikColors[0].hex;
      colorsSet.add(waveColor);

      for (let col = 0; col < cols; col += 1) {
        const cx = col * stepX;
        const phase = col * 0.65 + row * 0.9;
        const cy = row * stepY + Math.sin(phase) * ampPx;
        if (
          cx < 0 ||
          cx > widthPx ||
          cy < 0 ||
          cy > heightPx ||
          !isNearAnyPlacementZone(cx, cy, placementZones, zoneBoundMargin)
        ) {
          continue;
        }
        const r = Math.max(0.7, ((0.18 + (col % 3) * 0.05) / 2) * pxPerCm);
        const dotColor = pickWeightedColor(adaptive.bintikColors, rng());
        colorsSet.add(dotColor);
        bumpZoneCount(cx, cy);
        elements.push(
          `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${r.toFixed(
            2
          )}" fill="${dotColor}" fill-opacity="${randOpacity(0.13, maxOpacity)}"/>`
        );
      }
    }
  } else if (patternStyle === "kisi_belah_ketupat") {
    // Kisi tipis belah ketupat geometris & titik pusat
    gridSpacingCm = 2.4;
    const stepPx = Math.max(12, gridSpacingCm * pxPerCm);
    const rows = Math.ceil(heightPx / stepPx) + 1;
    const cols = Math.ceil(widthPx / stepPx) + 1;
    const hr = stepPx * 0.42;
    const sw = Math.max(0.5, 0.06 * pxPerCm).toFixed(2);
    const dotR = Math.max(0.75, (0.24 / 2) * pxPerCm).toFixed(2);

    for (let row = 0; row < rows; row += 1) {
      const halfDropX = row % 2 === 1 ? stepPx * 0.5 : 0;
      for (let col = 0; col < cols; col += 1) {
        const cx = col * stepPx + halfDropX;
        const cy = row * stepPx;
        if (
          cx < 0 ||
          cx > widthPx ||
          cy < 0 ||
          cy > heightPx ||
          !isNearAnyPlacementZone(cx, cy, placementZones, zoneBoundMargin)
        ) {
          continue;
        }
        const lineColor = pickWeightedColor(adaptive.bintikColors, rng());
        const dotColor =
          adaptive.bintikColors[1]?.hex ?? adaptive.bintikColors[0].hex;
        const op = randOpacity(0.12, Math.min(0.22, maxOpacity));
        colorsSet.add(lineColor);
        colorsSet.add(dotColor);
        bumpZoneCount(cx, cy);
        elements.push(
          `<g opacity="${op}">
            <polygon points="${cx.toFixed(1)},${(cy - hr).toFixed(1)} ${(cx + hr).toFixed(
            1
          )},${cy.toFixed(1)} ${cx.toFixed(1)},${(cy + hr).toFixed(1)} ${(
            cx - hr
          ).toFixed(1)},${cy.toFixed(
            1
          )}" fill="none" stroke="${lineColor}" stroke-width="${sw}"/>
            <circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${dotR}" fill="${dotColor}"/>
          </g>`
        );
      }
    }
  } else {
    // serat_benang_tenun: Lajur vertikal serat benang + titik cecek teratur
    gridSpacingCm = 1.8;
    const stepX = Math.max(10, 1.8 * pxPerCm);
    const stepY = Math.max(8, 1.3 * pxPerCm);
    const cols = Math.ceil(widthPx / stepX) + 1;
    const rows = Math.ceil(heightPx / stepY) + 1;
    const sw = Math.max(0.55, 0.07 * pxPerCm).toFixed(2);
    const dashHalf = stepY * 0.28;
    const dotR = Math.max(0.7, (0.2 / 2) * pxPerCm).toFixed(2);

    for (let col = 0; col < cols; col += 1) {
      const cx = col * stepX;
      const isDashCol = col % 2 === 0;
      const colColor =
        adaptive.bintikColors[col % adaptive.bintikColors.length]?.hex ??
        adaptive.bintikColors[0].hex;
      colorsSet.add(colColor);

      for (let row = 0; row < rows; row += 1) {
        const cy = row * stepY + (col % 2 === 1 ? stepY * 0.5 : 0);
        if (
          cx < 0 ||
          cx > widthPx ||
          cy < 0 ||
          cy > heightPx ||
          !isNearAnyPlacementZone(cx, cy, placementZones, zoneBoundMargin)
        ) {
          continue;
        }
        const op = randOpacity(0.13, maxOpacity);
        bumpZoneCount(cx, cy);
        if (isDashCol) {
          elements.push(
            `<line x1="${cx.toFixed(1)}" y1="${(cy - dashHalf).toFixed(1)}" x2="${cx.toFixed(
              1
            )}" y2="${(cy + dashHalf).toFixed(
              1
            )}" stroke="${colColor}" stroke-width="${sw}" stroke-linecap="round" stroke-opacity="${op}"/>`
          );
        } else {
          const fill = pickWeightedColor(adaptive.bintikColors, rng());
          colorsSet.add(fill);
          elements.push(
            `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(
              1
            )}" r="${dotR}" fill="${fill}" fill-opacity="${op}"/>`
          );
        }
      }
    }
  }

  const presetMeta =
    BINTIK_PATTERN_PRESETS.find((p) => p.id === patternStyle) ??
    BINTIK_PATTERN_PRESETS[0];

  const safeClipId = clipPathId || "clip-garment-body";
  /* Lapisan 1: Latar Tekstur Bintik sesuai jenis motif latar yang dipilih */
  const svgMarkup = `<!-- Lapisan 1: ${presetMeta.nama} (Adaptif Warna Kain) -->\n<g id="bintik-texture-layer" data-bintik-pattern="${patternStyle}" clip-path="url(#${safeClipId})" pointer-events="none">${elements.join(
    ""
  )}</g>`;

  const zoneSummaries: FillZoneSummary[] = Array.from(zoneCounts.entries()).map(
    ([zoneId, entry]) => ({
      viewSide,
      zoneId,
      zoneLabel: entry.label,
      layerKind: "bintik",
      jenisLabel: `Tekstur Latar: ${presetMeta.nama}`,
      count: entry.count,
      sizeRangeCm: `${minDiameterCm.toFixed(2)}-${maxDiameterCm.toFixed(2)} cm`,
      gridSpacingCm: `${gridSpacingCm.toFixed(1)} cm`,
    })
  );

  return {
    svgMarkup,
    dotCount: elements.length,
    gridSpacingCm,
    minDiameterCm,
    maxDiameterCm,
    colorsUsed: Array.from(colorsSet),
    opacityRange: [minOpacity, maxOpacity],
    zoneSummaries,
  };
}
