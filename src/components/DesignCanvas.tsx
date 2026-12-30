"use client";

import { markStudioReady } from "@/components/LoadingScreen";
import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import { Canvas, FabricObject, FabricText, Path, Point, Rect, config, util } from "fabric";
import { Hand, Maximize2, ZoomIn, ZoomOut } from "lucide-react";
import type {
  BatikFillLayersConfig,
  CanvasObjectItem,
  ColorRole,
  GarmentTemplate,
  MotifItem,
  PakemZoneDef,
  ViewSide,
} from "@/types/bintik";
import {
  clampRotationForMotif,
  normalizeAngleDeg,
  validateMotifPlacement,
} from "@/lib/pakemEngine";
import {
  buildGarmentLayers,
  garmentLayersKey,
  loadMotifBitmap,
  resolveItemTransform,
  trimGarmentLayers,
  trimMotifBitmaps,
  type GarmentLayers,
  type MotifBitmap,
} from "@/lib/garmentLayers";
import { GarmentLayerObject, MotifObject, type MotifState } from "@/lib/fabricObjects";

export interface DesignCanvasHandle {
  addMotifAtCenter: (motifId: string) => Promise<void>;
  updateSelectedAngle: (angleDeg: number) => void;
  rotateSelectedBy: (deltaDeg: number) => void;
  updateSelectedScaleFactor: (factor: number) => void;
  toggleSelectedFlipX: () => void;
  toggleSelectedFlipY: () => void;
  updateSelectedRoleColor: (role: ColorRole, hex: string) => void;
  resetSelectedColors: () => void;
  bringSelectedForward: () => void;
  sendSelectedBackward: () => void;
  duplicateSelected: () => void;
  deleteSelected: () => void;
  resetViewportZoom: () => void;
}

/** Perubahan motif selalu berupa fungsi atas state terbaru, bukan salinan isi kanvas. */
export type MutateItems = (
  viewSide: ViewSide,
  templateId: string,
  mutate: (items: CanvasObjectItem[]) => CanvasObjectItem[],
  coalesceKey?: string
) => void;

interface DesignCanvasProps {
  template: GarmentTemplate;
  activeView: ViewSide;
  baseColorHex: string;
  fillLayersConfig: BatikFillLayersConfig;
  motifs: MotifItem[];
  zoneDict: Record<string, PakemZoneDef>;
  showZoneGuides: boolean;
  itemsForActiveView: CanvasObjectItem[];
  selectedInstanceId: string | null;
  /** Tata letak HP/tablet: kontrol besar, tanpa label zona di kanvas. */
  isCompact: boolean;
  /** Bagian bawah kanvas (0 sampai 1) yang tertutup panel. */
  coveredRatio: number;
  hideControls: boolean;
  validateBeforeAdd: (motifId: string) => { allowed: boolean; message: string | null };
  onMutateItems: MutateItems;
  onSelectInstance: (instanceId: string | null) => void;
  onToast: (
    message: string,
    severity: "info" | "warning" | "error" | "success"
  ) => void;
}

const MIN_ZOOM = 0.25;
const MAX_ZOOM = 2.6;
const MAX_ZOOM_TOUCH = 4;
/** Tunda penyusunan ulang isen-isen sampai pengguna berhenti menggeser motif. */
const LAYER_SETTLE_MS = 220;

/** Resolusi bitmap latar per piksel templat. */
export function previewLayerScale(isCompact: boolean): number {
  return isCompact ? 1.5 : 2;
}

const motifBitmapSide = (isCompact: boolean) => (isCompact ? 512 : 900);

