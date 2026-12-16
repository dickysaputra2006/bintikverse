import type {
  CanvasObjectItem,
  GarmentTemplate,
  MotifItem,
  ViewSide,
} from "@/types/bintik";
import { normalizeAngleDeg, type RectBox } from "@/lib/pakemEngine";

interface Point2D {
  x: number;
  y: number;
}

const TEMPLATE_POLYGONS: Record<string, Point2D[][]> = {
  kemeja_lengan_panjang: [
    // Badan kemeja (margin dalam aman ~6px dari tepi luar)
    [
      { x: 386, y: 104 },
      { x: 450, y: 112 },
      { x: 514, y: 104 },
      { x: 612, y: 144 },
      { x: 636, y: 292 },
      { x: 636, y: 588 },
      { x: 450, y: 598 },
      { x: 264, y: 588 },
      { x: 264, y: 292 },
      { x: 288, y: 144 },
    ],
    // Lengan kiri layar (pemakai kanan)
    [
      { x: 282, y: 146 },
      { x: 258, y: 288 },
      { x: 148, y: 516 },
      { x: 84, y: 482 },
    ],
    // Lengan kanan layar (pemakai kiri)
    [
      { x: 618, y: 146 },
      { x: 642, y: 288 },
      { x: 752, y: 516 },
      { x: 816, y: 482 },
    ],
  ],
  kemeja_lengan_pendek: [
    [
      { x: 386, y: 104 },
      { x: 450, y: 112 },
      { x: 514, y: 104 },
      { x: 612, y: 144 },
      { x: 636, y: 288 },
      { x: 636, y: 588 },
      { x: 450, y: 598 },
      { x: 264, y: 588 },
      { x: 264, y: 288 },
      { x: 288, y: 144 },
    ],
    [
      { x: 282, y: 146 },
      { x: 258, y: 284 },
      { x: 234, y: 326 },
      { x: 176, y: 294 },
    ],
    [
      { x: 618, y: 146 },
      { x: 642, y: 284 },
      { x: 666, y: 326 },
      { x: 724, y: 294 },
    ],
  ],
  blus_wanita: [
    [
      { x: 396, y: 112 },
      { x: 450, y: 118 },
      { x: 504, y: 112 },
      { x: 594, y: 146 },
      { x: 612, y: 280 },
      { x: 596, y: 382 },
      { x: 598, y: 422 },
      { x: 622, y: 530 },
      { x: 624, y: 568 },
      { x: 450, y: 575 },
      { x: 276, y: 568 },
      { x: 278, y: 530 },
      { x: 302, y: 422 },
      { x: 304, y: 382 },
      { x: 288, y: 280 },
      { x: 306, y: 146 },
    ],
    [
      { x: 300, y: 148 },
      { x: 282, y: 276 },
      { x: 176, y: 492 },
      { x: 120, y: 462 },
    ],
    [
      { x: 600, y: 148 },
      { x: 618, y: 276 },
      { x: 724, y: 492 },
      { x: 780, y: 462 },
    ],
  ],
  lembaran_kain_utuh: [
    [
      { x: 36, y: 38 },
      { x: 1024, y: 38 },
      { x: 1024, y: 490 },
      { x: 36, y: 490 },
    ],
  ],
};

