import type {
  BatikFillLayersConfig,
  CanvasObjectItem,
  ColorRole,
  FabricBaseColor,
  FabricMaterialOption,
  GarmentTemplate,
  LimeBaColor,
  MotifItem,
} from "@/types/bintik";
import { computeObjectDimensionsCm, hexToRgbAndCmyk } from "@/lib/unitConverter";
import { composeBatikFillLayers } from "@/lib/batikFillEngine";
import { validateStrictMotifZeroRotation } from "@/lib/batikCollisionEngine";
import { renderFillAndBorderSummarySection } from "@/lib/blueprintPdfSections";
import { yieldToMain } from "@/lib/garmentLayers";

/** Gambar produksi PNG tanpa watermark, sudah dirender pada skala 2x. */
export interface ProductionImages {
  front: Blob;
  back: Blob;
}

export interface BlueprintExportParams {
  transactionId: string;
  template: GarmentTemplate;
  selectedSize: string;
  fabricMaterial: FabricMaterialOption;
  baseColor: FabricBaseColor;
  limeBaColors: LimeBaColor[];
  motifs: MotifItem[];
  items: CanvasObjectItem[];
  fillLayersConfig?: BatikFillLayersConfig;
  images: ProductionImages;
  asnRegulationText: string;
  legalNoticeText: string;
}

const ROLE_ORDER: ColorRole[] = ["primary", "secondary", "accent", "outline", "detail"];

function findColorMetadata(
  hex: string,
  limeBaColors: LimeBaColor[],
  baseColor: FabricBaseColor
): { name: string; hex: string; rgb: string; cmyk: string } {
  const upper = hex.toUpperCase();
  const limeMatch = limeBaColors.find((lb) => lb.hex.toUpperCase() === upper);
  if (limeMatch) {
    return {
      name: `${limeMatch.nama_dayak} (${limeMatch.nama_indonesia})`,
      hex: limeMatch.hex.toUpperCase(),
      rgb: limeMatch.rgb,
      cmyk: limeMatch.cmyk,
    };
  }
  if (baseColor.hex.toUpperCase() === upper) {
    return {
      name: `Kain Dasar: ${baseColor.nama}`,
      hex: baseColor.hex.toUpperCase(),
      rgb: baseColor.rgb,
      cmyk: baseColor.cmyk,
    };
  }
  const conv = hexToRgbAndCmyk(upper);
  return {
    name: "Warna Kustom Studio",
    hex: upper,
    rgb: conv.rgb,
    cmyk: conv.cmyk,
  };
}

export interface BatikDesignMeaningSummary {
  ringkasanSingkat: string;
  daftarPakem: Array<{
    motifName: string;
    enforcementLabel: string;
    meaningShort: string;
  }>;
  butirWarna: Array<{
    label: string;
    hex: string;
    meaningShort: string;
  }>;
}

function cleanMeaningSentence(raw: string): string {
  return raw
    .trim()
    .replace(/\.$/, "")
    .replace(/^Melambangkan\s+/i, "")
    .replace(/^Simbol\s+/i, "");
}

/**
 * Menyusun ringkasan singkat makna filosofis desain batik yang dihasilkan
 * dari kombinasi motif pakem yang terpasang serta warna kain dasar & Lime Ba.
 */
