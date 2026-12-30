import { FabricObject, util } from "fabric";
import type { ColorRoleMap, PlacementZoneBox, ViewSide } from "@/types/bintik";
import { isBitmapUsable, type Bitmap, type MotifBitmap } from "@/lib/garmentLayers";

/** Menempel bitmap latar atau detail seukuran templat. */
export class GarmentLayerObject extends FabricObject {
  bitmaps: Bitmap[];

  constructor(bitmaps: Bitmap[], width: number, height: number) {
    super({
      width,
      height,
      left: 0,
      top: 0,
      originX: "left",
      originY: "top",
      strokeWidth: 0,
      selectable: false,
      evented: false,
      objectCaching: false,
    });
    this.bitmaps = bitmaps;
  }

  _render(ctx: CanvasRenderingContext2D) {
    ctx.imageSmoothingQuality = "high";
    for (const bitmap of this.bitmaps) {
      if (!isBitmapUsable(bitmap)) continue;
      ctx.drawImage(bitmap, -this.width / 2, -this.height / 2, this.width, this.height);
    }
  }
}

export interface ValidTransform {
  left: number;
  top: number;
  scaleX: number;
  scaleY: number;
  angle: number;
  flipX: boolean;
  flipY: boolean;
}

export interface MotifState {
  instanceId: string;
  motifId: string;
  viewSide: ViewSide;
  roleColors: ColorRoleMap;
  validationStatus: "ok" | "advisory" | "violation";
  validationMessages: string[];
  detectedZones: PlacementZoneBox[];
  primaryZoneLabel: string;
}

/**
 * Motif di kanvas. Pemotongan mengikuti siluet pakaian dilakukan langsung saat menggambar,
 * bukan lewat `clipPath` Fabric yang membuat ulang kanvas cache tiap motif di setiap frame.
 */
export class MotifObject extends FabricObject {
  bitmap: Bitmap;
  state: MotifState;
  garmentClip: Path2D | null = null;
  lastValid: ValidTransform;

  constructor(source: MotifBitmap, state: MotifState) {
    super({
      width: source.width,
      height: source.height,
      originX: "center",
      originY: "center",
      strokeWidth: 0,
      objectCaching: false,
      lockScalingFlip: true,
      centeredRotation: true,
      transparentCorners: false,
      cornerStyle: "circle",
      cornerColor: "#18181B",
      cornerStrokeColor: "#FAFAFA",
      borderColor: "#18181B",
      borderScaleFactor: 1.5,
    });
    this.bitmap = source.bitmap;
    this.state = state;
    this.lastValid = this.captureTransform();
  }

  captureTransform(): ValidTransform {
    const { left, top, scaleX, scaleY, angle, flipX, flipY } = this;
    return { left, top, scaleX, scaleY, angle, flipX, flipY };
  }

  _render(ctx: CanvasRenderingContext2D) {
    if (!isBitmapUsable(this.bitmap)) return;
    if (this.garmentClip) {
      const matrix = this.calcTransformMatrix();
      ctx.transform(...util.invertTransform(matrix));
      ctx.clip(this.garmentClip);
      ctx.transform(...matrix);
    }
    // Bitmap jauh lebih besar dari ukuran tampilnya; tanpa ini tepi motif bergerigi.
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(this.bitmap, -this.width / 2, -this.height / 2, this.width, this.height);
  }
}
