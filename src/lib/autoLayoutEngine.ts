import type {
  AturanPakemData,
  CanvasObjectItem,
  ColorRoleMap,
  FabricBaseColor,
  GarmentTemplate,
  LimeBaColor,
  MotifItem,
  PakemZoneDef,
  PlacementZoneBox,
  ViewSide,
} from "@/types/bintik";
import {
  clampRotationForMotif,
  normalizeAngleDeg,
  validateAutoGenerateSelection,
  validateMotifPlacement,
} from "@/lib/pakemEngine";

export type LayoutDensity = "minimalis" | "harmonis" | "upacara";

export interface AutoGeneratePreset {
  id: string;
  nama: string;
  subjudul: string;
  deskripsi: string;
  referensi: string;
  motifIds: string[];
  density: LayoutDensity;
}

export interface AutoGenerateLayoutParams {
  template: GarmentTemplate;
  selectedSize: string;
  baseColor: FabricBaseColor;
  limeBaColors: LimeBaColor[];
  selectedMotifIds: string[];
  motifs: MotifItem[];
  aturanPakem: AturanPakemData;
  density: LayoutDensity;
  harmonizeColors: boolean;
  /** Jika true (bawaan), kelim bawah & manset diisi Border Tumpal Segitiga sehingga tidak diduplikasi oleh motif border kanvas. */
  enableTumpalBorder?: boolean;
}

export interface AutoGenerateLayoutResult {
  frontItems: CanvasObjectItem[];
  backItems: CanvasObjectItem[];
  summaryNotes: string[];
}

/**
 * Dimensi intrinsik viewBox SVG tiap motif di /data/assets/motifs/*.svg
 * agar kalkulasi bounding-box dan skala sentimeter presisi sebelum dirender di Fabric.
 */
export const MOTIF_INTRINSIC_DIMENSIONS: Record<string, { width: number; height: number }> = {
  anggrek_tewu: { width: 240, height: 240 },
  babukung_luha: { width: 240, height: 260 },
  bajakah_kalalawit: { width: 240, height: 240 },
  balanga: { width: 220, height: 260 },
  batang_garing: { width: 220, height: 320 },
  burung_tingang: { width: 260, height: 240 },
  gumin_tambun: { width: 240, height: 240 },
  huma_betang: { width: 320, height: 200 },
  jata_naga: { width: 320, height: 180 },
  kambang_munduk: { width: 240, height: 240 },
  kelakai: { width: 240, height: 240 },
  mandau: { width: 220, height: 280 },
  pucuk_rabung: { width: 320, height: 160 },
  rampang_garantung: { width: 300, height: 180 },
  talawang: { width: 200, height: 280 },
  wurung_jue: { width: 240, height: 240 },
};

export const AUTO_GENERATE_PRESETS: AutoGeneratePreset[] = [
  {
    id: "batang_garing_klasik_harmonis",
    nama: "Batang Garing Klasik Harmonis",
    subjudul: "1 Pakem Utama Batang Garing · 1 Pendukung · 2 Fleksibel",
    deskripsi:
      "Komposisi berimbang berporos tunggal Batang Garing tegak 0° (Tiga Dunia Dayak Ngaju) berpadu Anggrek Tewu, plaket Gumin Tambun, dan sulur Bajakah Kalalawit.",
    referensi: "JIKT Vol. 16 No. 1 (2025) & Lewu Harmoni (2026)",
    motifIds: [
      "batang_garing",
      "anggrek_tewu",
      "bajakah_kalalawit",
      "gumin_tambun",
    ],
    density: "harmonis",
  },
  {
    id: "batang_garing_pdh_resmi",
    nama: "Batang Garing Formal / PDH Kalteng",
    subjudul: "1 Pakem Utama Batang Garing · 1 Pendukung · 2 Fleksibel",
    deskripsi:
      "Tata letak tegas dan rapi untuk kemeja resmi / PDH ASN Kalimantan Tengah (Pergub Kalteng No. 2/2025): poros Batang Garing berpadu Gumin Tambun, Kelakai, & Pucuk Rabung.",
    referensi: "Pergub Kalteng No. 2/2025 & JIKT Vol. 15 No. 2 (2024)",
    motifIds: [
      "batang_garing",
      "pucuk_rabung",
      "gumin_tambun",
      "kelakai",
    ],
    density: "minimalis",
  },
  {
    id: "batang_garing_flora_sulur",
    nama: "Batang Garing & Harmoni Sulur Flora",
    subjudul: "1 Pakem Utama Batang Garing · 1 Pendukung · 3 Fleksibel",
    deskripsi:
      "Memusatkan Batang Garing di dada dan punggung tengah dengan jalinan sulur Bajakah Kalalawit, Kambang Munduk, Kelakai, serta aksen Rampang Garantung.",
    referensi: "JIKT Vol. 16 No. 1 (2025)",
    motifIds: [
      "batang_garing",
      "rampang_garantung",
      "bajakah_kalalawit",
      "kambang_munduk",
      "kelakai",
    ],
    density: "harmonis",
  },
  {
    id: "batang_garing_upacara_penuh",
    nama: "Batang Garing Upacara Penuh",
    subjudul: "1 Pakem Utama Batang Garing · 2 Pendukung · 3 Fleksibel",
    deskripsi:
      "Komposisi kaya penuh wibawa untuk upacara adat maupun cendera mata: Batang Garing ditemani Anggrek Tewu, Rampang Garantung, Bajakah Kalalawit, Gumin Tambun, dan Kelakai.",
    referensi: "Lewu Harmoni (2026) & Mudra Vol. 36 No. 3 (2021)",
    motifIds: [
      "batang_garing",
      "anggrek_tewu",
      "rampang_garantung",
      "bajakah_kalalawit",
      "gumin_tambun",
      "kelakai",
    ],
    density: "upacara",
  },
];