export function buildBatikDesignMeaningSummary(params: {
  motifs: MotifItem[];
  items: CanvasObjectItem[];
  baseColor: FabricBaseColor;
  limeBaColors: LimeBaColor[];
}): BatikDesignMeaningSummary {
  const { motifs, items, baseColor, limeBaColors } = params;
  const motifById = new Map(motifs.map((m) => [m.id, m]));
  const uniqueMotifs: MotifItem[] = [];
  const seenMotif = new Set<string>();

  for (const item of items) {
    if (seenMotif.has(item.motifId)) continue;
    const found = motifById.get(item.motifId);
    if (found) {
      seenMotif.add(item.motifId);
      uniqueMotifs.push(found);
    }
  }

  const daftarPakem = uniqueMotifs.map((m) => ({
    motifName: m.nama,
    enforcementLabel:
      m.constraints.enforcementLevel === "strict"
        ? "Pakem Ketat"
        : m.constraints.enforcementLevel === "advisory"
        ? "Saran Pakem"
        : "Bebas",
    meaningShort: m.makna_singkat_ui,
  }));

  const usedHexSet = new Set<string>();
  for (const item of items) {
    for (const role of ROLE_ORDER) {
      const hx = item.roleColors[role];
      if (hx) usedHexSet.add(hx.toUpperCase());
    }
  }

  const matchedLimeColors = limeBaColors.filter((lb) => {
    const upper = lb.hex.toUpperCase();
    const altUppers = (lb.hex_alternatif ?? []).map((h) => h.toUpperCase());
    return usedHexSet.has(upper) || altUppers.some((h) => usedHexSet.has(h));
  });

  const butirWarna: BatikDesignMeaningSummary["butirWarna"] = [
    {
      label: `Kain Dasar: ${baseColor.nama}`,
      hex: baseColor.hex.toUpperCase(),
      meaningShort: baseColor.catatan,
    },
    ...matchedLimeColors.map((lb) => ({
      label: `${lb.nama_dayak} (${lb.nama_indonesia})`,
      hex: lb.hex.toUpperCase(),
      meaningShort: lb.makna_singkat,
    })),
  ];

  let ringkasanSingkat: string;
  if (uniqueMotifs.length === 0) {
    ringkasanSingkat = `Desain menonjolkan kain dasar ${baseColor.nama} (${baseColor.hex}): ${baseColor.catatan} Belum ada motif Benang Bintik ditempatkan pada kanvas.`;
  } else {
    const subSukuSet = Array.from(
      new Set(uniqueMotifs.flatMap((m) => m.sub_suku))
    );
    const motifHeadline = uniqueMotifs
      .slice(0, 4)
      .map((m) => m.nama.split(" (")[0])
      .join(", ");
    const motifPhrases = uniqueMotifs
      .slice(0, 3)
      .map((m) => cleanMeaningSentence(m.makna_singkat_ui))
      .join("; ");

    const limePhrase =
      matchedLimeColors.length > 0
        ? `Perpaduan warna tradisional Lime Ba (${matchedLimeColors
            .map((l) => l.nama_dayak)
            .join(", ")}) menghadirkan makna ${matchedLimeColors
            .slice(0, 3)
            .map((l) => cleanMeaningSentence(l.makna_singkat).toLowerCase())
            .join(", serta ")}.`
        : "";

    ringkasanSingkat = `Busana/kain Benang Bintik ini memadukan motif ${motifHeadline} (${subSukuSet
      .slice(0, 3)
      .join(", ")}) yang menyimbolkan ${motifPhrases}. Dibalut warna kain dasar ${baseColor.nama} (${baseColor.hex}) — ${cleanMeaningSentence(
      baseColor.catatan
    ).toLowerCase()}. ${limePhrase}`.trim();
  }

  return { ringkasanSingkat, daftarPakem, butirWarna };
}

export function buildTransactionId(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  const suffix = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `BV-${y}${m}${d}-${suffix}`;
}

/**
 * Menghasilkan dokumen PDF Cetak Biru Produksi Benang Bintik beresolusi tinggi (A4 Multi-Halaman)
 * berisi mockup tanpa watermark, dimensi riil (cm), koordinat penempatan, kode warna HEX/RGB/CMYK,
 * ukuran pakaian/kain, serta kartu filosofi & kepatuhan pakem budaya.
 */
