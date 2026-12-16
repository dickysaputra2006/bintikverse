import type { jsPDF } from "jspdf";
import type { CompositeFillLayersResult, FillZoneSummary } from "@/types/bintik";
import type { StrictRotationValidationReport } from "@/lib/batikCollisionEngine";

export interface RenderFillSummarySectionParams {
  margin: number;
  contentWidth: number;
  startY: number;
  ensureSpace?: (neededMm: number) => void;
  fillFront: CompositeFillLayersResult;
  fillBack: CompositeFillLayersResult;
  seed: number;
  strictRotationReport: StrictRotationValidationReport;
}

/**
 * Merender Seksi 6 PDF Cetak Biru: Pola Pengisi & Border (Ringkasan Per Zona),
 * memadatkan ribuan titik bintik dan pengisi menjadi ringkasan terstruktur per zona pola
 * plus konfirmasi kepatuhan jarak aman 1,5 cm & rotasi 0° motif STRICT.
 */
export function renderFillAndBorderSummarySection(
  pdf: jsPDF,
  params: RenderFillSummarySectionParams
): number {
  const {
    margin,
    contentWidth,
    fillFront,
    fillBack,
    seed,
    strictRotationReport,
  } = params;
  let py = params.startY;

  const pageHeight = pdf.internal.pageSize.getHeight();
  const bottomLimit = pageHeight - 16;
  const topStartY = 16;

  const ensureLocalSpace = (neededMm: number): boolean => {
    if (py + neededMm > bottomLimit) {
      pdf.addPage();
      py = topStartY;
      return true;
    }
    return false;
  };

  // Kartu ringkasan statistik multi-lapisan & kepatuhan teknis
  const totalBintik = fillFront.bintikDotCount + fillBack.bintikDotCount;
  const totalIsen = fillFront.isenCounts.total + fillBack.isenCounts.total;
  const totalCross = fillFront.crossDiamondCount + fillBack.crossDiamondCount;
  const totalTumpal = fillFront.tumpalTriangleCount + fillBack.tumpalTriangleCount;

  const statusLine = strictRotationReport.allPassed
    ? `Validasi Pakem Rotasi STRICT: LOLOS (${strictRotationReport.checkedStrictCount} motif STRICT pada sudut 0° tegak; jarak aman pengisi >= 1,5 cm).`
    : `Validasi Pakem Rotasi STRICT: PERLU TINJAUAN (${strictRotationReport.violations.length} motif STRICT tidak bersudut 0°).`;

  const noteLines = [
    `Generasi Deterministik (Seed: ${seed})  |  Total Titik Bintik: ${totalBintik}  |  Isen Bajakah: ${totalIsen} (B:${fillFront.isenCounts.besar + fillBack.isenCounts.besar}, S:${fillFront.isenCounts.sedang + fillBack.isenCounts.sedang}, K:${fillFront.isenCounts.kecil + fillBack.isenCounts.kecil})  |  Silang: ${totalCross}  |  Tumpal: ${totalTumpal}`,
    statusLine,
  ];

  // Set font isi kartu ringkasan sebelum menghitung splitTextToSize agar lebar baris akurat
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(7.6);
  const wrappedNotes = noteLines.flatMap(
    (line) => pdf.splitTextToSize(line, contentWidth - 8) as string[]
  );
  const infoH = 6 + wrappedNotes.length * 3.8;

  // Pastikan judul seksi + kotak ringkasan tidak terpisah ke halaman berbeda
  ensureLocalSpace(4.5 + infoH + 10);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(11);
  pdf.setTextColor(24, 24, 27);
  pdf.text("6. POLA PENGISI & BORDER (RINGKASAN PER ZONA)", margin, py);
  py += 4.5;

  pdf.setFillColor(250, 250, 250);
  pdf.setDrawColor(212, 212, 216);
  pdf.rect(margin, py, contentWidth, infoH, "FD");
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(7.6);
  pdf.setTextColor(24, 24, 27);
  pdf.text(wrappedNotes, margin + 4, py + 4.8);
  py += infoH + 3.5;

  const combinedRows: FillZoneSummary[] = [
    ...fillFront.zoneSummaries,
    ...fillBack.zoneSummaries,
  ];

  // Kelompokkan tabel ringkas agar maksimal ~22 baris paling representatif (tanpa menggelembung ratusan baris)
  const prioritizedKinds = [
    "tumpal",
    "silang_ketupat",
    "isen_besar",
    "isen_sedang",
    "isen_kecil",
    "bintik",
  ];
  const sortedRows = [...combinedRows].sort((a, b) => {
    const ka = prioritizedKinds.indexOf(a.layerKind);
    const kb = prioritizedKinds.indexOf(b.layerKind);
    if (ka !== kb) return ka - kb;
    return b.count - a.count;
  });

  const colX = {
    sisi: margin + 2,
    zona: margin + 17,
    jenis: margin + 62,
    jumlah: margin + 117,
    ukuran: margin + 131,
    grid: margin + 155,
  };

  const drawSummaryTableHeader = () => {
    pdf.setFillColor(243, 244, 246);
    pdf.setDrawColor(212, 212, 216);
    pdf.rect(margin, py, contentWidth, 6.5, "FD");
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(7.2);
    pdf.setTextColor(24, 24, 27);
    pdf.text("Sisi", colX.sisi, py + 4.4);
    pdf.text("Zona Pola", colX.zona, py + 4.4);
    pdf.text("Jenis Lapisan", colX.jenis, py + 4.4);
    pdf.text("Jumlah", colX.jumlah, py + 4.4);
    pdf.text("Ukuran", colX.ukuran, py + 4.4);
    pdf.text("Jarak Grid", colX.grid, py + 4.4);
    py += 6.5;
  };

  ensureLocalSpace(18);
  drawSummaryTableHeader();

  if (sortedRows.length === 0) {
    pdf.setFont("helvetica", "italic");
    pdf.setFontSize(8);
    pdf.setTextColor(82, 82, 91);
    pdf.text(
      "Seluruh lapisan pola pengisi & border sedang dinonaktifkan.",
      margin + 2,
      py + 5.2
    );
    py += 8;
    return py;
  }

  const lineHeight = 3.2;

  for (const row of sortedRows.slice(0, 22)) {
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(7);

    const zoneLines = pdf.splitTextToSize(row.zoneLabel, 43) as string[];
    const jenisLines = pdf.splitTextToSize(row.jenisLabel, 53) as string[];
    const sizeLines = pdf.splitTextToSize(row.sizeRangeCm, 22) as string[];
    const gridLines = pdf.splitTextToSize(row.gridSpacingCm, 25) as string[];

    const maxLines = Math.max(
      1,
      zoneLines.length,
      jenisLines.length,
      sizeLines.length,
      gridLines.length
    );
    const rowHeight = Math.max(6.2, 2.8 + maxLines * lineHeight);

    const didBreak = ensureLocalSpace(rowHeight);
    if (didBreak) {
      drawSummaryTableHeader();
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(7);
    }

    pdf.setDrawColor(228, 228, 231);
    pdf.rect(margin, py, contentWidth, rowHeight);
    pdf.setTextColor(24, 24, 27);

    pdf.text(row.viewSide === "tampak_depan" ? "Depan" : "Belakang", colX.sisi, py + 4.1);
    zoneLines.forEach((line, idx) => {
      pdf.text(line, colX.zona, py + 4.1 + idx * lineHeight);
    });
    jenisLines.forEach((line, idx) => {
      pdf.text(line, colX.jenis, py + 4.1 + idx * lineHeight);
    });
    pdf.text(String(row.count), colX.jumlah, py + 4.1);
    sizeLines.forEach((line, idx) => {
      pdf.text(line, colX.ukuran, py + 4.1 + idx * lineHeight);
    });
    gridLines.forEach((line, idx) => {
      pdf.text(line, colX.grid, py + 4.1 + idx * lineHeight);
    });

    py += rowHeight;
  }

  if (sortedRows.length > 22) {
    ensureLocalSpace(7);
    pdf.setFont("helvetica", "italic");
    pdf.setFontSize(6.8);
    pdf.setTextColor(82, 82, 91);
    pdf.text(
      `+ ${sortedRows.length - 22} sub-zona tambahan teragregasi pada total statistik di atas.`,
      margin + 2,
      py + 4
    );
    py += 6;
  }

  return py + 5;
}