function createInstanceId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `motif-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

const round = (value: number, digits: number) => Math.round(value * digits) / digits;

function toItem(obj: MotifObject, motifName: string): CanvasObjectItem {
  const box = obj.getBoundingRect();
  return {
    ...obj.state,
    motifName,
    leftPx: round(box.left, 10),
    topPx: round(box.top, 10),
    widthPx: round(box.width, 10),
    heightPx: round(box.height, 10),
    centerXPx: round(obj.left, 100),
    centerYPx: round(obj.top, 100),
    scaleX: round(obj.scaleX, 10000),
    scaleY: round(obj.scaleY, 10000),
    angleDeg: normalizeAngleDeg(obj.angle),
    flipX: obj.flipX,
    flipY: obj.flipY,
  };
}

function toMotifState(item: CanvasObjectItem): MotifState {
  const {
    instanceId,
    motifId,
    viewSide,
    roleColors,
    validationStatus,
    validationMessages,
    detectedZones,
    primaryZoneLabel,
  } = item;
  return {
    instanceId,
    motifId,
    viewSide,
    roleColors,
    validationStatus,
    validationMessages,
    detectedZones,
    primaryZoneLabel,
  };
}

function getMotifObjects(canvas: Canvas): MotifObject[] {
  return canvas.getObjects().filter((o): o is MotifObject => o instanceof MotifObject);
}

function extractClientXY(evt: Event): { x: number; y: number } | null {
  if ("touches" in evt) {
    const touchEvt = evt as TouchEvent;
    const pt = touchEvt.touches[0] ?? touchEvt.changedTouches[0];
    return pt ? { x: pt.clientX, y: pt.clientY } : null;
  }
  if ("clientX" in evt && "clientY" in evt) {
    const mouseEvt = evt as MouseEvent;
    return { x: mouseEvt.clientX, y: mouseEvt.clientY };
  }
  return null;
}

function isEditableKeyboardTarget(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el) return false;
  return (
    el.tagName === "INPUT" ||
    el.tagName === "TEXTAREA" ||
    el.tagName === "SELECT" ||
    el.tagName === "BUTTON" ||
    el.tagName === "A" ||
    el.isContentEditable
  );
}

export const DesignCanvas = forwardRef<DesignCanvasHandle, DesignCanvasProps>(
  function DesignCanvas(props, ref) {
    const {
      template,
      activeView,
      baseColorHex,
      fillLayersConfig,
      motifs,
      showZoneGuides,
      itemsForActiveView,
      selectedInstanceId,
      isCompact,
      coveredRatio,
      hideControls,
    } = props;

    const containerRef = useRef<HTMLDivElement>(null);
    const canvasElRef = useRef<HTMLCanvasElement>(null);
    const fabricCanvasRef = useRef<Canvas | null>(null);
    const zoneGuideObjectsRef = useRef<FabricObject[]>([]);

    /** Yang benar-benar sedang tampil di kanvas, bisa tertinggal sesaat dari props. */
    const shownRef = useRef<{
      templateId: string;
      view: ViewSide;
      layers: GarmentLayers;
      clip: Path2D | null;
    } | null>(null);
    const syncTokenRef = useRef(0);
    /** True saat kanvas diubah oleh kode, supaya event seleksi Fabric tidak menimpa state. */
    const isSyncingRef = useRef(false);
    const hasUserViewportRef = useRef(false);
    const lastRotateWarnAtRef = useRef(0);

    // Props terbaru untuk callback Fabric yang dipasang sekali saat mount.
    const latestPropsRef = useRef(props);
    useEffect(() => {
      latestPropsRef.current = props;
    });

    const [previewFailed, setPreviewFailed] = useState(false);
    const [retry, setRetry] = useState(0);
    const [zoomPercent, setZoomPercent] = useState(100);
    const [isDragOver, setIsDragOver] = useState(false);
    const [isPanMode, setIsPanMode] = useState(false);
    const isPanModeRef = useRef(false);
    const isSpacePressedRef = useRef(false);
    const panDragRef = useRef<{ active: boolean; lastX: number; lastY: number }>({
      active: false,
      lastX: 0,
      lastY: 0,
    });

    const clampViewportPan = useCallback((canvas: Canvas) => {
      const vpt = canvas.viewportTransform;
      if (!vpt) return;
      const zoom = canvas.getZoom();
      const wrapW = Math.max(1, canvas.getWidth());
      const wrapH = Math.max(1, canvas.getHeight());
      const { calibrasi_kanvas } = latestPropsRef.current.template;
      const tplW = calibrasi_kanvas.widthPx || 900;
      const tplH = calibrasi_kanvas.heightPx || 740;
      const safeMinVisible = Math.min(80, Math.floor(Math.min(wrapW, wrapH) * 0.25));

      const rawMinX = safeMinVisible - tplW * zoom;
      const rawMaxX = wrapW - safeMinVisible;
      const rawMinY = safeMinVisible - tplH * zoom;
      const rawMaxY = wrapH - safeMinVisible;

      vpt[4] =
        rawMinX <= rawMaxX
          ? Math.max(rawMinX, Math.min(rawMaxX, vpt[4]))
          : (wrapW - tplW * zoom) / 2;
      vpt[5] =
        rawMinY <= rawMaxY
          ? Math.max(rawMinY, Math.min(rawMaxY, vpt[5]))
          : (wrapH - tplH * zoom) / 2;
    }, []);

    const syncPanCursor = useCallback((canvas: Canvas) => {
      const activePan = isPanModeRef.current || isSpacePressedRef.current;
      canvas.skipTargetFind = activePan;
      canvas.defaultCursor = activePan ? "grab" : "default";
      if (!panDragRef.current.active) {
        canvas.setCursor(canvas.defaultCursor);
      }
    }, []);

    useEffect(() => {
      isPanModeRef.current = isPanMode;
      const canvas = fabricCanvasRef.current;
      if (canvas) {
        syncPanCursor(canvas);
        canvas.requestRenderAll();
      }
    }, [isPanMode, syncPanCursor]);

    const runSilently = useCallback((action: () => void) => {
      isSyncingRef.current = true;
      try {
        action();
      } finally {
        isSyncingRef.current = false;
      }
    }, []);

    /** Mengirim hasil akhir satu motif ke state; motif lain tidak ikut ditulis ulang. */
    const commitObject = useCallback((obj: MotifObject, coalesceKey?: string) => {
      const { motifs: motifList, onMutateItems, template: tpl } = latestPropsRef.current;
      const templateId = shownRef.current?.templateId ?? tpl.id;
      const name = motifList.find((m) => m.id === obj.state.motifId)?.nama ?? obj.state.motifId;
      const next = toItem(obj, name);
      onMutateItems(
        obj.state.viewSide,
        templateId,
        (items) => {
          const index = items.findIndex((i) => i.instanceId === next.instanceId);
          if (index < 0) return items;
          const unchanged = (["centerXPx", "centerYPx", "scaleX", "scaleY", "angleDeg", "flipX", "flipY"] as const)
            .every((key) => items[index][key] === next[key]);
          if (unchanged) return items;
          return items.map((item, i) =>
            i === index ? { ...next, roleColors: item.roleColors } : item
          );
        },
        coalesceKey
      );
    }, []);

    const fitCanvasToContainer = useCallback(() => {
      const canvas = fabricCanvasRef.current;
      const container = containerRef.current;
      if (!canvas || !container) return;

      const wrapW = container.clientWidth;
      const wrapH = container.clientHeight;
      if (!wrapW || !wrapH) return;
      const { template: tpl, isCompact: compact, coveredRatio: covered } = latestPropsRef.current;
      const tplW = tpl.calibrasi_kanvas.widthPx || 900;
      const tplH = tpl.calibrasi_kanvas.heightPx || 740;

      if (wrapW !== canvas.width || wrapH !== canvas.height) {
        canvas.setDimensions({ width: wrapW, height: wrapH });
      }

      // Layar kecil: pakai batas siluet pakaian, bukan seluruh lembar templat, agar baju lebih besar.
      const clipD = compact ? shownRef.current?.layers.clipPathD : null;
      const area = clipD
        ? new Path(clipD).getBoundingRect()
        : { left: 0, top: 0, width: tplW, height: tplH };
      const pad = compact ? 14 : 28;
      const coveredPx = compact ? (covered > 0 ? covered * wrapH : 60) : 0;
      const freeH = Math.max(80, wrapH - coveredPx);
      const scale = Math.max(
        compact ? 0.12 : MIN_ZOOM,
        Math.min((wrapW - pad * 2) / area.width, (freeH - pad * 2) / area.height)
      );

      canvas.setViewportTransform([
        scale,
        0,
        0,
        scale,
        (wrapW - area.width * scale) / 2 - area.left * scale,
        (freeH - area.height * scale) / 2 - area.top * scale,
      ]);
      hasUserViewportRef.current = false;
      canvas.requestRenderAll();
      setZoomPercent(Math.round(scale * 100));
    }, []);

    const zoomAt = useCallback(
      (canvas: Canvas, point: Point, zoom: number) => {
        const max = latestPropsRef.current.isCompact ? MAX_ZOOM_TOUCH : MAX_ZOOM;
        canvas.zoomToPoint(point, Math.max(MIN_ZOOM, Math.min(max, zoom)));
        clampViewportPan(canvas);
        canvas.setViewportTransform(canvas.viewportTransform);
        hasUserViewportRef.current = true;
        canvas.requestRenderAll();
      },
      [clampViewportPan]
    );

    const renderZoneGuidesOverlay = useCallback(
      (canvas: Canvas, activeMotif: MotifItem | null, showGuides: boolean) => {
        // Bersihkan panduan zona sebelumnya
        for (const zObj of zoneGuideObjectsRef.current) {
          canvas.remove(zObj);
        }
        zoneGuideObjectsRef.current = [];

        if (!showGuides) {
          canvas.requestRenderAll();
          return;
        }

        const { template: tpl, activeView: view, isCompact: compact } = latestPropsRef.current;
        const zones = tpl.tampilan[view].placementZones;
        const added: FabricObject[] = [];

        zones.forEach((zone) => {
          let strokeColor = "#A1A1AA";
          let fillColor = "rgba(161, 161, 170, 0.06)";
          if (activeMotif) {
            if (activeMotif.constraints.forbiddenZones.includes(zone.id)) {
              strokeColor = "#B91C1C";
              fillColor = "rgba(185, 28, 28, 0.09)";
            } else if (activeMotif.constraints.recommendedZones.includes(zone.id)) {
              strokeColor = "#166534";
              fillColor = "rgba(22, 101, 52, 0.08)";
            }
          }

          const rect = new Rect({
            left: zone.x,
            top: zone.y,
            width: zone.width,
            height: zone.height,
            originX: "left",
            originY: "top",
            fill: fillColor,
            stroke: strokeColor,
            strokeWidth: 1.5,
            strokeDashArray: [6, 4],
            objectCaching: false,
            selectable: false,
            evented: false,
            excludeFromExport: true,
          });

          added.push(rect);
          // Di HP label ini hanya 4-5 px dan menutupi baju; nama zona tampil di bilah motif.
          if (compact) return;

          const text = new FabricText(` ${zone.label} `, {
            left: zone.x + 5,
            top: zone.y + 4,
            originX: "left",
            originY: "top",
            fontSize: 11,
            fontFamily: "sans-serif",
            fontWeight: "600",
            fill: strokeColor === "#A1A1AA" ? "#18181B" : strokeColor,
            backgroundColor: "rgba(255, 255, 255, 0.88)",
            selectable: false,
            evented: false,
            excludeFromExport: true,
          });

          added.push(text);
        });

        // Sisipkan di indeks terbawah (di bawah semua motif) agar tidak menghalangi klik motif
        added.forEach((item, idx) => {
          canvas.insertAt(idx, item);
        });
        zoneGuideObjectsRef.current = added;
        canvas.requestRenderAll();
      },
      []
    );

    /** Memvalidasi letak motif. Mengembalikan false bila posisinya ditolak dan dikembalikan. */
    const evaluatePlacement = useCallback((obj: MotifObject, isGesture: boolean): boolean => {
      const { motifs: motifList, template: tpl, zoneDict, onToast: toast } = latestPropsRef.current;
      const motifDef = motifList.find((m) => m.id === obj.state.motifId);
      if (!motifDef) return true;
      const { constraints } = motifDef;
      const isStrict = constraints.enforcementLevel === "strict";

      // Paksa pembatasan rotasi bila motif strict & dilarang terbalik
      const clamped = clampRotationForMotif(obj.angle, motifDef);
      if (clamped.wasClamped) obj.set("angle", clamped.angleDeg);

      // Paksa lepas flipY jika dilarang keras
      if (obj.flipY && !constraints.allowFlipVertical && isStrict) {
        obj.set("flipY", false);
        toast(constraints.peringatanPelanggaran?.flipVertical ?? constraints.pakemMessage, "error");
      }
      obj.setCoords();

      const result = validateMotifPlacement(
        motifDef,
        obj.angle,
        obj.flipY,
        obj.getBoundingRect(),
        tpl.tampilan[obj.state.viewSide].placementZones,
        zoneDict
      );

      if (
        isGesture &&
        isStrict &&
        result.severity === "violation" &&
        result.violationTypes.includes("zona")
      ) {
        // Kembalikan ke posisi sah terakhir (snap-back)
        obj.set(obj.lastValid);
        obj.setCoords();
        toast(
          result.messages[0] ?? `Penempatan ${motifDef.nama} ditolak oleh aturan pakem ketat.`,
          "error"
        );
        return false;
      }

      obj.state = {
        ...obj.state,
        validationStatus: result.severity,
        validationMessages: result.messages,
        detectedZones: result.detectedZones,
        primaryZoneLabel: result.primaryZone?.label ?? "Area Bebas Pola",
      };
      obj.lastValid = obj.captureTransform();

      if (isGesture && result.severity === "advisory" && result.messages.length > 0) {
        toast(result.messages[0], "warning");
      } else if (isGesture && clamped.wasClamped && clamped.warningMessage) {
        toast(clamped.warningMessage, "warning");
      }
      return true;
    }, []);

    const createMotifObject = useCallback(
      (source: MotifBitmap, state: MotifState, motif: MotifItem): MotifObject => {
        const obj = new MotifObject(source, state);
        const compact = latestPropsRef.current.isCompact;
        const lockRotation =
          !motif.constraints.allowRotation && motif.constraints.enforcementLevel === "strict";
        obj.set({
          lockRotation,
          padding: compact ? 10 : 4,
          cornerSize: compact ? 16 : 10,
          touchCornerSize: compact ? 36 : 24,
        });
        // Di layar sentuh delapan gagang menutupi motif kecil, jadi cukup skala dan putar.
        if (compact) {
          obj.setControlsVisibility({
            tl: false, tr: false, bl: false, ml: false, mr: false, mt: false, mb: false,
          });
        }
        if (lockRotation) obj.setControlVisible("mtr", false);
        return obj;
      },
      []
    );

    /** Mencocokkan objek kanvas dengan state per instanceId, tanpa membongkar yang sudah benar. */
    const reconcileMotifs = useCallback(
      (
        canvas: Canvas,
        items: CanvasObjectItem[],
        sources: MotifBitmap[],
        clip: Path2D | null
      ) => {
        const { motifs: motifList, selectedInstanceId: selectedId, isCompact: compact } =
          latestPropsRef.current;
        runSilently(() => {
          const leftovers = new Map(getMotifObjects(canvas).map((o) => [o.state.instanceId, o]));
          const ordered = items.map((item, index) => {
            const source = sources[index];
            let obj = leftovers.get(item.instanceId);
            leftovers.delete(item.instanceId);
            if (!obj) {
              const motif = motifList.find((m) => m.id === item.motifId)!;
              obj = createMotifObject(source, toMotifState(item), motif);
              canvas.add(obj);
            }
            const { centerX, centerY, scaleX, scaleY } = resolveItemTransform(item, source);
            obj.bitmap = source.bitmap;
            obj.state = toMotifState(item);
            obj.garmentClip = clip;
            obj.set({
              left: centerX,
              top: centerY,
              scaleX,
              scaleY,
              angle: item.angleDeg,
              flipX: item.flipX,
              flipY: item.flipY,
            });
            obj.setCoords();
            obj.lastValid = obj.captureTransform();
            return obj;
          });

          const removed = [...leftovers.values()];
          const active = canvas.getActiveObject();
          if (active && removed.includes(active as MotifObject)) canvas.discardActiveObject();
          if (removed.length > 0) canvas.remove(...removed);

          const offset = zoneGuideObjectsRef.current.length;
          ordered.forEach((obj, index) => {
            if (canvas.getObjects()[offset + index] !== obj) {
              canvas.moveObjectTo(obj, offset + index);
            }
          });

          const selected = ordered.find((o) => o.state.instanceId === selectedId);
          if (selected && canvas.getActiveObject() !== selected) canvas.setActiveObject(selected);
          trimMotifBitmaps(compact ? 24 : 48, ordered.map((o) => o.bitmap));
        });
        canvas.requestRenderAll();
      },
      [createMotifObject, runSilently]
    );

    // ==============================================
    // INISIALISASI FABRIC CANVAS SEKALI SAAT MOUNT
    // ==============================================
    useEffect(() => {
      const canvasEl = canvasElRef.current;
      const container = containerRef.current;
      if (!canvasEl || !container) return;

      let fabricCanvas: Canvas;
      try {
        // Layar HP bisa 3x sampai 4x; di atas 2x hanya menambah memori tanpa terlihat bedanya.
        config.configure({ devicePixelRatio: Math.min(window.devicePixelRatio || 1, 2) });
        fabricCanvas = new Canvas(canvasEl, {
          allowTouchScrolling: false,
          enableRetinaScaling: true,
          preserveObjectStacking: true,
          controlsAboveOverlay: true,
          selection: false,
          backgroundColor: "#F3F4F6",
        });
      } catch {
        markStudioReady();
        const frame = requestAnimationFrame(() => setPreviewFailed(true));
        return () => cancelAnimationFrame(frame);
      }

      fabricCanvasRef.current = fabricCanvas;
      syncPanCursor(fabricCanvas);

      const emitSelection = () => {
        if (isSyncingRef.current) return;
        const active = fabricCanvas.getActiveObject();
        latestPropsRef.current.onSelectInstance(
          active instanceof MotifObject ? active.state.instanceId : null
        );
      };
      fabricCanvas.on("selection:created", emitSelection);
      fabricCanvas.on("selection:updated", emitSelection);
      fabricCanvas.on("selection:cleared", emitSelection);

      fabricCanvas.on("object:rotating", (e) => {
        const obj = e.target;
        if (!(obj instanceof MotifObject)) return;
        const motifDef = latestPropsRef.current.motifs.find(
          (m) => m.id === obj.state.motifId
        );
        if (!motifDef) return;

        const clamped = clampRotationForMotif(obj.angle ?? 0, motifDef);
        if (clamped.wasClamped) {
          obj.set("angle", clamped.angleDeg);
          const now = Date.now();
          if (clamped.warningMessage && now - lastRotateWarnAtRef.current > 1800) {
            lastRotateWarnAtRef.current = now;
            latestPropsRef.current.onToast(clamped.warningMessage, "warning");
          }
        }
      });

      fabricCanvas.on("object:modified", (e) => {
        const obj = e.target;
        if (isSyncingRef.current || !(obj instanceof MotifObject)) return;
        evaluatePlacement(obj, true);
        fabricCanvas.requestRenderAll();
        commitObject(obj);
      });

      fabricCanvas.on("mouse:down", (opt) => {
        const evt = opt.e as MouseEvent | TouchEvent;
        const isMiddleOrAlt =
          "button" in evt && (evt.button === 1 || evt.altKey);
        const wantsPan =
          isPanModeRef.current ||
          isSpacePressedRef.current ||
          isMiddleOrAlt ||
          !opt.target;

        if (!wantsPan) return;

        const pt = extractClientXY(opt.e);
        if (!pt) return;
        if (isMiddleOrAlt && "preventDefault" in opt.e) {
          opt.e.preventDefault();
        }
        panDragRef.current = { active: true, lastX: pt.x, lastY: pt.y };
        fabricCanvas.setCursor("grabbing");
      });

      fabricCanvas.on("mouse:move", (opt) => {
        if (!panDragRef.current.active) return;
        const pt = extractClientXY(opt.e);
        if (!pt) return;

        const dx = pt.x - panDragRef.current.lastX;
        const dy = pt.y - panDragRef.current.lastY;
        panDragRef.current.lastX = pt.x;
        panDragRef.current.lastY = pt.y;

        if (dx === 0 && dy === 0) return;

        fabricCanvas.relativePan(new Point(dx, dy));
        clampViewportPan(fabricCanvas);
        fabricCanvas.setViewportTransform(fabricCanvas.viewportTransform);
        hasUserViewportRef.current = true;
        fabricCanvas.setCursor("grabbing");
        fabricCanvas.requestRenderAll();
      });

      fabricCanvas.on("mouse:up", () => {
        if (!panDragRef.current.active) return;
        panDragRef.current.active = false;
        fabricCanvas.setViewportTransform(fabricCanvas.viewportTransform);
        syncPanCursor(fabricCanvas);
        fabricCanvas.requestRenderAll();
      });

      fabricCanvas.on("mouse:wheel", (opt) => {
        const evt = opt.e;
        evt.preventDefault();
        evt.stopPropagation();
        zoomAt(fabricCanvas, opt.viewportPoint, fabricCanvas.getZoom() * 0.999 ** evt.deltaY);
        setZoomPercent(Math.round(fabricCanvas.getZoom() * 100));
      });

      // Cubit dua jari: zoom dan geser sekaligus. Ditangkap sebelum Fabric supaya jari kedua
      // tidak ikut menyeret motif; touchend tetap diteruskan agar Fabric menutup gesturnya.
      let pinch: { distance: number; center: Point } | null = null;
      let isPinching = false;
      const readPinch = (e: TouchEvent) => {
        const rect = container.getBoundingClientRect();
        const [a, b] = [e.touches[0], e.touches[1]];
        return {
          distance: Math.max(1, Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)),
          center: new Point(
            (a.clientX + b.clientX) / 2 - rect.left,
            (a.clientY + b.clientY) / 2 - rect.top
          ),
        };
      };
      const handleTouchStart = (e: TouchEvent) => {
        if (e.touches.length < 2) return;
        if (!fabricCanvas.upperCanvasEl.contains(e.target as Node)) return;
        e.preventDefault();
        e.stopPropagation();
        if (!isPinching) {
          isPinching = true;
          panDragRef.current.active = false;
          const active = fabricCanvas.getActiveObject();
          if (active instanceof MotifObject) {
            runSilently(() => {
              active.set(active.lastValid);
              fabricCanvas.endCurrentTransform();
              active.setCoords();
            });
          }
        }
        pinch = readPinch(e);
      };
      const handleTouchMove = (e: TouchEvent) => {
        if (!isPinching) return;
        e.preventDefault();
        e.stopPropagation();
        if (e.touches.length < 2 || !pinch) return;
        const next = readPinch(e);
        fabricCanvas.relativePan(next.center.subtract(pinch.center));
        zoomAt(fabricCanvas, next.center, fabricCanvas.getZoom() * (next.distance / pinch.distance));
        pinch = next;
      };
      const handleTouchEnd = (e: TouchEvent) => {
        if (!isPinching) return;
        pinch = null;
        if (e.touches.length === 0) {
          isPinching = false;
          setZoomPercent(Math.round(fabricCanvas.getZoom() * 100));
        }
      };
      const touchOptions = { capture: true, passive: false } as const;
      container.addEventListener("touchstart", handleTouchStart, touchOptions);
      container.addEventListener("touchmove", handleTouchMove, touchOptions);
      window.addEventListener("touchend", handleTouchEnd, true);
      window.addEventListener("touchcancel", handleTouchEnd, true);

      // Android bisa membuang isi kanvas saat aplikasi di latar belakang (layar hitam/kosong).
      const redraw = () => {
        if (document.visibilityState === "visible") fabricCanvas.requestRenderAll();
      };
      const lowerCanvas = fabricCanvas.getElement();
      lowerCanvas.addEventListener("contextrestored", redraw);
      document.addEventListener("visibilitychange", redraw);

      const handleWindowKeyDown = (e: KeyboardEvent) => {
        if (e.code !== "Space" || e.repeat) return;
        if (document.querySelector("dialog[open]")) return;
        if (
          isEditableKeyboardTarget(e.target) ||
          isEditableKeyboardTarget(document.activeElement)
        ) {
          return;
        }
        e.preventDefault();
        isSpacePressedRef.current = true;
        syncPanCursor(fabricCanvas);
        fabricCanvas.requestRenderAll();
      };

      const handleWindowKeyUp = (e: KeyboardEvent) => {
        if (e.code !== "Space") return;
        if (!isSpacePressedRef.current) return;
        isSpacePressedRef.current = false;
        syncPanCursor(fabricCanvas);
        fabricCanvas.requestRenderAll();
      };

      const handleWindowBlur = () => {
        panDragRef.current.active = false;
        if (isSpacePressedRef.current) {
          isSpacePressedRef.current = false;
          syncPanCursor(fabricCanvas);
          fabricCanvas.requestRenderAll();
        }
      };

      window.addEventListener("keydown", handleWindowKeyDown);
      window.addEventListener("keyup", handleWindowKeyUp);
      window.addEventListener("blur", handleWindowBlur);

      fitCanvasToContainer();

      let resizeFrame = 0;
      const observer = new ResizeObserver(() => {
        if (resizeFrame) return;
        resizeFrame = requestAnimationFrame(() => {
          resizeFrame = 0;
          if (container.clientWidth !== fabricCanvas.width ||
              container.clientHeight !== fabricCanvas.height) {
            if (!hasUserViewportRef.current) {
              fitCanvasToContainer();
              return;
            }
            // Pertahankan zoom pengguna; cukup sesuaikan ukuran kanvas.
            fabricCanvas.setDimensions({
              width: container.clientWidth,
              height: container.clientHeight,
            });
            clampViewportPan(fabricCanvas);
            fabricCanvas.setViewportTransform(fabricCanvas.viewportTransform);
            fabricCanvas.requestRenderAll();
          }
        });
      });
      observer.observe(container);

      return () => {
        window.removeEventListener("keydown", handleWindowKeyDown);
        window.removeEventListener("keyup", handleWindowKeyUp);
        window.removeEventListener("blur", handleWindowBlur);
        observer.disconnect();
        cancelAnimationFrame(resizeFrame);
        container.removeEventListener("touchstart", handleTouchStart, touchOptions);
        container.removeEventListener("touchmove", handleTouchMove, touchOptions);
        window.removeEventListener("touchend", handleTouchEnd, true);
        window.removeEventListener("touchcancel", handleTouchEnd, true);
        lowerCanvas.removeEventListener("contextrestored", redraw);
        document.removeEventListener("visibilitychange", redraw);
        syncTokenRef.current += 1;
        shownRef.current = null;
        zoneGuideObjectsRef.current = [];
        void fabricCanvas.dispose();
        fabricCanvasRef.current = null;
      };
    }, [
      clampViewportPan,
      commitObject,
      evaluatePlacement,
      fitCanvasToContainer,
      runSilently,
      syncPanCursor,
      zoomAt,
    ]);

    // ==============================================
    // SINKRONISASI STATE -> KANVAS
    // ==============================================
    useEffect(() => {
      const canvas = fabricCanvasRef.current;
      if (!canvas) return;
      const token = ++syncTokenRef.current;
      const isStale = () => token !== syncTokenRef.current || fabricCanvasRef.current !== canvas;
      const layerParams = {
        template,
        side: activeView,
        baseColorHex,
        fill: fillLayersConfig,
        items: itemsForActiveView,
        motifs,
        scale: previewLayerScale(isCompact),
      };

      const showLayers = (layers: GarmentLayers) => {
        const width = template.calibrasi_kanvas.widthPx || 900;
        const height = template.calibrasi_kanvas.heightPx || 740;
        const isNewTemplate = shownRef.current?.templateId !== template.id;
        shownRef.current = {
          templateId: template.id,
          view: activeView,
          layers,
          clip: layers.clipPathD ? new Path2D(layers.clipPathD) : null,
        };
        canvas.backgroundImage = new GarmentLayerObject(layers.base, width, height);
        canvas.overlayImage = new GarmentLayerObject([layers.details], width, height);
        trimGarmentLayers(isCompact ? 6 : 12, layers);
        if (isNewTemplate) fitCanvasToContainer();
        canvas.requestRenderAll();
        markStudioReady();
      };

      const loadSources = () =>
        Promise.all(
          itemsForActiveView.map((item) => {
            const motif = motifs.find((m) => m.id === item.motifId);
            if (!motif) throw new Error(`Motif ${item.motifId} tidak ditemukan`);
            return loadMotifBitmap(motif, item.roleColors, motifBitmapSide(isCompact));
          })
        );

      const sync = async () => {
        // Tampilkan pola polos secepatnya saat pertama dibuka, isian batik menyusul.
        if (!shownRef.current) {
          const plain = await buildGarmentLayers({ ...layerParams, fill: null });
          if (isStale()) return;
          showLayers(plain);
        }

        const isSameSide = () =>
          shownRef.current?.templateId === template.id && shownRef.current.view === activeView;
        const needsLayers = () =>
          !isSameSide() || shownRef.current?.layers.key !== garmentLayersKey(layerParams);

        if (isSameSide()) {
          const sources = await loadSources();
          if (isStale()) return;
          reconcileMotifs(canvas, itemsForActiveView, sources, shownRef.current!.clip);
          if (needsLayers()) {
            await new Promise((resolve) => setTimeout(resolve, LAYER_SETTLE_MS));
            if (isStale()) return;
            const layers = await buildGarmentLayers(layerParams);
            if (isStale()) return;
            showLayers(layers);
          }
        } else {
          // Ganti sisi atau pola: latar dan motif ditukar bersamaan agar tidak pernah tercampur.
          const [layers, sources] = await Promise.all([
            buildGarmentLayers(layerParams),
            loadSources(),
          ]);
          if (isStale()) return;
          showLayers(layers);
          reconcileMotifs(canvas, itemsForActiveView, sources, shownRef.current!.clip);
        }
        setPreviewFailed(false);
      };

      sync().catch(() => {
        // State desain tidak tersentuh oleh kegagalan ini; hanya gambarnya yang perlu diulang.
        if (isStale()) return;
        markStudioReady();
        setPreviewFailed(true);
      });
    }, [
      activeView,
      baseColorHex,
      fillLayersConfig,
      fitCanvasToContainer,
      isCompact,
      itemsForActiveView,
      motifs,
      reconcileMotifs,
      retry,
      template,
    ]);

    // Seleksi mengikuti state, termasuk saat dipilih dari daftar motif.
    useEffect(() => {
      const canvas = fabricCanvasRef.current;
      if (!canvas) return;
      const active = canvas.getActiveObject();
      const target = getMotifObjects(canvas).find((o) => o.state.instanceId === selectedInstanceId);
      if (target === active) return;
      runSilently(() => {
        if (target) canvas.setActiveObject(target);
        else canvas.discardActiveObject();
      });
      canvas.requestRenderAll();
    }, [runSilently, selectedInstanceId]);

    const selectedMotifId =
      itemsForActiveView.find((i) => i.instanceId === selectedInstanceId)?.motifId ?? null;
    useEffect(() => {
      const canvas = fabricCanvasRef.current;
      if (!canvas) return;
      const activeMotif = motifs.find((m) => m.id === selectedMotifId) ?? null;
      renderZoneGuidesOverlay(canvas, activeMotif, showZoneGuides);
    }, [activeView, isCompact, motifs, renderZoneGuidesOverlay, selectedMotifId, showZoneGuides, template]);

    // Panel bawah menutupi kanvas: geser pakaian ke bagian yang masih terlihat.
    useEffect(() => {
      if (!hasUserViewportRef.current) fitCanvasToContainer();
    }, [coveredRatio, fitCanvasToContainer, isCompact]);

    // ==============================================
    // AKSI IMPERATIF DARI PANEL & TOOLBAR
    // ==============================================
    const addMotif = useCallback(
      async (motifId: string, scenePoint?: { x: number; y: number }) => {
        const canvas = fabricCanvasRef.current;
        if (!canvas) return;
        const { motifs: motifList, template: tpl, activeView: view, isCompact: compact } =
          latestPropsRef.current;
        const motifDef = motifList.find((m) => m.id === motifId);
        if (!motifDef) return;

        const isAllowed = () => {
          const check = latestPropsRef.current.validateBeforeAdd(motifId);
          if (!check.allowed) {
            latestPropsRef.current.onToast(
              check.message ??
                `${motifDef.nama} tidak dapat digabungkan dengan pakem yang sudah terpasang.`,
              "error"
            );
          }
          return check.allowed;
        };
        if (!isAllowed()) return;

        let source: MotifBitmap;
        try {
          source = await loadMotifBitmap(motifDef, motifDef.default_colors, motifBitmapSide(compact));
        } catch {
          latestPropsRef.current.onToast(
            `${motifDef.nama} gagal dimuat. Periksa koneksi lalu coba lagi.`,
            "error"
          );
          return;
        }
        // Selama menunggu, pola bisa berganti atau motif lain bisa masuk lebih dulu.
        const latest = latestPropsRef.current;
        if (latest.template.id !== tpl.id || !isAllowed()) return;

        const zones = tpl.tampilan[view].placementZones;
        let centerX = (tpl.calibrasi_kanvas.widthPx || 900) / 2;
        let centerY = (tpl.calibrasi_kanvas.heightPx || 740) / 2;
        let targetWidthPx = 112;

        if (scenePoint) {
          centerX = scenePoint.x;
          centerY = scenePoint.y;
        } else {
          // Cari zona rekomendasi pertama pada tampilan aktif agar penempatan langsung selaras pakem
          const preferredZone =
            zones.find((z) => motifDef.constraints.recommendedZones.includes(z.id)) ??
            zones.find((z) => motifDef.constraints.allowedZones.includes(z.id)) ??
            zones[0];
          if (preferredZone) {
            const stagger = (latest.itemsForActiveView.length % 4) * 14 - 14;
            centerX = preferredZone.x + preferredZone.width / 2 + stagger;
            centerY = preferredZone.y + preferredZone.height / 2 + stagger;
            targetWidthPx = Math.max(
              72,
              Math.min(138, Math.min(preferredZone.width, preferredZone.height) * 0.72)
            );
          }
        }

        const instanceId = createInstanceId();
        const obj = createMotifObject(
          source,
          {
            instanceId,
            motifId,
            viewSide: view,
            roleColors: { ...motifDef.default_colors },
            validationStatus: "ok",
            validationMessages: [],
            detectedZones: [],
            primaryZoneLabel: "Area Bebas Pola",
          },
          motifDef
        );
        obj.set({ left: centerX, top: centerY });
        obj.scaleToWidth(targetWidthPx);
        evaluatePlacement(obj, false);

        // Motif strict yang dijatuhkan ke zona terlarang ditolak
        const { validationStatus, validationMessages } = obj.state;
        if (
          scenePoint &&
          motifDef.constraints.enforcementLevel === "strict" &&
          validationStatus === "violation"
        ) {
          latest.onToast(
            validationMessages[0] ??
              `Penempatan ${motifDef.nama} pada zona tersebut dilarang aturan pakem.`,
            "error"
          );
          return;
        }

        const item = toItem(obj, motifDef.nama);
        latest.onMutateItems(view, tpl.id, (items) => [...items, item]);
        if (latest.activeView === view) latest.onSelectInstance(instanceId);

        if (motifDef.constraints.enforcementLevel === "advisory") {
          latest.onToast(
            `${motifDef.nama} ditambahkan. ${motifDef.constraints.pakemMessage}`,
            "info"
          );
        }
      },
      [createMotifObject, evaluatePlacement]
    );

    useImperativeHandle(ref, () => {
      const getActive = () => {
        const obj = fabricCanvasRef.current?.getActiveObject();
        if (!(obj instanceof MotifObject)) return null;
        const motifDef = latestPropsRef.current.motifs.find((m) => m.id === obj.state.motifId);
        return motifDef ? { obj, motifDef } : null;
      };

      const applyToActive = (
        change: (obj: MotifObject, motifDef: MotifItem) => void,
        coalesceKey?: string
      ) => {
        const active = getActive();
        if (!active) return;
        change(active.obj, active.motifDef);
        evaluatePlacement(active.obj, false);
        fabricCanvasRef.current?.requestRenderAll();
        commitObject(active.obj, coalesceKey && `${coalesceKey}:${active.obj.state.instanceId}`);
      };

      const setAngle = (toAngle: (current: number) => number) =>
        applyToActive((obj, motifDef) => {
          const clamped = clampRotationForMotif(toAngle(obj.angle), motifDef);
          obj.set("angle", clamped.angleDeg);
          if (clamped.wasClamped && clamped.warningMessage) {
            latestPropsRef.current.onToast(clamped.warningMessage, "warning");
          }
        }, "angle");

      /** Perubahan yang tidak menyangkut posisi langsung ditulis ke state. */
      const mutateSelected = (
        mutate: (items: CanvasObjectItem[], index: number) => CanvasObjectItem[],
        coalesceKey?: string
      ) => {
        const { selectedInstanceId: id, activeView: view, template: tpl, onMutateItems } =
          latestPropsRef.current;
        if (!id) return;
        onMutateItems(
          view,
          tpl.id,
          (items) => {
            const index = items.findIndex((i) => i.instanceId === id);
            return index < 0 ? items : mutate(items, index);
          },
          coalesceKey && `${coalesceKey}:${id}`
        );
      };

      const swapLayer = (step: 1 | -1) =>
        mutateSelected((items, index) => {
          const target = index + step;
          if (target < 0 || target >= items.length) return items;
          const next = [...items];
          [next[index], next[target]] = [next[target], next[index]];
          return next;
        });

      return {
        addMotifAtCenter: (motifId) => addMotif(motifId),
        updateSelectedAngle: (angleDeg) => setAngle(() => angleDeg),
        rotateSelectedBy: (deltaDeg) => setAngle((current) => current + deltaDeg),
        updateSelectedScaleFactor: (factor) =>
          applyToActive((obj) => {
            obj.set({
              scaleX: Math.max(0.12, Math.min(4.5, obj.scaleX * factor)),
              scaleY: Math.max(0.12, Math.min(4.5, obj.scaleY * factor)),
            });
          }),

        toggleSelectedFlipX: () => {
          const active = getActive();
          if (!active) return;
          const { constraints, nama } = active.motifDef;
          if (!constraints.allowFlipHorizontal && constraints.enforcementLevel === "strict") {
            latestPropsRef.current.onToast(
              `Aturan Pakem: ${nama} tidak diizinkan dicerminkan secara horizontal.`,
              "error"
            );
            return;
          }
          applyToActive((obj) => obj.set("flipX", !obj.flipX));
        },

        toggleSelectedFlipY: () => {
          const active = getActive();
          if (!active) return;
          const { constraints } = active.motifDef;
          if (!constraints.allowFlipVertical && constraints.enforcementLevel === "strict") {
            latestPropsRef.current.onToast(
              constraints.peringatanPelanggaran?.flipVertical ?? constraints.pakemMessage,
              "error"
            );
            return;
          }
          applyToActive((obj) => obj.set("flipY", !obj.flipY));
        },

        updateSelectedRoleColor: (role, hex) =>
          mutateSelected(
            (items, index) =>
              items.map((item, i) =>
                i === index ? { ...item, roleColors: { ...item.roleColors, [role]: hex } } : item
              ),
            `color-${role}`
          ),

        resetSelectedColors: () => {
          const active = getActive();
          if (!active) return;
          mutateSelected((items, index) =>
            items.map((item, i) =>
              i === index ? { ...item, roleColors: { ...active.motifDef.default_colors } } : item
            )
          );
          latestPropsRef.current.onToast(
            `Warna motif ${active.motifDef.nama} dikembalikan ke palet Lime Ba bawaan.`,
            "info"
          );
        },

        bringSelectedForward: () => swapLayer(1),
        sendSelectedBackward: () => swapLayer(-1),

        duplicateSelected: () => {
          const active = getActive();
          if (!active) return;
          const { obj: source, motifDef } = active;
          const instanceId = createInstanceId();
          const copy = createMotifObject(
            { bitmap: source.bitmap, width: source.width, height: source.height },
            { ...source.state, instanceId },
            motifDef
          );
          copy.set({ ...source.captureTransform(), left: source.left + 22, top: source.top + 22 });
          evaluatePlacement(copy, false);
          const item = toItem(copy, motifDef.nama);
          mutateSelected((items, index) => [...items, { ...item, roleColors: items[index].roleColors }]);
          latestPropsRef.current.onSelectInstance(instanceId);
        },

        deleteSelected: () => {
          mutateSelected((items, index) => items.filter((_, i) => i !== index));
          latestPropsRef.current.onSelectInstance(null);
        },

        resetViewportZoom: fitCanvasToContainer,
      };
    }, [addMotif, commitObject, createMotifObject, evaluatePlacement, fitCanvasToContainer]);

    const handleAdjustZoom = (delta: number) => {
      const canvas = fabricCanvasRef.current;
      if (!canvas) return;
      const center = new Point(canvas.getWidth() / 2, canvas.getHeight() / 2);
      zoomAt(canvas, center, canvas.getZoom() + delta);
      setZoomPercent(Math.round(canvas.getZoom() * 100));
    };

    const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
      if (e.dataTransfer.types.includes("application/x-bintik-motif")) {
        e.preventDefault();
        e.dataTransfer.dropEffect = "copy";
        if (!isDragOver) setIsDragOver(true);
      }
    };

    const handleDragLeave = () => {
      if (isDragOver) setIsDragOver(false);
    };

    const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      setIsDragOver(false);
      const motifId = e.dataTransfer.getData("application/x-bintik-motif");
      if (!motifId) return;

      const canvas = fabricCanvasRef.current;
      if (!canvas) return;
      const rect = canvas.getElement().getBoundingClientRect();
      const vpPoint = new Point(e.clientX - rect.left, e.clientY - rect.top);
      const scenePoint = util.transformPoint(
        vpPoint,
        util.invertTransform(canvas.viewportTransform)
      );
      await addMotif(motifId, { x: scenePoint.x, y: scenePoint.y });
    };

    return (
      <div
        ref={containerRef}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`relative flex-1 overflow-hidden bg-[#F3F4F6] transition-colors duration-150 ${
          isDragOver ? "ring-2 ring-inset ring-[#18181B]" : ""
        }`}
      >
        {/* Host DOM eksklusif Fabric.js agar terisolasi dari overlay HUD React */}
        <div className="absolute inset-0">
          <canvas ref={canvasElRef} />
        </div>

        {previewFailed && (
          <button
            type="button"
            onClick={() => {
              if (fabricCanvasRef.current) setRetry((n) => n + 1);
              else window.location.reload();
            }}
            className="absolute inset-x-4 top-14 z-10 rounded bg-white p-3 text-sm shadow"
          >
            Pratinjau gagal dimuat. Ketuk untuk mencoba lagi.
          </button>
        )}

        {/* Lencana Sisi Aktif & Kalibrasi di Pojok Kiri Atas */}
        <div className="pointer-events-none absolute left-3 top-3 hidden flex-wrap items-center gap-1.5 lg:flex">
          <span className="rounded border border-[#E4E4E7] bg-[#FFFFFF]/95 px-2.5 py-1 text-xs font-semibold text-[#18181B] shadow-xs">
            {activeView === "tampak_depan" ? "Tampak Depan" : "Tampak Belakang"}
          </span>
          <span className="rounded border border-[#E4E4E7] bg-[#FFFFFF]/95 px-2 py-1 font-mono text-[11px] text-[#52525B] shadow-xs">
            Skala {template.calibrasi_kanvas.pxPerCm} px/cm
          </span>
        </div>

        {/* Petunjuk Singkat Saat Kanvas Sisi Aktif Masih Kosong */}
        {itemsForActiveView.length === 0 && !hideControls && (
          <div className="pointer-events-none absolute bottom-[68px] left-3 right-3 mx-auto max-w-xs text-center lg:bottom-3 lg:right-auto lg:mx-0 lg:text-left rounded-md border border-[#E4E4E7] bg-[#FFFFFF]/95 px-3 py-2 text-xs text-[#52525B] shadow-xs">
            <span className="lg:hidden">Ketuk <strong>Motif</strong> untuk mulai mendesain. Cubit dua jari untuk memperbesar.</span>
            <span className="hidden lg:inline">Klik atau seret motif dari panel kiri ke pola ini untuk memulai desain Benang Bintik.</span>
          </div>
        )}

        {/* Kontrol Geser & Zoom di Pojok Kanan Bawah */}
        <div
          role="group"
          aria-label="Kontrol geser dan perbesaran kanvas"
          className={`absolute bottom-2 right-2 lg:bottom-3 lg:right-3 ${hideControls ? "hidden" : "flex"} items-center gap-1 rounded-md border border-[#E4E4E7] bg-[#FFFFFF] p-1 shadow-xs`}
        >
          <button
            type="button"
            onClick={() => setIsPanMode((prev) => !prev)}
            aria-label="Mode geser kanvas"
            aria-pressed={isPanMode}
            title="Geser kanvas (Tahan Spasi atau seret area kosong)"
            className={`inline-flex h-11 w-11 items-center lg:h-7 lg:w-7 justify-center rounded transition-colors ${
              isPanMode
                ? "bg-[#18181B] text-[#FAFAFA]"
                : "text-[#18181B] hover:bg-[#F3F4F6]"
            }`}
          >
            <Hand className="h-5 w-5 lg:h-3.5 lg:w-3.5" aria-hidden="true" />
          </button>
          <span className="h-4 w-px bg-[#E4E4E7]" aria-hidden="true" />
          <button
            type="button"
            onClick={() => handleAdjustZoom(-0.15)}
            aria-label="Perkecil kanvas"
            className="inline-flex h-11 w-11 items-center lg:h-7 lg:w-7 justify-center rounded text-[#18181B] hover:bg-[#F3F4F6]"
          >
            <ZoomOut className="h-5 w-5 lg:h-3.5 lg:w-3.5" aria-hidden="true" />
          </button>
          <span className="min-w-[44px] text-center font-mono text-[11px] font-medium text-[#18181B]">
            {zoomPercent}%
          </span>
          <button
            type="button"
            onClick={() => handleAdjustZoom(0.15)}
            aria-label="Perbesar kanvas"
            className="inline-flex h-11 w-11 items-center lg:h-7 lg:w-7 justify-center rounded text-[#18181B] hover:bg-[#F3F4F6]"
          >
            <ZoomIn className="h-5 w-5 lg:h-3.5 lg:w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={fitCanvasToContainer}
            aria-label="Sesuaikan ukuran kanvas ke layar"
            title="Pas ke layar"
            className="inline-flex h-11 w-11 items-center lg:h-7 lg:w-7 justify-center rounded text-[#18181B] hover:bg-[#F3F4F6]"
          >
            <Maximize2 className="h-5 w-5 lg:h-3.5 lg:w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    );
  }
);