export async function exportBlueprintPdf(params: BlueprintExportParams): Promise<void> {
  const { jsPDF } = await import("jspdf");
  const {
    transactionId,
    template,
    selectedSize,
    fabricMaterial,
    baseColor,
    limeBaColors,
    motifs,
    items,
    fillLayersConfig,
    images,
    asnRegulationText,
    legalNoticeText,
  } = params;

  const effectiveFillConfig: BatikFillLayersConfig = fillLayersConfig ?? {
    enableBintikTexture: true,
    bintikPattern: "cecek_half_drop",
    enableIsenIsen: true,
    enableCrossDiamond: true,
    enableTumpalBorder: true,
    seed: 202505,
  };

  const [frontPng, backPng] = await Promise.all(
    [images.front, images.back].map(async (blob) => new Uint8Array(await blob.arrayBuffer()))
  );
  await yieldToMain();

  const frontItemsOnly = items.filter((i) => i.viewSide === "tampak_depan");
  const backItemsOnly = items.filter((i) => i.viewSide === "tampak_belakang");
  const fillFront = composeBatikFillLayers({
    template,
    side: "tampak_depan",
    baseColorHex: baseColor.hex,
    fillLayersConfig: effectiveFillConfig,
    sideItems: frontItemsOnly,
    motifs,
  });
  await yieldToMain();
  const fillBack = composeBatikFillLayers({
    template,
    side: "tampak_belakang",
    baseColorHex: baseColor.hex,
    fillLayersConfig: effectiveFillConfig,
    sideItems: backItemsOnly,
    motifs,
  });

  const strictRotationReport = validateStrictMotifZeroRotation(items, motifs);
  const strictRotationViolators = new Set(
    strictRotationReport.violations.map((v) => v.instanceId)
  );
  const totalFillMotifs =
    fillFront.isenCounts.total +
    fillBack.isenCounts.total +
    fillFront.crossDiamondCount +
    fillBack.crossDiamondCount +
    fillFront.tumpalTriangleCount +
    fillBack.tumpalTriangleCount;
  const totalBintikDots =
    fillFront.bintikDotCount + fillBack.bintikDotCount;

  const pdf = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
    compress: true,
  });

  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;
  const printedAt = new Date().toLocaleString("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
  });

  // ==========================================
  // HALAMAN 1: RINGKASAN PRODUKSI & MOCKUP A4
  // ==========================================
  pdf.setFillColor(24, 24, 27);
  pdf.rect(0, 0, pageWidth, 24, "F");

  pdf.setTextColor(250, 250, 250);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(13);
  pdf.text("BINTIKVERSE · CETAK BIRU PRODUKSI BENANG BINTIK", margin, 11);

  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(8.5);
  pdf.text(
    `Lisensi Produksi: ${transactionId}   |   Tanggal: ${printedAt}   |   Kalimantan Tengah`,
    margin,
    18
  );

  let y = 32;

  // Judul Seksi Spesifikasi Pakaian/Kain
  pdf.setTextColor(24, 24, 27);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(10.5);
  pdf.text("1. SPESIFIKASI POLA, UKURAN & MATERIAL KAIN", margin, y);
  y += 3;
  pdf.setDrawColor(228, 228, 231);
  pdf.setLineWidth(0.3);
  pdf.rect(margin, y, contentWidth, 38);

  const selectedChart = template.sizeCharts.find((s) => s.size === selectedSize);
  const sizeDetailParts: string[] = [];
  if (selectedChart) {
    if (selectedChart.lebar_dada_cm) sizeDetailParts.push(`Lebar Dada ${selectedChart.lebar_dada_cm} cm`);
    if (selectedChart.lingkar_dada_cm) sizeDetailParts.push(`Lingkar Dada ${selectedChart.lingkar_dada_cm} cm`);
    if (selectedChart.panjang_baju_cm) sizeDetailParts.push(`Panjang ${selectedChart.panjang_baju_cm} cm`);
    if (selectedChart.lebar_bahu_cm) sizeDetailParts.push(`Bahu ${selectedChart.lebar_bahu_cm} cm`);
    if (selectedChart.panjang_lengan_cm) sizeDetailParts.push(`Lengan ${selectedChart.panjang_lengan_cm} cm`);
    if (selectedChart.panjang_cm && selectedChart.lebar_cm) {
      sizeDetailParts.push(`${selectedChart.panjang_cm} x ${selectedChart.lebar_cm} cm`);
    }
  }

  const pxPerCm = template.calibrasi_kanvas.pxPerCm;
  const violationCount =
    items.filter((i) => i.validationStatus === "violation").length +
    strictRotationViolators.size;
  const advisoryCount = items.filter((i) => i.validationStatus === "advisory").length;

  const colLeftX = margin + 3;
  const colRightX = margin + contentWidth / 2 + 2;

  pdf.setFontSize(8.5);
  const drawPair = (x: number, py: number, label: string, val: string) => {
    pdf.setFont("helvetica", "bold");
    pdf.setTextColor(82, 82, 91);
    pdf.text(`${label}:`, x, py);
    pdf.setFont("helvetica", "normal");
    pdf.setTextColor(24, 24, 27);
    const wrapped = pdf.splitTextToSize(val, contentWidth / 2 - 34) as string[];
    pdf.text(wrapped[0] ?? val, x + 28, py);
  };

  drawPair(colLeftX, y + 7, "Templat Pola", template.nama);
  drawPair(colLeftX, y + 14, "Ukuran", `${selectedSize} (${sizeDetailParts.join(", ") || "-"})`);
  drawPair(colLeftX, y + 21, "Bahan Kain", `${fabricMaterial.nama} (Susut ~${fabricMaterial.estimasi_penyusutan_persen}%)`);
  drawPair(colLeftX, y + 28, "Kebutuhan Kain", template.kebutuhan_kain_minimal);
  drawPair(colLeftX, y + 35, "Kalibrasi Skala", `${pxPerCm} px/cm · ViewBox ${template.calibrasi_kanvas.widthPx}x${template.calibrasi_kanvas.heightPx}px`);

  drawPair(colRightX, y + 7, "Kain Dasar", `${baseColor.nama} (${baseColor.hex})`);
  drawPair(colRightX, y + 14, "RGB / CMYK", `RGB(${baseColor.rgb}) · CMYK(${baseColor.cmyk})`);
  drawPair(
    colRightX,
    y + 21,
    "Jumlah Motif",
    `Utama ${items.length} | Isi ${totalFillMotifs} | Bintik ${totalBintikDots}`
  );
  drawPair(
    colRightX,
    y + 28,
    "Status Pakem",
    violationCount > 0
      ? `Perlu Tinjauan (${violationCount} pelanggaran ketat)`
      : advisoryCount > 0
      ? `Selaras dengan ${advisoryCount} saran budaya`
      : "Selaras Pakem Budaya"
  );
  drawPair(colRightX, y + 35, "Orientasi Jahit", template.catatan_orientasi.slice(0, 52));

  y += 45;

  // Seksi Mockup Visual Tanpa Watermark (Tampak Depan & Tampak Belakang)
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(10.5);
  pdf.setTextColor(24, 24, 27);
  pdf.text("2. MOCKUP VISUAL FINAL (TANPA WATERMARK)", margin, y);
  y += 3;

  const boxGap = 6;
  const boxW = (contentWidth - boxGap) / 2;
  const aspect =
    template.calibrasi_kanvas.heightPx / Math.max(1, template.calibrasi_kanvas.widthPx);
  const imgMaxH = 108;
  const rawImgH = Math.min(imgMaxH, (boxW - 4) * aspect);
  const rawImgW = rawImgH / aspect;
  const boxH = rawImgH + 12;

  const drawMockupCard = (bx: number, title: string, png: Uint8Array) => {
    pdf.setDrawColor(212, 212, 216);
    pdf.setFillColor(250, 250, 250);
    pdf.rect(bx, y, boxW, boxH, "FD");
    const imgX = bx + (boxW - rawImgW) / 2;
    pdf.addImage(png, "PNG", imgX, y + 3, rawImgW, rawImgH, undefined, "FAST");
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(8.5);
    pdf.setTextColor(24, 24, 27);
    pdf.text(title, bx + boxW / 2, y + boxH - 3.5, { align: "center" });
  };

  drawMockupCard(margin, "TAMPAK DEPAN (FRONT VIEW)", frontPng);
  await yieldToMain();
  drawMockupCard(margin + boxW + boxGap, "TAMPAK BELAKANG (BACK VIEW)", backPng);
  await yieldToMain();

  y += boxH + 7;

  // Ringkasan Palet Warna Terpakai
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(10.5);
  pdf.setTextColor(24, 24, 27);
  pdf.text("3. DAFTAR WARNA PRODUKSI (HEX · RGB · CMYK)", margin, y);
  y += 3.5;

  const distinctHexes = new Set<string>([baseColor.hex.toUpperCase()]);
  for (const item of items) {
    for (const role of ROLE_ORDER) {
      if (item.roleColors[role]) {
        distinctHexes.add(item.roleColors[role].toUpperCase());
      }
    }
  }

  const swatchY = y;
  const swatchCols = 2;
  const swatchW = (contentWidth - 4) / swatchCols;
  Array.from(distinctHexes)
    .slice(0, 10)
    .forEach((hex, idx) => {
      const col = idx % swatchCols;
      const row = Math.floor(idx / swatchCols);
      const sx = margin + col * (swatchW + 4);
      const sy = swatchY + row * 9;
      if (sy > pageHeight - 28) return;

      const meta = findColorMetadata(hex, limeBaColors, baseColor);
      const cleanHex = hex.replace("#", "");
      const r = parseInt(cleanHex.slice(0, 2), 16) || 0;
      const g = parseInt(cleanHex.slice(2, 4), 16) || 0;
      const b = parseInt(cleanHex.slice(4, 6), 16) || 0;

      pdf.setFillColor(r, g, b);
      pdf.setDrawColor(161, 161, 170);
      pdf.rect(sx, sy, 5.5, 5.5, "FD");

      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(7.5);
      pdf.setTextColor(24, 24, 27);
      pdf.text(`${meta.name} (${meta.hex})`, sx + 7.5, sy + 2.5);
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(7);
      pdf.setTextColor(82, 82, 91);
      pdf.text(`RGB ${meta.rgb}  |  CMYK ${meta.cmyk}`, sx + 7.5, sy + 5.6);
    });

  // Footer Halaman 1
  pdf.setDrawColor(228, 228, 231);
  pdf.line(margin, pageHeight - 19, pageWidth - margin, pageHeight - 19);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(7.2);
  pdf.setTextColor(82, 82, 91);
  const regLines = pdf.splitTextToSize(`${asnRegulationText} ${legalNoticeText}`, contentWidth) as string[];
  pdf.text(regLines.slice(0, 3), margin, pageHeight - 14);

  // ======================================================
  // HALAMAN 2+: MAKNA DESAIN, KOORDINAT (CM) & FILOSOFI
  // ======================================================
  pdf.addPage();
  let py = 16;

  const ensureSpace = (neededMm: number) => {
    if (py + neededMm > pageHeight - 16) {
      pdf.addPage();
      py = 16;
    }
  };

  // Seksi Ringkasan Makna Batik (Kombinasi Pakem & Warna)
  const meaningSummary = buildBatikDesignMeaningSummary({
    motifs,
    items,
    baseColor,
    limeBaColors,
  });

  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(11);
  pdf.setTextColor(24, 24, 27);
  pdf.text("4. MAKNA SINGKAT DESAIN BATIK (PAKEM & WARNA)", margin, py);
  py += 4;

  const summaryParagraphLines = pdf.splitTextToSize(
    meaningSummary.ringkasanSingkat,
    contentWidth - 8
  ) as string[];
  const pakemSummaryLines = meaningSummary.daftarPakem.slice(0, 6).flatMap((p) =>
    pdf.splitTextToSize(
      `- ${p.motifName} [${p.enforcementLabel}]: ${p.meaningShort}`,
      contentWidth - 10
    ) as string[]
  );
  const colorSummaryLines = meaningSummary.butirWarna.slice(0, 6).flatMap((w) =>
    pdf.splitTextToSize(
      `- ${w.label} (${w.hex}): ${w.meaningShort}`,
      contentWidth - 10
    ) as string[]
  );

  const summaryBoxHeight =
    14 +
    summaryParagraphLines.length * 4.0 +
    (pakemSummaryLines.length > 0 ? 5 + pakemSummaryLines.length * 3.7 : 0) +
    (colorSummaryLines.length > 0 ? 5 + colorSummaryLines.length * 3.7 : 0);

  ensureSpace(summaryBoxHeight + 4);
  pdf.setFillColor(250, 250, 250);
  pdf.setDrawColor(212, 212, 216);
  pdf.rect(margin, py, contentWidth, summaryBoxHeight, "FD");

  let syCursor = py + 6;
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(8.3);
  pdf.setTextColor(24, 24, 27);
  pdf.text(summaryParagraphLines, margin + 4, syCursor);
  syCursor += summaryParagraphLines.length * 4.0 + 3;

  if (pakemSummaryLines.length > 0) {
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(7.8);
    pdf.setTextColor(63, 63, 70);
    pdf.text("Makna Pakem Terpasang:", margin + 4, syCursor);
    syCursor += 4;
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(7.5);
    pdf.setTextColor(24, 24, 27);
    pdf.text(pakemSummaryLines, margin + 5, syCursor);
    syCursor += pakemSummaryLines.length * 3.7 + 2;
  }

  if (colorSummaryLines.length > 0) {
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(7.8);
    pdf.setTextColor(63, 63, 70);
    pdf.text("Makna Warna Kain & Lime Ba:", margin + 4, syCursor);
    syCursor += 4;
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(7.5);
    pdf.setTextColor(24, 24, 27);
    pdf.text(colorSummaryLines, margin + 5, syCursor);
  }

  py += summaryBoxHeight + 7;
  ensureSpace(22);

  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(11);
  pdf.setTextColor(24, 24, 27);
  pdf.text("5. TABEL KOORDINAT PENEMPATAN MOTIF (SATUAN SENTIMETER)", margin, py);
  py += 5;

  // Header tabel
  const drawTableHeader = () => {
    pdf.setFillColor(243, 244, 246);
    pdf.setDrawColor(212, 212, 216);
    pdf.rect(margin, py, contentWidth, 7, "FD");
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(7.5);
    pdf.setTextColor(24, 24, 27);
    pdf.text("#", margin + 2, py + 4.8);
    pdf.text("Sisi", margin + 8, py + 4.8);
    pdf.text("Motif Dayak", margin + 25, py + 4.8);
    pdf.text("Zona Pola", margin + 62, py + 4.8);
    pdf.text("Ukuran (cm)", margin + 96, py + 4.8);
    pdf.text("Pusat X,Y (cm)", margin + 123, py + 4.8);
    pdf.text("Rotasi", margin + 152, py + 4.8);
    pdf.text("Pakem", margin + 166, py + 4.8);
    py += 7;
  };

  drawTableHeader();

  if (items.length === 0) {
    pdf.setFont("helvetica", "italic");
    pdf.setFontSize(8.5);
    pdf.setTextColor(82, 82, 91);
    pdf.text("Belum ada motif ditempatkan pada kanvas saat dokumen dicetak.", margin + 2, py + 6);
    py += 11;
  } else {
    items.forEach((item, index) => {
      ensureSpace(14);
      if (py === 16) {
        drawTableHeader();
      }
      const dims = computeObjectDimensionsCm(
        {
          left: item.leftPx,
          top: item.topPx,
          width: item.widthPx,
          height: item.heightPx,
        },
        pxPerCm
      );

      pdf.setDrawColor(228, 228, 231);
      pdf.rect(margin, py, contentWidth, 10);
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(7.5);
      pdf.setTextColor(24, 24, 27);

      pdf.text(String(index + 1), margin + 2, py + 4.5);
      pdf.text(item.viewSide === "tampak_depan" ? "Depan" : "Belakang", margin + 8, py + 4.5);
      pdf.text(item.motifName.slice(0, 22), margin + 25, py + 4.5);
      pdf.text(item.primaryZoneLabel.slice(0, 20), margin + 62, py + 4.5);
      pdf.text(`${dims.widthCm} x ${dims.heightCm}`, margin + 96, py + 4.5);
      pdf.text(`(${dims.centerXCm}, ${dims.centerYCm})`, margin + 123, py + 4.5);
      pdf.text(`${item.angleDeg}°`, margin + 152, py + 4.5);
      pdf.text(
        item.validationStatus === "violation" ||
          strictRotationViolators.has(item.instanceId)
          ? "Melanggar"
          : item.validationStatus === "advisory"
          ? "Saran"
          : "Sesuai",
        margin + 166,
        py + 4.5
      );

      // Baris sub-info warna lapisan
      pdf.setFontSize(6.6);
      pdf.setTextColor(82, 82, 91);
      const hexList = ROLE_ORDER.map((r) => `${r[0].toUpperCase()}:${item.roleColors[r]}`).join("  ");
      pdf.text(`Warna Lapisan: ${hexList}`, margin + 8, py + 8.6);
      py += 10;
    });
  }

  py += 8;

  // Seksi 6: Pola Pengisi & Border (Ringkasan Per Zona + Validasi Rotasi 0°)
  py = renderFillAndBorderSummarySection(pdf, {
    margin,
    contentWidth,
    startY: py,
    fillFront,
    fillBack,
    seed: effectiveFillConfig.seed,
    strictRotationReport,
  });

  py += 4;
  ensureSpace(22);

  // Seksi 7: Kartu Filosofi Motif yang Dipakai
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(11);
  pdf.setTextColor(24, 24, 27);
  pdf.text("7. KARTU FILOSOFI & PANDUAN PAKEM MOTIF TERPILIH", margin, py);
  py += 5;

  const uniqueMotifIds = Array.from(new Set(items.map((i) => i.motifId)));
  if (uniqueMotifIds.length === 0) {
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(8.5);
    pdf.setTextColor(82, 82, 91);
    pdf.text(
      "Tambahkan motif di Studio BintikVerse untuk menyertakan kartu filosofi motif secara otomatis.",
      margin,
      py + 4
    );
  } else {
    for (const motifId of uniqueMotifIds) {
      const m = motifs.find((x) => x.id === motifId);
      if (!m) continue;

      const meaningLines = pdf.splitTextToSize(m.makna_mendalam, contentWidth - 8) as string[];
      const pakemLines = pdf.splitTextToSize(
        `Pakem Penempatan (${m.constraints.enforcementLevel.toUpperCase()}): ${m.constraints.pakemMessage}`,
        contentWidth - 8
      ) as string[];
      const cardHeight = 16 + meaningLines.length * 3.8 + pakemLines.length * 3.8;

      ensureSpace(cardHeight + 4);

      pdf.setFillColor(250, 250, 250);
      pdf.setDrawColor(212, 212, 216);
      pdf.rect(margin, py, contentWidth, cardHeight, "FD");

      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(9.5);
      pdf.setTextColor(24, 24, 27);
      pdf.text(`${m.nama}  ·  Sub-suku: ${m.sub_suku.join(", ")}`, margin + 4, py + 5.5);

      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(7.5);
      pdf.setTextColor(82, 82, 91);
      pdf.text(`Kategori: ${m.kategori}  |  Kesakralan: ${m.tingkat_kesakralan}`, margin + 4, py + 10);

      let cy = py + 15;
      pdf.setFontSize(8);
      pdf.setTextColor(24, 24, 27);
      pdf.text(meaningLines, margin + 4, cy);
      cy += meaningLines.length * 3.8 + 1.5;

      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(7.5);
      pdf.setTextColor(82, 82, 91);
      pdf.text(pakemLines, margin + 4, cy);

      py += cardHeight + 4;
    }
  }

  pdf.save(`BintikVerse-CetakBiru-${template.id}-${transactionId}.pdf`);
}