function pointInPolygon(px: number, py: number, poly: Point2D[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const yi = poly[i].y;
    const xj = poly[j].x;
    const yj = poly[j].y;

    const intersect =
      yi > py !== yj > py &&
      px < ((xj - xi) * (py - yi)) / (yj - yi || 1e-6) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function pointInAnyTemplatePolygon(
  px: number,
  py: number,
  polygons: Point2D[][]
): boolean {
  return polygons.some((poly) => pointInPolygon(px, py, poly));
}

/**
 * Memastikan seluruh kotak kandidat motif pengisi berada di dalam siluet pakaian/kain
 * sehingga tidak terpotong di luar tepi jahitan atau terhenti di ruang kosong layar.
 */
export function isBoxInsideGarmentSilhouette(
  box: RectBox,
  template: GarmentTemplate
): boolean {
  const polygons =
    TEMPLATE_POLYGONS[template.id] ?? TEMPLATE_POLYGONS.kemeja_lengan_panjang;
  const cx = box.left + box.width / 2;
  const cy = box.top + box.height / 2;
  const pad = Math.min(2, box.width * 0.12, box.height * 0.12);

  const testPoints: Point2D[] = [
    { x: cx, y: cy },
    { x: box.left + pad, y: box.top + pad },
    { x: box.left + box.width - pad, y: box.top + pad },
    { x: box.left + pad, y: box.top + box.height - pad },
    { x: box.left + box.width - pad, y: box.top + box.height - pad },
  ];

  return testPoints.every((pt) => pointInAnyTemplatePolygon(pt.x, pt.y, polygons));
}

export function expandBox(box: RectBox, marginPx: number): RectBox {
  return {
    left: box.left - marginPx,
    top: box.top - marginPx,
    width: box.width + marginPx * 2,
    height: box.height + marginPx * 2,
  };
}

export function boxesOverlap(a: RectBox, b: RectBox): boolean {
  return !(
    a.left + a.width <= b.left ||
    b.left + b.width <= a.left ||
    a.top + a.height <= b.top ||
    b.top + b.height <= a.top
  );
}

/**
 * Daftar kotak zona terlarang struktural (plaket kancing, saku, kerah, garis kelim & manset)
 * agar motif pengisi tidak menabrak komponen jahitan maupun border tumpal.
 */
export function getStructuralForbiddenBoxes(
  template: GarmentTemplate,
  side: ViewSide
): RectBox[] {
  if (template.id === "lembaran_kain_utuh") {
    return [
      { left: 30, top: 34, width: 1000, height: 50 }, // Tepi atas kain / list atas
      { left: 30, top: 444, width: 1000, height: 50 }, // Tepi bawah tumpal
      { left: 30, top: 34, width: 64, height: 460 }, // Kepala kain kiri
      { left: 966, top: 34, width: 64, height: 460 }, // Kepala kain kanan
    ];
  }

  if (template.id === "blus_wanita") {
    const commonBack: RectBox[] = [
      { left: 386, top: 84, width: 128, height: 42 }, // Kerah
      { left: 266, top: 528, width: 368, height: 58 }, // Kelim tumpal
      { left: 110, top: 428, width: 88, height: 78 }, // Manset kiri layar
      { left: 702, top: 428, width: 88, height: 78 }, // Manset kanan layar
    ];
    if (side === "tampak_depan") {
      return [
        ...commonBack,
        { left: 386, top: 84, width: 128, height: 78 }, // Kerah V depan
        { left: 422, top: 148, width: 56, height: 432 }, // Plaket kancing + ruang pembatas silang
      ];
    }
    return [
      ...commonBack,
      { left: 288, top: 192, width: 324, height: 22 }, // Garis yoke belakang
    ];
  }

  // Kemeja Lengan Panjang & Pendek
  const cuffBoxes: RectBox[] =
    template.id === "kemeja_lengan_pendek"
      ? [
          { left: 164, top: 274, width: 92, height: 64 },
          { left: 644, top: 274, width: 92, height: 64 },
        ]
      : [
          { left: 74, top: 446, width: 96, height: 84 },
          { left: 730, top: 446, width: 96, height: 84 },
        ];

  const shirtCommon: RectBox[] = [
    ...cuffBoxes,
    { left: 254, top: 552, width: 392, height: 60 }, // Area kelim tumpal bawah
  ];

  if (side === "tampak_depan") {
    return [
      ...shirtCommon,
      { left: 354, top: 72, width: 192, height: 76 }, // Kerah depan
      { left: 416, top: 122, width: 68, height: 482 }, // Plaket kancing & lajur silang pembatas
      { left: 500, top: 202, width: 108, height: 114 }, // Saku dada kiri pemakai
    ];
  }

  return [
    ...shirtCommon,
    { left: 374, top: 74, width: 152, height: 40 }, // Kerah belakang
    { left: 268, top: 196, width: 364, height: 20 }, // Garis yoke belakang
  ];
}

/**
 * Mengelompokkan bounding box motif pada satu sisi menjadi STRICT vs motif lainnya.
 */
export function collectStrictAndMainBoxes(
  sideItems: CanvasObjectItem[],
  motifs: MotifItem[]
): { strictBoxes: RectBox[]; otherBoxes: RectBox[] } {
  const motifById = new Map(motifs.map((m) => [m.id, m]));
  const strictBoxes: RectBox[] = [];
  const otherBoxes: RectBox[] = [];

  for (const item of sideItems) {
    const box: RectBox = {
      left: item.leftPx,
      top: item.topPx,
      width: item.widthPx,
      height: item.heightPx,
    };
    const def = motifById.get(item.motifId);
    if (def?.constraints.enforcementLevel === "strict") {
      strictBoxes.push(box);
    } else {
      otherBoxes.push(box);
    }
  }

  return { strictBoxes, otherBoxes };
}

export interface PlacementCollisionOptions {
  strictBoxes: RectBox[];
  strictMarginPx: number;
  otherBoxes: RectBox[];
  otherMarginPx: number;
  forbiddenBoxes: RectBox[];
  placedFillBoxes: RectBox[];
  fillGapPx: number;
}

/**
 * Memeriksa apakah suatu kandidat pengisi bertabrakan dengan motif STRICT (termasuk jarak aman 1,5 cm),
 * motif kanvas lain, zona terlarang struktural, atau pengisi yang telah dipasang lebih dulu.
 */
export function hasPlacementCollision(
  candidate: RectBox,
  opts: PlacementCollisionOptions
): boolean {
  for (const fb of opts.forbiddenBoxes) {
    if (boxesOverlap(candidate, fb)) return true;
  }

  for (const sb of opts.strictBoxes) {
    if (boxesOverlap(candidate, expandBox(sb, opts.strictMarginPx))) return true;
  }

  for (const ob of opts.otherBoxes) {
    if (boxesOverlap(candidate, expandBox(ob, opts.otherMarginPx))) return true;
  }

  for (const pb of opts.placedFillBoxes) {
    if (boxesOverlap(candidate, expandBox(pb, opts.fillGapPx))) return true;
  }

  return false;
}

export interface StrictRotationViolation {
  instanceId: string;
  motifId: string;
  motifName: string;
  viewSide: ViewSide;
  angleDeg: number;
  reason: string;
}

export interface StrictRotationValidationReport {
  allPassed: boolean;
  checkedStrictCount: number;
  violations: StrictRotationViolation[];
}

/**
 * Memastikan seluruh motif bertingkat STRICT berorientasi 0° tegak lurus untuk Cetak Biru & kolom Pakem.
 */
export function validateStrictMotifZeroRotation(
  items: CanvasObjectItem[],
  motifs: MotifItem[]
): StrictRotationValidationReport {
  const motifById = new Map(motifs.map((m) => [m.id, m]));
  const violations: StrictRotationViolation[] = [];
  let checkedStrictCount = 0;

  for (const item of items) {
    const def = motifById.get(item.motifId);
    if (!def || def.constraints.enforcementLevel !== "strict") continue;

    checkedStrictCount += 1;
    const norm = normalizeAngleDeg(item.angleDeg);
    if (Math.abs(norm) > 0.05) {
      violations.push({
        instanceId: item.instanceId,
        motifId: item.motifId,
        motifName: item.motifName,
        viewSide: item.viewSide,
        angleDeg: norm,
        reason: `Motif STRICT ${item.motifName} harus bersudut 0° tegak lurus (terdeteksi ${norm}°).`,
      });
    }
  }

  return {
    allPassed: violations.length === 0,
    checkedStrictCount,
    violations,
  };
}