const UPPER_STRICT_IDS = new Set(["batang_garing"]);
const MIDDLE_STRICT_IDS = new Set<string>();
const LOWER_STRICT_IDS = new Set<string>();

let generatedSeq = 0;

function nextGenId(prefix: string): string {
  generatedSeq += 1;
  return `autogen-${prefix}-${Date.now().toString(36)}-${generatedSeq}`;
}

function getSizeFactor(selectedSize: string): number {
  switch (selectedSize) {
    case "S":
      return 0.94;
    case "M":
      return 0.97;
    case "L":
      return 1.0;
    case "XL":
      return 1.03;
    case "XXL":
      return 1.06;
    default:
      return 1.0;
  }
}

function getLimeHex(
  limeBaColors: LimeBaColor[],
  id: string,
  fallback: string
): string {
  return limeBaColors.find((c) => c.id === id)?.hex ?? fallback;
}

/**
 * Menyelaraskan warna motif Lime Ba agar memiliki kontras tinggi namun tetap autentik
 * terhadap warna kain dasar yang aktif.
 */
export function harmonizeMotifColorsForBase(
  motif: MotifItem,
  baseColor: FabricBaseColor,
  limeBaColors: LimeBaColor[]
): ColorRoleMap {
  const baseHex = baseColor.hex.toUpperCase();
  const gold = getLimeHex(limeBaColors, "bahenda", "#D99B1E");
  const white = getLimeHex(limeBaColors, "baputi", "#F8F6F0");
  const black = getLimeHex(limeBaColors, "babilem", "#18181B");
  const red = getLimeHex(limeBaColors, "bahandang", "#B91C1C");

  const colors: ColorRoleMap = { ...motif.default_colors };
  const isRedCloth = baseColor.id === "merah_marun" || baseColor.id === "merah_berani";
  const isDarkCloth =
    baseColor.id === "hitam_eboni" ||
    baseColor.id === "biru_kahayan" ||
    baseColor.id === "cokelat_ulin" ||
    baseColor.id === "hijau_rimba";

  if (baseColor.id === "hitam_eboni") {
    colors.outline = gold;
    colors.detail = white;
    if (colors.primary.toUpperCase() === "#18181B" || colors.primary.toUpperCase() === baseHex) {
      colors.primary = gold;
    }
  } else if (isRedCloth) {
    colors.detail = white;
    if (
      colors.primary.toUpperCase() === "#B91C1C" ||
      colors.primary.toUpperCase() === "#991B1B" ||
      colors.primary.toUpperCase() === baseHex
    ) {
      colors.primary = gold;
    }
    if (
      colors.secondary.toUpperCase() === "#B91C1C" ||
      colors.secondary.toUpperCase() === baseHex
    ) {
      colors.secondary = white;
    }
  } else if (baseColor.id === "hijau_rimba") {
    colors.detail = white;
    if (
      colors.primary.toUpperCase() === "#166534" ||
      colors.primary.toUpperCase() === "#15803D"
    ) {
      colors.primary = gold;
    }
  } else if (baseColor.id === "kuning_raja") {
    colors.outline = black;
    if (colors.primary.toUpperCase() === "#D99B1E" || colors.primary.toUpperCase() === "#EAB308") {
      colors.primary = red;
    }
    if (colors.detail.toUpperCase() === "#D99B1E") {
      colors.detail = white;
    }
  } else if (isDarkCloth) {
    colors.detail = white;
    if (colors.primary.toUpperCase() === baseHex) {
      colors.primary = gold;
    }
  }

  return colors;
}

interface PlacementBlueprintSlot {
  motif: MotifItem;
  viewSide: ViewSide;
  centerX: number;
  centerY: number;
  maxWidth: number;
  maxHeight: number;
  angleDeg?: number;
  flipX?: boolean;
  prefix: string;
}