async function loadBlobImage(blob: Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(blob);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    return image;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Menggabungkan mockup Tampak Depan & Tampak Belakang resolusi tinggi (tanpa watermark)
 * menjadi satu file PNG siap unduh beserta tajuk informasi pola & ID lisensi.
 */
export async function exportCombinedPng(params: {
  images: ProductionImages;
  template: GarmentTemplate;
  selectedSize: string;
  baseColor: FabricBaseColor;
  transactionId: string;
}): Promise<void> {
  const { images, template, selectedSize, baseColor, transactionId } = params;

  const [frontImg, backImg] = await Promise.all([
    loadBlobImage(images.front),
    loadBlobImage(images.back),
  ]);

  const panelW = frontImg.naturalWidth || 900;
  const panelH = frontImg.naturalHeight || 740;
  const headerH = 84;
  const padding = 36;
  const gap = 36;
  const footerLabelH = 38;

  const totalW = padding * 2 + panelW * 2 + gap;
  const totalH = headerH + padding + panelH + footerLabelH + padding;

  const canvas = document.createElement("canvas");
  canvas.width = totalW;
  canvas.height = totalH;
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) throw new Error("Memori perangkat tidak cukup untuk membuat PNG.");

  // Latar belakang netral studio
  ctx.fillStyle = "#FAFAFA";
  ctx.fillRect(0, 0, totalW, totalH);

  // Header gelap presisi
  ctx.fillStyle = "#18181B";
  ctx.fillRect(0, 0, totalW, headerH);

  ctx.fillStyle = "#FAFAFA";
  ctx.font = "bold 24px sans-serif";
  ctx.fillText(`BINTIKVERSE MOCKUP FINAL — ${template.nama.toUpperCase()}`, 36, 38);

  ctx.fillStyle = "#D4D4D8";
  ctx.font = "16px monospace";
  ctx.fillText(
    `Lisensi: ${transactionId}  |  Ukuran: ${selectedSize}  |  Kain Dasar: ${baseColor.nama} (${baseColor.hex})`,
    36,
    66
  );

  // Bingkai depan & belakang
  const yStart = headerH + padding;
  ctx.fillStyle = "#FFFFFF";
  ctx.strokeStyle = "#D4D4D8";
  ctx.lineWidth = 2;

  ctx.fillRect(padding, yStart, panelW, panelH);
  ctx.strokeRect(padding, yStart, panelW, panelH);
  ctx.drawImage(frontImg, padding, yStart, panelW, panelH);

  const rightX = padding + panelW + gap;
  ctx.fillRect(rightX, yStart, panelW, panelH);
  ctx.strokeRect(rightX, yStart, panelW, panelH);
  ctx.drawImage(backImg, rightX, yStart, panelW, panelH);

  ctx.fillStyle = "#18181B";
  ctx.font = "bold 20px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("TAMPAK DEPAN", padding + panelW / 2, yStart + panelH + 30);
  ctx.fillText("TAMPAK BELAKANG", rightX + panelW / 2, yStart + panelH + 30);

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  canvas.width = 0;
  canvas.height = 0;
  if (!blob) throw new Error("PNG gagal dikodekan.");

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `BintikVerse-Mockup-${template.id}-${transactionId}.png`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Pengelola unduhan Android membaca Blob setelah klik, jadi jangan langsung dicabut.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
