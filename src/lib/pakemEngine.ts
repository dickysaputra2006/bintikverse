import type {
  AturanPakemData,
  CosmologyCombinationRule,
  MotifItem,
  PakemZoneDef,
  PlacementZoneBox,
} from "@/types/bintik";

export interface RectBox {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface PlacementValidationResult {
  isValid: boolean;
  severity: "ok" | "advisory" | "violation";
  violationTypes: Array<"rotasi" | "flipVertical" | "zona">;
  messages: string[];
  detectedZones: PlacementZoneBox[];
  primaryZone: PlacementZoneBox | null;
}

/**
 * Menormalkan sudut derajat sembarang (mis. 355° di Fabric.js) ke rentang (-180, 180].
 */
export function normalizeAngleDeg(angleDeg: number): number {
  let norm = ((angleDeg % 360) + 360) % 360;
  if (norm > 180) {
    norm -= 360;
  }
  return Math.round(norm * 10) / 10;
}

/**
 * Membatasi sudut rotasi bila motif berstatus `strict` dan melarang posisi terbalik.
 */
export function clampRotationForMotif(
  angleDeg: number,
  motif: MotifItem
): { angleDeg: number; wasClamped: boolean; warningMessage: string | null } {
  const norm = normalizeAngleDeg(angleDeg);
  const { constraints } = motif;

  if (constraints.enforcementLevel === "strict" && !constraints.allowUpsideDown) {
    const min = constraints.minRotationDeg;
    const max = constraints.maxRotationDeg;
    if (norm < min) {
      return {
        angleDeg: min,
        wasClamped: true,
        warningMessage:
          constraints.peringatanPelanggaran?.rotasi ?? constraints.pakemMessage,
      };
    }
    if (norm > max) {
      return {
        angleDeg: max,
        wasClamped: true,
        warningMessage:
          constraints.peringatanPelanggaran?.rotasi ?? constraints.pakemMessage,
      };
    }
  }

  return { angleDeg: norm, wasClamped: false, warningMessage: null };
}

/**
 * Menghitung luas irisan dua kotak tegak lurus sumbu (AABB).
 */
function rectIntersectionArea(a: RectBox, b: RectBox): number {
  const xOverlap = Math.max(
    0,
    Math.min(a.left + a.width, b.left + b.width) - Math.max(a.left, b.left)
  );
  const yOverlap = Math.max(
    0,
    Math.min(a.top + a.height, b.top + b.height) - Math.max(a.top, b.top)
  );
  return xOverlap * yOverlap;
}

function pointInRect(px: number, py: number, z: PlacementZoneBox): boolean {
  return px >= z.x && px <= z.x + z.width && py >= z.y && py <= z.y + z.height;
}

/**
 * Mendeteksi zona penempatan templat yang beririsan signifikan dengan posisi motif.
 */
export function detectOccupiedZones(
  objectBBox: RectBox,
  placementZones: PlacementZoneBox[]
): { zones: PlacementZoneBox[]; primaryZone: PlacementZoneBox | null } {
  const objArea = Math.max(1, objectBBox.width * objectBBox.height);
  const cx = objectBBox.left + objectBBox.width / 2;
  const cy = objectBBox.top + objectBBox.height / 2;

  const scored: Array<{ zone: PlacementZoneBox; score: number; overlapRatio: number; containsCenter: boolean }> = [];

  for (const zone of placementZones) {
    const zoneBox: RectBox = {
      left: zone.x,
      top: zone.y,
      width: zone.width,
      height: zone.height,
    };
    const inter = rectIntersectionArea(objectBBox, zoneBox);
    if (inter <= 0) continue;

    const zoneArea = Math.max(1, zone.width * zone.height);
    const overlapRatio = inter / objArea;
    const containsCenter = pointInRect(cx, cy, zone);

    // Zona dianggap ditempati bila pusat motif berada di dalamnya atau irisan >= 20% luas motif
    if (containsCenter || overlapRatio >= 0.2) {
      const ochiaiScore = inter / Math.sqrt(objArea * zoneArea);
      scored.push({ zone, score: ochiaiScore + (containsCenter ? 0.15 : 0), overlapRatio, containsCenter });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  return {
    zones: scored.map((s) => s.zone),
    primaryZone: scored.length > 0 ? scored[0].zone : null,
  };
}

/**
 * Memvalidasi penempatan, sudut rotasi, dan pencerminan suatu motif terhadap aturan pakem budaya.
 */
export function validateMotifPlacement(
  motif: MotifItem,
  angleDeg: number,
  flipY: boolean,
  objectBBox: RectBox,
  placementZones: PlacementZoneBox[],
  zoneDict: Record<string, PakemZoneDef>
): PlacementValidationResult {
  const { constraints } = motif;
  const normAngle = normalizeAngleDeg(angleDeg);
  const { zones, primaryZone } = detectOccupiedZones(objectBBox, placementZones);

  const violationTypes: Array<"rotasi" | "flipVertical" | "zona"> = [];
  const messages: string[] = [];

  // 1. Cek pencerminan vertikal
  if (flipY && !constraints.allowFlipVertical) {
    if (constraints.enforcementLevel === "strict") {
      violationTypes.push("flipVertical");
    }
    messages.push(
      constraints.peringatanPelanggaran?.flipVertical ??
        `Aturan Pakem: ${motif.nama} tidak disarankan dibalik secara vertikal.`
    );
  }

  // 2. Cek rotasi di luar rentang pakem
  if (!constraints.allowUpsideDown) {
    if (normAngle < constraints.minRotationDeg || normAngle > constraints.maxRotationDeg) {
      if (constraints.enforcementLevel === "strict") {
        violationTypes.push("rotasi");
      }
      messages.push(
        constraints.peringatanPelanggaran?.rotasi ??
          `Aturan Pakem: Sudut motif ${motif.nama} sebaiknya berada di rentang ${constraints.minRotationDeg}° hingga ${constraints.maxRotationDeg}°.`
      );
    }
  }

  // 3. Cek zona terlarang (forbiddenZones)
  if (constraints.forbiddenZones.length > 0 && zones.length > 0) {
    const cx = objectBBox.left + objectBBox.width / 2;
    const cy = objectBBox.top + objectBBox.height / 2;
    const objArea = Math.max(1, objectBBox.width * objectBBox.height);

    const hitForbidden = zones.find((z) => {
      if (!constraints.forbiddenZones.includes(z.id)) return false;
      const zRect: RectBox = { left: z.x, top: z.y, width: z.width, height: z.height };
      const overlapRatio = rectIntersectionArea(objectBBox, zRect) / objArea;
      return pointInRect(cx, cy, z) || overlapRatio >= 0.28;
    });

    if (hitForbidden) {
      if (constraints.enforcementLevel === "strict") {
        violationTypes.push("zona");
      }
      const zoneInfo = zoneDict[hitForbidden.id]?.label ?? hitForbidden.label;
      const customMsg = constraints.peringatanPelanggaran?.zona;
      messages.push(
        customMsg
          ? `${customMsg} (Zona terdeteksi: ${zoneInfo})`
          : `Aturan Pakem: ${motif.nama} tidak boleh diletakkan pada zona ${zoneInfo}.`
      );
    }
  }

  // Tentukan tingkat akhir
  if (violationTypes.length > 0) {
    return {
      isValid: false,
      severity: "violation",
      violationTypes,
      messages,
      detectedZones: zones,
      primaryZone,
    };
  }

  if (messages.length > 0) {
    return {
      isValid: true,
      severity: "advisory",
      violationTypes: [],
      messages,
      detectedZones: zones,
      primaryZone,
    };
  }

  return {
    isValid: true,
    severity: "ok",
    violationTypes: [],
    messages: [],
    detectedZones: zones,
    primaryZone,
  };
}

/**
 * Mengevaluasi harmoni vertikal poros Batang Garing dan keserasian sulur pengikat
 * (tetap kompatibel dengan aturan hierarki tiga dunia & kombinasi bila diberikan lewat fixture).
 */
export function evaluateCosmologyHierarchy(
  placedItems: Array<{ motifId: string; centerY: number }>,
  rules: CosmologyCombinationRule[]
): Array<{ ruleId: string; status: "aligned" | "tip"; message: string }> {
  const results: Array<{ ruleId: string; status: "aligned" | "tip"; message: string }> = [];
  if (placedItems.length === 0) return results;

  const batangAxis = rules.find((r) => r.id === "poros_batang_garing_ngaju");
  if (batangAxis) {
    const hasBatang = placedItems.some((p) => p.motifId === "batang_garing");
    const hasSupport = placedItems.some((p) => p.motifId !== "batang_garing");
    if (hasBatang && hasSupport) {
      results.push({
        ruleId: batangAxis.id,
        status: "aligned",
        message: batangAxis.pesan_ui,
      });
    } else if (!hasBatang && placedItems.length >= 1) {
      results.push({
        ruleId: batangAxis.id,
        status: "tip",
        message:
          "Fokus Pakem Utama: Tambahkan motif Batang Garing (tegak 0°) pada dada tengah, punggung, atau sumbu sentral sebagai poros utama desain.",
      });
    }
  }

  const kalalawitRule = rules.find((r) => r.id === "keserasian_kalalawit_penghubung");
  if (kalalawitRule && kalalawitRule.motif_pengisi) {
    const hasConnector = placedItems.some((p) =>
      kalalawitRule.motif_pengisi!.includes(p.motifId)
    );
    if (hasConnector && placedItems.some((p) => p.motifId === "batang_garing")) {
      results.push({
        ruleId: kalalawitRule.id,
        status: "aligned",
        message: kalalawitRule.pesan_ui,
      });
    }
  }

  if (placedItems.length < 2) return results;

  const threeWorlds = rules.find((r) => r.id === "hierarki_tiga_dunia_ngaju");
  if (threeWorlds && threeWorlds.motif_atas && threeWorlds.motif_bawah) {
    const upperItems = placedItems.filter((p) => threeWorlds.motif_atas!.includes(p.motifId));
    const lowerItems = placedItems.filter((p) => threeWorlds.motif_bawah!.includes(p.motifId));

    if (upperItems.length > 0 && lowerItems.length > 0) {
      const lowestUpperY = Math.max(...upperItems.map((u) => u.centerY));
      const highestLowerY = Math.min(...lowerItems.map((l) => l.centerY));
      if (lowestUpperY > highestLowerY + 12) {
        results.push({
          ruleId: threeWorlds.id,
          status: "tip",
          message:
            "Keseimbangan Kosmologi Dayak Ngaju: Posisikan Burung Tingang atau Batang Garing lebih tinggi dari Balanga maupun Naga Jata agar selaras dengan tata Dunia Atas dan Dunia Bawah.",
        });
      } else {
        results.push({
          ruleId: threeWorlds.id,
          status: "aligned",
          message:
            "Susunan kosmologi tiga dunia selaras: simbol Dunia Atas berada di posisi lebih tinggi dari penopang Dunia Bawah.",
        });
      }
    }
  }

  const lamandau = rules.find((r) => r.id === "keserasian_sub_suku_lamandau");
  if (lamandau && lamandau.motif_kombinasi) {
    const hasBabukung = placedItems.some((p) => p.motifId === "babukung_luha");
    const hasSupport = placedItems.some(
      (p) => p.motifId === "burung_tingang" || p.motifId === "mandau"
    );
    if (hasBabukung && hasSupport) {
      results.push({
        ruleId: lamandau.id,
        status: "aligned",
        message: lamandau.pesan_ui,
      });
    }
  }

  return results;
}

export interface MotifCompatibilityResult {
  allowed: boolean;
  reasonType: "ok" | "incompatibility" | "strict_quota";
  message: string | null;
  conflictingMotifIds: string[];
  conflictingMotifNames: string[];
  ruleId?: string;
  reference?: string;
}

/**
 * Memvalidasi apakah suatu motif kandidat boleh ditambahkan ke dalam desain
 * bersama daftar motif yang sudah aktif (memeriksa konflik aturan adat & batas kuota Pakem Ketat).
 */
export function validateMotifSelectionCompatibility(
  candidateMotifId: string,
  existingMotifIds: string[],
  motifs: MotifItem[],
  aturanPakem: AturanPakemData
): MotifCompatibilityResult {
  const motifById = new Map(motifs.map((m) => [m.id, m]));
  const distinctExisting = Array.from(new Set(existingMotifIds));
  const distinctOthers = distinctExisting.filter((id) => id !== candidateMotifId);

  // 1. Cek aturan larangan penggabungan antar-pakem / konteks upacara adat
  for (const rule of aturanPakem.aturan_larangan_gabung_pakem ?? []) {
    const inA = rule.kelompok_a.includes(candidateMotifId);
    const inB = rule.kelompok_b.includes(candidateMotifId);
    if (!inA && !inB) continue;

    const oppositeGroup = inA ? rule.kelompok_b : rule.kelompok_a;
    const conflicts = distinctOthers.filter((id) => oppositeGroup.includes(id));
    if (conflicts.length > 0) {
      const candidateName = motifById.get(candidateMotifId)?.nama ?? candidateMotifId;
      const conflictingMotifNames = conflicts.map(
        (id) => motifById.get(id)?.nama ?? id
      );
      return {
        allowed: false,
        reasonType: "incompatibility",
        message: `Tidak dapat menggabungkan ${candidateName} dengan ${conflictingMotifNames.join(", ")}: ${rule.alasan_ui} (Ref: ${rule.referensi})`,
        conflictingMotifIds: conflicts,
        conflictingMotifNames,
        ruleId: rule.id,
        reference: rule.referensi,
      };
    }
  }

  // 2. Cek batas jumlah jenis motif Pakem Ketat (strict) unik dalam satu desain
  const candidateMotif = motifById.get(candidateMotifId);
  const maxStrict = aturanPakem.batas_kuota_pakem?.max_distinct_strict_manual ?? 3;

  if (
    candidateMotif?.constraints.enforcementLevel === "strict" &&
    !distinctExisting.includes(candidateMotifId)
  ) {
    const existingStrictIds = distinctExisting.filter(
      (id) => motifById.get(id)?.constraints.enforcementLevel === "strict"
    );
    if (existingStrictIds.length >= maxStrict) {
      const existingStrictNames = existingStrictIds.map(
        (id) => motifById.get(id)?.nama ?? id
      );
      return {
        allowed: false,
        reasonType: "strict_quota",
        message:
          aturanPakem.batas_kuota_pakem?.pesan_batas_strict ??
          `Batas Pakem Ketat tercapai (maksimal ${maxStrict} jenis motif pakem ketat berbeda dalam satu desain: ${existingStrictNames.join(", ")}).`,
        conflictingMotifIds: existingStrictIds,
        conflictingMotifNames: existingStrictNames,
      };
    }
  }

  return {
    allowed: true,
    reasonType: "ok",
    message: null,
    conflictingMotifIds: [],
    conflictingMotifNames: [],
  };
}

export interface AutoGenerateValidationResult {
  isValid: boolean;
  strictCount: number;
  advisoryCount: number;
  freeCount: number;
  totalCount: number;
  blockingErrors: string[];
  recommendations: string[];
}

/**
 * Memvalidasi himpunan motif yang dipilih user sebelum Auto-Generate dijalankan,
 * termasuk kuota minimal–maksimal per kategori pakem dan konflik kompatibilitas antar-motif.
 */
export function validateAutoGenerateSelection(
  selectedMotifIds: string[],
  motifs: MotifItem[],
  aturanPakem: AturanPakemData
): AutoGenerateValidationResult {
  const uniqueIds = Array.from(new Set(selectedMotifIds));
  const motifById = new Map(motifs.map((m) => [m.id, m]));
  const quota = aturanPakem.batas_kuota_pakem;

  let strictCount = 0;
  let advisoryCount = 0;
  let freeCount = 0;

  for (const id of uniqueIds) {
    const level = motifById.get(id)?.constraints.enforcementLevel;
    if (level === "strict") strictCount += 1;
    else if (level === "advisory") advisoryCount += 1;
    else if (level === "free") freeCount += 1;
  }

  const totalCount = uniqueIds.length;
  const blockingErrors: string[] = [];
  const recommendations: string[] = [];

  // 1. Cek konflik pasangan antar-pakem dalam himpunan terpilih
  for (const rule of aturanPakem.aturan_larangan_gabung_pakem ?? []) {
    const matchedA = uniqueIds.filter((id) => rule.kelompok_a.includes(id));
    const matchedB = uniqueIds.filter((id) => rule.kelompok_b.includes(id));
    if (matchedA.length > 0 && matchedB.length > 0) {
      const namesA = matchedA.map((id) => motifById.get(id)?.nama ?? id);
      const namesB = matchedB.map((id) => motifById.get(id)?.nama ?? id);
      blockingErrors.push(
        `Konflik Pakem (${rule.nama}): ${namesA.join(", ")} tidak dapat digabung dengan ${namesB.join(", ")}. ${rule.alasan_ui}`
      );
    }
  }

  // 2. Cek kuota min–max berdasarkan aturan terverifikasi
  if (strictCount < quota.autogen_strict_min) {
    blockingErrors.push(
      `Wajib memilih motif Pakem Utama Batang Garing sebagai poros filosofi desain.`
    );
  }
  if (strictCount > quota.autogen_strict_max) {
    blockingErrors.push(
      `Maksimal ${quota.autogen_strict_max} jenis motif Pakem Ketat dalam satu komposisi agar poros sakral tidak tumpang tindih.`
    );
  }
  if (advisoryCount < quota.autogen_advisory_min) {
    blockingErrors.push(
      `Minimal pilih ${quota.autogen_advisory_min} motif Penguat/Tumpal.`
    );
  }
  if (advisoryCount > quota.autogen_advisory_max) {
    blockingErrors.push(
      `Maksimal ${quota.autogen_advisory_max} motif Penguat/Tumpal (Pucuk Rabung/Rampang Garantung/Anggrek Tewu) dalam satu komposisi.`
    );
  }
  if (freeCount < quota.autogen_free_min) {
    blockingErrors.push(
      `Minimal pilih ${quota.autogen_free_min} motif Sulur/Pengisi (seperti Bajakah Kalalawit, Kelakai, Kambang Munduk, atau Gumin Tambun) sebagai pengikat komposisi (JIKT 2025).`
    );
  }
  if (freeCount > quota.autogen_free_max) {
    blockingErrors.push(
      `Maksimal ${quota.autogen_free_max} jenis motif Sulur/Pengisi agar pola tetap proporsional.`
    );
  }
  if (totalCount < quota.autogen_total_min) {
    blockingErrors.push(
      `Pilih minimal ${quota.autogen_total_min} jenis motif berbeda untuk disusun otomatis.`
    );
  }
  if (totalCount > quota.autogen_total_max) {
    blockingErrors.push(
      `Maksimal ${quota.autogen_total_max} jenis motif berbeda agar setiap motif tetap terbaca presisi pada pakaian/kain.`
    );
  }

  if (advisoryCount === 0) {
    recommendations.push(
      "Tips Ahli Batik: Tambahkan 1 motif Penguat/Tumpal seperti Pucuk Rabung atau Rampang Garantung agar garis kelim bawah dan manset lengan berhias tumpal selaras."
    );
  }

  return {
    isValid: blockingErrors.length === 0,
    strictCount,
    advisoryCount,
    freeCount,
    totalCount,
    blockingErrors,
    recommendations,
  };
}