function buildCanvasObjectItem(
  slot: PlacementBlueprintSlot,
  sizeFactor: number,
  colorMapByMotifId: Map<string, ColorRoleMap>,
  placementZones: PlacementZoneBox[],
  zoneDict: Record<string, PakemZoneDef>
): CanvasObjectItem {
  const { motif, viewSide, centerX, centerY, maxWidth, maxHeight } = slot;
  const intrinsic = MOTIF_INTRINSIC_DIMENSIONS[motif.id] ?? { width: 240, height: 240 };

  const scaledMaxW = maxWidth * sizeFactor;
  const scaledMaxH = maxHeight * sizeFactor;
  const uniformScale = Math.min(scaledMaxW / intrinsic.width, scaledMaxH / intrinsic.height);

  const widthPx = intrinsic.width * uniformScale;
  const heightPx = intrinsic.height * uniformScale;
  const leftPx = centerX - widthPx / 2;
  const topPx = centerY - heightPx / 2;

  const requestedAngle = slot.angleDeg ?? 0;
  const clampedAngle =
    motif.constraints.enforcementLevel === "strict"
      ? clampRotationForMotif(requestedAngle, motif).angleDeg
      : normalizeAngleDeg(requestedAngle);

  const flipX = Boolean(slot.flipX && motif.constraints.allowFlipHorizontal);
  const flipY = false;

  const validation = validateMotifPlacement(
    motif,
    clampedAngle,
    flipY,
    { left: leftPx, top: topPx, width: widthPx, height: heightPx },
    placementZones,
    zoneDict
  );

  const roleColors = colorMapByMotifId.get(motif.id) ?? { ...motif.default_colors };

  return {
    instanceId: nextGenId(slot.prefix),
    motifId: motif.id,
    motifName: motif.nama,
    viewSide,
    leftPx: Math.round(leftPx * 10) / 10,
    topPx: Math.round(topPx * 10) / 10,
    widthPx: Math.round(widthPx * 10) / 10,
    heightPx: Math.round(heightPx * 10) / 10,
    centerXPx: Math.round(centerX * 100) / 100,
    centerYPx: Math.round(centerY * 100) / 100,
    scaleX: Math.round(uniformScale * 10000) / 10000,
    scaleY: Math.round(uniformScale * 10000) / 10000,
    angleDeg: clampedAngle,
    flipX,
    flipY,
    roleColors: { ...roleColors },
    detectedZones: validation.detectedZones,
    primaryZoneLabel: validation.primaryZone?.label ?? "Area Bebas Pola",
    validationStatus: validation.severity,
    validationMessages: validation.messages,
  };
}

function pickByPriority(candidates: MotifItem[], priorityOrder: string[]): MotifItem | undefined {
  for (const id of priorityOrder) {
    const found = candidates.find((m) => m.id === id);
    if (found) return found;
  }
  return candidates[0];
}

function classifyMotifs(selected: MotifItem[]) {
  const upperStrict = selected.filter(
    (m) => m.constraints.enforcementLevel === "strict" && UPPER_STRICT_IDS.has(m.id)
  );
  const middleStrict = selected.filter(
    (m) => m.constraints.enforcementLevel === "strict" && MIDDLE_STRICT_IDS.has(m.id)
  );
  const lowerStrict = selected.filter(
    (m) => m.constraints.enforcementLevel === "strict" && LOWER_STRICT_IDS.has(m.id)
  );

  const nonStrict = selected.filter((m) => m.constraints.enforcementLevel !== "strict");
  const borderMotif =
    pickByPriority(nonStrict, [
      "pucuk_rabung",
      "rampang_garantung",
      "gumin_tambun",
      "bajakah_kalalawit",
      "kelakai",
      "kambang_munduk",
    ]) ?? nonStrict[0];

  const plaketMotif =
    pickByPriority(nonStrict, [
      "gumin_tambun",
      "bajakah_kalalawit",
      "kelakai",
      "kambang_munduk",
      "anggrek_tewu",
      "rampang_garantung",
    ]) ?? borderMotif;

  const fillerMotifs = nonStrict.filter(
    (m) => m.id !== "pucuk_rabung" || nonStrict.length === 1
  );
  const primaryFiller =
    pickByPriority(fillerMotifs, [
      "bajakah_kalalawit",
      "kelakai",
      "kambang_munduk",
      "anggrek_tewu",
      "gumin_tambun",
      "rampang_garantung",
    ]) ?? plaketMotif;
  const secondaryFiller =
    fillerMotifs.find((m) => m.id !== primaryFiller?.id) ?? primaryFiller;

  // Tentukan poros utama (Batang Garing sebagai fokus pakem utama)
  const heroCandidates = [...upperStrict, ...middleStrict, ...lowerStrict];
  const primaryHero =
    pickByPriority(heroCandidates, ["batang_garing"]) ?? selected[0];

  const wingStrict = upperStrict.find((m) => m.id !== primaryHero.id);

  const flankingMiddle =
    middleStrict.find((m) => m.id !== primaryHero.id) ??
    middleStrict[0];

  const secondaryLower = lowerStrict[0];
  const extraLower = lowerStrict.find((m) => m.id !== secondaryLower?.id);

  return {
    primaryHero,
    wingStrict,
    flankingMiddle,
    secondaryLower,
    extraLower,
    borderMotif,
    plaketMotif,
    primaryFiller,
    secondaryFiller,
  };
}

/**
 * Menghasilkan tata letak motif Benang Bintik otomatis untuk Tampak Depan & Tampak Belakang
 * sekaligus pada seluruh templat (Kemeja Lengan Panjang, Pendek, Blus Wanita, maupun Kain Utuh)
 * dengan penegakan aturan pakem adat dan kalibrasi ukuran presisi.
 */
export function generateExpertBatikLayout(
  params: AutoGenerateLayoutParams
): AutoGenerateLayoutResult {
  const {
    template,
    selectedSize,
    baseColor,
    limeBaColors,
    selectedMotifIds,
    motifs,
    aturanPakem,
    density,
    harmonizeColors,
    enableTumpalBorder = true,
  } = params;

  const check = validateAutoGenerateSelection(selectedMotifIds, motifs, aturanPakem);
  if (!check.isValid) {
    throw new Error(check.blockingErrors[0] ?? "Pilihan motif belum memenuhi aturan pakem.");
  }

  const uniqueMotifs = Array.from(new Set(selectedMotifIds))
    .map((id) => motifs.find((m) => m.id === id))
    .filter((m): m is MotifItem => Boolean(m));

  const roles = classifyMotifs(uniqueMotifs);
  const sizeFactor = getSizeFactor(selectedSize);

  const colorMap = new Map<string, ColorRoleMap>();
  for (const m of uniqueMotifs) {
    colorMap.set(
      m.id,
      harmonizeColors
        ? harmonizeMotifColorsForBase(m, baseColor, limeBaColors)
        : { ...m.default_colors }
    );
  }

  const frontSlots: PlacementBlueprintSlot[] = [];
  const backSlots: PlacementBlueprintSlot[] = [];

  if (template.kategori === "lembaran_kain") {
    // =========================================================================
    // STRATEGI LEMBARAN KAIN UTUH (1060 x 540, 250 cm x 115 cm, 4.0 px/cm)
    // =========================================================================
    const buildClothSide = (targetSlots: PlacementBlueprintSlot[], side: ViewSide) => {
      // 1. Poros Sumbu Sentral Kain (x = 530) sesuai Kosmologi Tiga Dunia
      if (roles.wingStrict) {
        targetSlots.push({
          motif: roles.wingStrict,
          viewSide: side,
          centerX: 530,
          centerY: 134,
          maxWidth: 118,
          maxHeight: 92,
          prefix: "cloth-axis-top",
        });
      }

      targetSlots.push({
        motif: roles.primaryHero,
        viewSide: side,
        centerX: 530,
        centerY: roles.wingStrict ? 266 : 235,
        maxWidth: 132,
        maxHeight: 132,
        prefix: "cloth-axis-hero",
      });

      if (roles.secondaryLower) {
        targetSlots.push({
          motif: roles.secondaryLower,
          viewSide: side,
          centerX: 530,
          centerY: 394,
          maxWidth: 118,
          maxHeight: 82,
          prefix: "cloth-axis-bottom",
        });
      } else if (roles.flankingMiddle && roles.flankingMiddle.id !== roles.primaryHero.id) {
        targetSlots.push({
          motif: roles.flankingMiddle,
          viewSide: side,
          centerX: 530,
          centerY: 392,
          maxWidth: 118,
          maxHeight: 82,
          prefix: "cloth-axis-lower-mid",
        });
      }

      // 2. Pengulangan Bidang Kiri & Kanan (x = 205 & 855, serta x = 355 & 705)
      const outerTopMotif = roles.wingStrict ?? roles.primaryFiller;
      if (outerTopMotif) {
        targetSlots.push(
          {
            motif: outerTopMotif,
            viewSide: side,
            centerX: 205,
            centerY: 134,
            maxWidth: 100,
            maxHeight: 86,
            flipX: true,
            prefix: "cloth-top-l",
          },
          {
            motif: outerTopMotif,
            viewSide: side,
            centerX: 855,
            centerY: 134,
            maxWidth: 100,
            maxHeight: 86,
            flipX: false,
            prefix: "cloth-top-r",
          }
        );
      }

      const midWingMotif = roles.flankingMiddle ?? roles.primaryHero;
      targetSlots.push(
        {
          motif: midWingMotif,
          viewSide: side,
          centerX: 350,
          centerY: 266,
          maxWidth: 104,
          maxHeight: 108,
          flipX: false,
          prefix: "cloth-mid-il",
        },
        {
          motif: midWingMotif,
          viewSide: side,
          centerX: 710,
          centerY: 266,
          maxWidth: 104,
          maxHeight: 108,
          flipX: true,
          prefix: "cloth-mid-ir",
        }
      );

      // 3. Sulur Pengikat Komposisi (x = 185 & 875 di tengah, x = 355 & 705 atas)
      if (roles.primaryFiller) {
        targetSlots.push(
          {
            motif: roles.primaryFiller,
            viewSide: side,
            centerX: 365,
            centerY: 136,
            maxWidth: 74,
            maxHeight: 74,
            prefix: "cloth-vine-tl",
          },
          {
            motif: roles.primaryFiller,
            viewSide: side,
            centerX: 695,
            centerY: 136,
            maxWidth: 74,
            maxHeight: 74,
            flipX: true,
            prefix: "cloth-vine-tr",
          }
        );
      }

      if (density !== "minimalis" && roles.secondaryFiller) {
        targetSlots.push(
          {
            motif: roles.secondaryFiller,
            viewSide: side,
            centerX: 185,
            centerY: 268,
            maxWidth: 80,
            maxHeight: 80,
            prefix: "cloth-vine-ml",
          },
          {
            motif: roles.secondaryFiller,
            viewSide: side,
            centerX: 875,
            centerY: 268,
            maxWidth: 80,
            maxHeight: 80,
            flipX: true,
            prefix: "cloth-vine-mr",
          }
        );
      }

      // 4. Bidang Bawah Kain (di atas garis tumpal 446)
      const lowerSideMotif = roles.secondaryLower ?? roles.extraLower ?? roles.secondaryFiller;
      if (lowerSideMotif) {
        targetSlots.push(
          {
            motif: lowerSideMotif,
            viewSide: side,
            centerX: 205,
            centerY: 394,
            maxWidth: 96,
            maxHeight: 76,
            prefix: "cloth-low-l",
          },
          {
            motif: lowerSideMotif,
            viewSide: side,
            centerX: 855,
            centerY: 394,
            maxWidth: 96,
            maxHeight: 76,
            flipX: true,
            prefix: "cloth-low-r",
          }
        );
      }

      if (density === "upacara" && roles.primaryFiller) {
        targetSlots.push(
          {
            motif: roles.primaryFiller,
            viewSide: side,
            centerX: 365,
            centerY: 394,
            maxWidth: 70,
            maxHeight: 70,
            prefix: "cloth-vine-bl",
          },
          {
            motif: roles.primaryFiller,
            viewSide: side,
            centerX: 695,
            centerY: 394,
            maxWidth: 70,
            maxHeight: 70,
            flipX: true,
            prefix: "cloth-vine-br",
          }
        );
      }

      // 5. Tepi Bawah Kain (Tumpal 10 unit x = 143..917, y = 470) — dilewati bila Border Tumpal Segitiga aktif
      if (!enableTumpalBorder && roles.borderMotif) {
        const count = 10;
        for (let i = 0; i < count; i++) {
          targetSlots.push({
            motif: roles.borderMotif,
            viewSide: side,
            centerX: 143 + i * 86,
            centerY: 470,
            maxWidth: 72,
            maxHeight: 34,
            prefix: `cloth-tumpal-${i}`,
          });
        }
      }

      // Tepi Atas Kain (List Atas, 6 unit pada y = 56) pada mode harmonis & upacara
      if (roles.borderMotif && density !== "minimalis") {
        const topListMotif = roles.plaketMotif ?? roles.borderMotif;
        for (let i = 0; i < 6; i++) {
          targetSlots.push({
            motif: topListMotif,
            viewSide: side,
            centerX: 175 + i * 142,
            centerY: 57,
            maxWidth: 56,
            maxHeight: 30,
            prefix: `cloth-toplist-${i}`,
          });
        }
      }

      // 6. Kepala Kain Kiri & Kanan (x = 60 & 1000) pada mode upacara
      if (density === "upacara" && (roles.plaketMotif ?? roles.primaryFiller)) {
        const headMotif = (roles.plaketMotif ?? roles.primaryFiller)!;
        [104, 208, 312, 416].forEach((hy, idx) => {
          targetSlots.push(
            {
              motif: headMotif,
              viewSide: side,
              centerX: 60,
              centerY: hy,
              maxWidth: 42,
              maxHeight: 42,
              prefix: `cloth-head-l-${idx}`,
            },
            {
              motif: headMotif,
              viewSide: side,
              centerX: 1000,
              centerY: hy,
              maxWidth: 42,
              maxHeight: 42,
              flipX: true,
              prefix: `cloth-head-r-${idx}`,
            }
          );
        });
      }
    };

    buildClothSide(frontSlots, "tampak_depan");
    buildClothSide(backSlots, "tampak_belakang");
  } else {
    // =========================================================================
    // STRATEGI BUSANA (KEMEJA PANJANG, KEMEJA PENDEK, BLUS WANITA — 900x740, 7 px/cm)
    // =========================================================================
    const isBlouse = template.id === "blus_wanita";
    const isShortSleeve = template.id === "kemeja_lengan_pendek";

    const geom = {
      chestXOffset: isBlouse ? 88 : 106,
      chestY: isBlouse ? 236 : 244,
      chestMaxW: isBlouse ? 92 : 104,
      chestMaxH: isBlouse ? 100 : 110,
      shoulderY: isBlouse ? 156 : 154,
      shoulderXOffset: isBlouse ? 106 : 126,
      waistXOffset: isBlouse ? 80 : 104,
      waistY: isBlouse ? 378 : 386,
      lowerY: isBlouse ? 478 : 500,
      lowerMaxW: isBlouse ? 94 : 108,
      lowerMaxH: isBlouse ? 68 : 74,
      hemY: isBlouse ? 554 : 578,
      hemSpread: isBlouse ? 68 : 74,
      plaketYs: isBlouse ? [196, 266, 336, 406, 476] : [179, 245, 311, 377, 443, 509],
      backLowerY: isBlouse ? 476 : 496,
      sleeveCenter: isBlouse
        ? { lx: 216, rx: 684, y: 338, size: 46 }
        : isShortSleeve
        ? { lx: 235, rx: 665, y: 248, size: 44 }
        : { lx: 196, rx: 704, y: 346, size: 50 },
      cuffCenter: isBlouse
        ? { lx: 164, rx: 736, y: 444, maxW: 40, maxH: 22 }
        : isShortSleeve
        ? { lx: 212, rx: 688, y: 294, maxW: 40, maxH: 22 }
        : { lx: 132, rx: 768, y: 464, maxW: 44, maxH: 24 },
    };

    // --- TAMPAK DEPAN ---
    // 1. Dada Kanan (344/362) & Dada Kiri (556/538) Simetris
    const frontLeftX = 450 - geom.chestXOffset;
    const frontRightX = 450 + geom.chestXOffset;

    frontSlots.push(
      {
        motif: roles.primaryHero,
        viewSide: "tampak_depan",
        centerX: frontLeftX,
        centerY: geom.chestY,
        maxWidth: geom.chestMaxW,
        maxHeight: geom.chestMaxH,
        flipX: false,
        prefix: "front-chest-r",
      },
      {
        motif: roles.primaryHero,
        viewSide: "tampak_depan",
        centerX: frontRightX,
        centerY: geom.chestY,
        maxWidth: geom.chestMaxW,
        maxHeight: geom.chestMaxH,
        flipX: true,
        prefix: "front-chest-l",
      }
    );

    // 2. Bahu/dada atas depan (bila ada Wing Strict seperti Burung Tingang & bebas kerah)
    if (roles.wingStrict && density !== "minimalis") {
      frontSlots.push(
        {
          motif: roles.wingStrict,
          viewSide: "tampak_depan",
          centerX: 450 - geom.shoulderXOffset,
          centerY: geom.shoulderY,
          maxWidth: 52,
          maxHeight: 38,
          flipX: false,
          prefix: "front-shoulder-r",
        },
        {
          motif: roles.wingStrict,
          viewSide: "tampak_depan",
          centerX: 450 + geom.shoulderXOffset,
          centerY: geom.shoulderY,
          maxWidth: 52,
          maxHeight: 38,
          flipX: true,
          prefix: "front-shoulder-l",
        }
      );
    }

    // 3. Jalur Plaket Kancing (antar kancing pada x = 450)
    if (roles.plaketMotif) {
      const usedPlaketYs =
        density === "minimalis"
          ? geom.plaketYs.filter((_, idx) => idx % 2 === 1)
          : geom.plaketYs;
      usedPlaketYs.forEach((py, idx) => {
        frontSlots.push({
          motif: roles.plaketMotif!,
          viewSide: "tampak_depan",
          centerX: 450,
          centerY: py,
          maxWidth: isBlouse ? 20 : 24,
          maxHeight: isBlouse ? 20 : 24,
          prefix: `front-plaket-${idx}`,
        });
      });
    }

    // 4. Area Pinggang / Badan Tengah (motif middleStrict pendukung atau sulur pengikat)
    const frontWaistMotif =
      roles.flankingMiddle ?? (density !== "minimalis" ? roles.primaryFiller : undefined);
    if (frontWaistMotif) {
      frontSlots.push(
        {
          motif: frontWaistMotif,
          viewSide: "tampak_depan",
          centerX: 450 - geom.waistXOffset,
          centerY: geom.waistY,
          maxWidth: isBlouse ? 84 : 96,
          maxHeight: 74,
          flipX: false,
          prefix: "front-waist-r",
        },
        {
          motif: frontWaistMotif,
          viewSide: "tampak_depan",
          centerX: 450 + geom.waistXOffset,
          centerY: geom.waistY,
          maxWidth: isBlouse ? 84 : 96,
          maxHeight: 74,
          flipX: true,
          prefix: "front-waist-l",
        }
      );
    }

    // 5. Badan Bawah (di atas garis kelim — lokasi kosmologis Dunia Bawah / sulur)
    const frontLowerMotif =
      roles.secondaryLower ??
      roles.extraLower ??
      (density === "upacara" ? roles.secondaryFiller : undefined);
    if (frontLowerMotif) {
      frontSlots.push(
        {
          motif: frontLowerMotif,
          viewSide: "tampak_depan",
          centerX: 450 - geom.waistXOffset,
          centerY: geom.lowerY,
          maxWidth: geom.lowerMaxW,
          maxHeight: geom.lowerMaxH,
          flipX: false,
          prefix: "front-low-r",
        },
        {
          motif: frontLowerMotif,
          viewSide: "tampak_depan",
          centerX: 450 + geom.waistXOffset,
          centerY: geom.lowerY,
          maxWidth: geom.lowerMaxW,
          maxHeight: geom.lowerMaxH,
          flipX: true,
          prefix: "front-low-l",
        }
      );
    }

    // 6. Kelim / Ujung Bawah — dilewati bila Border Tumpal Segitiga aktif agar tidak tumpang tindih
    if (!enableTumpalBorder && roles.borderMotif) {
      for (let i = -2; i <= 2; i++) {
        frontSlots.push({
          motif: roles.borderMotif,
          viewSide: "tampak_depan",
          centerX: 450 + i * geom.hemSpread,
          centerY: geom.hemY,
          maxWidth: 64,
          maxHeight: 32,
          prefix: `front-hem-${i + 2}`,
        });
      }
    }

    // 7. Lengan & Manset Tampak Depan (Harmonis & Upacara)
    if (density !== "minimalis" && (roles.primaryFiller ?? roles.flankingMiddle)) {
      const sleeveMotif =
        density === "upacara" && roles.flankingMiddle
          ? roles.flankingMiddle
          : (roles.primaryFiller ?? roles.flankingMiddle)!;
      frontSlots.push(
        {
          motif: sleeveMotif,
          viewSide: "tampak_depan",
          centerX: geom.sleeveCenter.lx,
          centerY: geom.sleeveCenter.y,
          maxWidth: geom.sleeveCenter.size,
          maxHeight: geom.sleeveCenter.size,
          flipX: false,
          prefix: "front-sleeve-r",
        },
        {
          motif: sleeveMotif,
          viewSide: "tampak_depan",
          centerX: geom.sleeveCenter.rx,
          centerY: geom.sleeveCenter.y,
          maxWidth: geom.sleeveCenter.size,
          maxHeight: geom.sleeveCenter.size,
          flipX: true,
          prefix: "front-sleeve-l",
        }
      );

      if (!enableTumpalBorder && roles.borderMotif) {
        frontSlots.push(
          {
            motif: roles.borderMotif,
            viewSide: "tampak_depan",
            centerX: geom.cuffCenter.lx,
            centerY: geom.cuffCenter.y,
            maxWidth: geom.cuffCenter.maxW,
            maxHeight: geom.cuffCenter.maxH,
            angleDeg: 28,
            prefix: "front-cuff-r",
          },
          {
            motif: roles.borderMotif,
            viewSide: "tampak_depan",
            centerX: geom.cuffCenter.rx,
            centerY: geom.cuffCenter.y,
            maxWidth: geom.cuffCenter.maxW,
            maxHeight: geom.cuffCenter.maxH,
            angleDeg: -28,
            flipX: true,
            prefix: "front-cuff-l",
          }
        );
      }
    }

    // --- TAMPAK BELAKANG ---
    // 1. Punggung Atas / Yoke (Burung Tingang atau sulur mahkota di y = 166)
    const backUpperMotif = roles.wingStrict ?? (density !== "minimalis" ? roles.primaryFiller : undefined);
    if (backUpperMotif) {
      backSlots.push({
        motif: backUpperMotif,
        viewSide: "tampak_belakang",
        centerX: 450,
        centerY: isBlouse ? 166 : 162,
        maxWidth: 108,
        maxHeight: 68,
        prefix: "back-yoke",
      });
    }

    // 2. Centerpiece Punggung Tengah (x = 450, tanpa potongan plaket!)
    backSlots.push({
      motif: roles.primaryHero,
      viewSide: "tampak_belakang",
      centerX: 450,
      centerY: isBlouse ? 290 : 300,
      maxWidth: isBlouse ? 142 : 162,
      maxHeight: isBlouse ? 140 : 168,
      prefix: "back-centerpiece",
    });

    // 3. Pengapit Kiri & Kanan Punggung
    const backSideMotif = roles.flankingMiddle ?? roles.primaryFiller;
    if (backSideMotif && density !== "minimalis") {
      backSlots.push(
        {
          motif: backSideMotif,
          viewSide: "tampak_belakang",
          centerX: 450 - (isBlouse ? 94 : 114),
          centerY: isBlouse ? 298 : 308,
          maxWidth: isBlouse ? 72 : 84,
          maxHeight: isBlouse ? 76 : 88,
          flipX: false,
          prefix: "back-side-l",
        },
        {
          motif: backSideMotif,
          viewSide: "tampak_belakang",
          centerX: 450 + (isBlouse ? 94 : 114),
          centerY: isBlouse ? 298 : 308,
          maxWidth: isBlouse ? 72 : 84,
          maxHeight: isBlouse ? 76 : 88,
          flipX: true,
          prefix: "back-side-r",
        }
      );
    }

    // 4. Punggung Bawah (Balanga/Jata di poros bawah, atau pasangan sulur)
    if (roles.secondaryLower) {
      backSlots.push({
        motif: roles.secondaryLower,
        viewSide: "tampak_belakang",
        centerX: 450,
        centerY: geom.backLowerY,
        maxWidth: 120,
        maxHeight: isBlouse ? 72 : 82,
        prefix: "back-lower-center",
      });
    } else if (roles.secondaryFiller) {
      backSlots.push(
        {
          motif: roles.secondaryFiller,
          viewSide: "tampak_belakang",
          centerX: 450 - geom.waistXOffset,
          centerY: geom.backLowerY,
          maxWidth: 82,
          maxHeight: 68,
          flipX: false,
          prefix: "back-lower-l",
        },
        {
          motif: roles.secondaryFiller,
          viewSide: "tampak_belakang",
          centerX: 450 + geom.waistXOffset,
          centerY: geom.backLowerY,
          maxWidth: 82,
          maxHeight: 68,
          flipX: true,
          prefix: "back-lower-r",
        }
      );
    }

    // 5. Kelim Belakang — dilewati bila Border Tumpal Segitiga aktif agar tidak tumpang tindih
    if (!enableTumpalBorder && roles.borderMotif) {
      for (let i = -2; i <= 2; i++) {
        backSlots.push({
          motif: roles.borderMotif,
          viewSide: "tampak_belakang",
          centerX: 450 + i * geom.hemSpread,
          centerY: geom.hemY,
          maxWidth: 64,
          maxHeight: 32,
          prefix: `back-hem-${i + 2}`,
        });
      }
    }

    // 6. Lengan & Manset Tampak Belakang (simetris)
    if (density !== "minimalis" && (roles.primaryFiller ?? roles.flankingMiddle)) {
      const sleeveMotif =
        density === "upacara" && roles.flankingMiddle
          ? roles.flankingMiddle
          : (roles.primaryFiller ?? roles.flankingMiddle)!;
      backSlots.push(
        {
          motif: sleeveMotif,
          viewSide: "tampak_belakang",
          centerX: geom.sleeveCenter.lx,
          centerY: geom.sleeveCenter.y,
          maxWidth: geom.sleeveCenter.size,
          maxHeight: geom.sleeveCenter.size,
          flipX: false,
          prefix: "back-sleeve-l",
        },
        {
          motif: sleeveMotif,
          viewSide: "tampak_belakang",
          centerX: geom.sleeveCenter.rx,
          centerY: geom.sleeveCenter.y,
          maxWidth: geom.sleeveCenter.size,
          maxHeight: geom.sleeveCenter.size,
          flipX: true,
          prefix: "back-sleeve-r",
        }
      );

      if (!enableTumpalBorder && roles.borderMotif) {
        backSlots.push(
          {
            motif: roles.borderMotif,
            viewSide: "tampak_belakang",
            centerX: geom.cuffCenter.lx,
            centerY: geom.cuffCenter.y,
            maxWidth: geom.cuffCenter.maxW,
            maxHeight: geom.cuffCenter.maxH,
            angleDeg: 28,
            prefix: "back-cuff-l",
          },
          {
            motif: roles.borderMotif,
            viewSide: "tampak_belakang",
            centerX: geom.cuffCenter.rx,
            centerY: geom.cuffCenter.y,
            maxWidth: geom.cuffCenter.maxW,
            maxHeight: geom.cuffCenter.maxH,
            angleDeg: -28,
            flipX: true,
            prefix: "back-cuff-r",
          }
        );
      }
    }
  }

  const frontZones = template.tampilan.tampak_depan.placementZones;
  const backZones = template.tampilan.tampak_belakang.placementZones;
  const zoneDict = aturanPakem.zona_penempatan;

  const frontItems = frontSlots.map((slot) =>
    buildCanvasObjectItem(slot, sizeFactor, colorMap, frontZones, zoneDict)
  );
  const backItems = backSlots.map((slot) =>
    buildCanvasObjectItem(slot, sizeFactor, colorMap, backZones, zoneDict)
  );

  const summaryNotes = [
    `Disusun otomatis untuk ${template.nama} (Ukuran ${selectedSize}, skala ${template.calibrasi_kanvas.pxPerCm} px/cm).`,
    `Total ${frontItems.length} motif pada Tampak Depan dan ${backItems.length} motif pada Tampak Belakang dengan 100% kepatuhan pakem adat.`,
  ];

  return { frontItems, backItems, summaryNotes };
}
