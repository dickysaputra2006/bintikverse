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
import {
  Canvas,
  FabricImage,
  FabricObject,
  FabricText,
  Path,
  Point,
  Rect,
  StaticCanvas,
  util,
} from "fabric";
import { Hand, Maximize2, ZoomIn, ZoomOut } from "lucide-react";
import type {
  BatikFillLayersConfig,
  CanvasObjectItem,
  ColorRole,
  ColorRoleMap,
  GarmentTemplate,
  MotifItem,
  PakemZoneDef,
  PlacementZoneBox,
  ViewSide,
} from "@/types/bintik";
import type { BlueprintDialogSnapshots } from "@/components/BlueprintExportDialog";
import { buildFillUnderlayForSide } from "@/lib/batikFillEngine";
import {
  clampRotationForMotif,
  normalizeAngleDeg,
  validateMotifPlacement,
} from "@/lib/pakemEngine";
import {
  recolorMotifSvg,
  splitAndRecolorTemplateSvg,
  svgToDataUrl,
} from "@/lib/svgTintService";

interface ValidTransformSnapshot {
  left: number;
  top: number;
  scaleX: number;
  scaleY: number;
  angle: number;
  flipX: boolean;
  flipY: boolean;
}

interface FabricMotifMeta {
  instanceId: string;
  motifId: string;
  roleColors: ColorRoleMap;
  lastValidTransform: ValidTransformSnapshot;
  validationStatus: "ok" | "advisory" | "violation";
  validationMessages: string[];
  detectedZones: PlacementZoneBox[];
  primaryZoneLabel: string;
}

export interface DesignCanvasHandle {
  addMotifAtCenter: (motifId: string) => Promise<void>;
  addMotifAtClientPoint: (motifId: string, clientX: number, clientY: number) => Promise<void>;
  updateSelectedAngle: (angleDeg: number) => void;
  updateSelectedScaleFactor: (factor: number) => void;
  toggleSelectedFlipX: () => void;
  toggleSelectedFlipY: () => void;
  updateSelectedRoleColor: (role: ColorRole, hex: string) => Promise<void>;
  resetSelectedColors: () => Promise<void>;
  bringSelectedForward: () => void;
  sendSelectedBackward: () => void;
  duplicateSelected: () => Promise<void>;
  deleteSelected: () => void;
  focusObjectById: (instanceId: string) => void;
  resetViewportZoom: () => void;
  renderSnapshots: () => Promise<BlueprintDialogSnapshots | null>;
}

interface DesignCanvasProps {
  template: GarmentTemplate;
  activeView: ViewSide;
  baseColorHex: string;
  fillLayersConfig: BatikFillLayersConfig;
  motifs: MotifItem[];
  zoneDict: Record<string, PakemZoneDef>;
  showZoneGuides: boolean;
  itemsForActiveView: CanvasObjectItem[];
  allItems: CanvasObjectItem[];
  selectedInstanceId: string | null;
  validateBeforeAdd?: (motifId: string) => { allowed: boolean; message: string | null };
  onCommitItemsForView: (
    viewSide: ViewSide,
    nextItems: CanvasObjectItem[],
    recordHistory?: boolean
  ) => void;
  onSelectInstance: (instanceId: string | null) => void;
  onToast: (
    message: string,
    severity: "info" | "warning" | "error" | "success"
  ) => void;
  watermarkText: string;
}

const svgTextCache = new Map<string, string>();
const svgPendingCache = new Map<string, Promise<string>>();

async function fetchSvgText(url: string): Promise<string> {
  const hit = svgTextCache.get(url);
  if (hit) return hit;

  const pending = svgPendingCache.get(url);
  if (pending) return pending;

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 12000);
  const p = fetch(url, { signal: controller.signal })
    .then((res) => {
      if (!res.ok) {
        throw new Error(`Gagal memuat SVG (${res.status}): ${url}`);
      }
      return res.text();
    })
    .then((txt) => {
      svgTextCache.set(url, txt);
      svgPendingCache.delete(url);
      return txt;
    })
    .catch((err) => {
      svgPendingCache.delete(url);
      throw err;
    })
    .finally(() => window.clearTimeout(timer));

  svgPendingCache.set(url, p);
  return p;
}

// Pertahankan detail SVG pada ekspor. Pada layar sentuh, simpan satu bitmap
// latar supaya Fabric tidak menggambar ulang ribuan titik untuk setiap gerakan.
function compactPreview() {
  return window.matchMedia("(max-width: 1023px), (pointer: coarse)").matches;
}

async function previewBackground(svg: string, rasterize: boolean, signal: AbortSignal) {
  if (!rasterize) return FabricImage.fromURL(svgToDataUrl(svg), { signal });
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  try {
    const image = await util.loadImage(url, { signal });
    const bitmap = document.createElement("canvas");
    bitmap.width = image.naturalWidth;
    bitmap.height = image.naturalHeight;
    const ctx = bitmap.getContext("2d");
    if (!ctx) throw new Error("Kanvas pratinjau tidak tersedia");
    ctx.drawImage(image, 0, 0);
    return new FabricImage(bitmap);
  } finally {
    URL.revokeObjectURL(url);
  }
}

function createInstanceId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `motif-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function captureTransform(obj: FabricObject): ValidTransformSnapshot {
  return {
    left: obj.left ?? 0,
    top: obj.top ?? 0,
    scaleX: obj.scaleX ?? 1,
    scaleY: obj.scaleY ?? 1,
    angle: obj.angle ?? 0,
    flipX: Boolean(obj.flipX),
    flipY: Boolean(obj.flipY),
  };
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
  function DesignCanvas(
    {
      template,
      activeView,
      baseColorHex,
      fillLayersConfig,
      motifs,
      zoneDict,
      showZoneGuides,
      itemsForActiveView,
      allItems,
      selectedInstanceId,
      validateBeforeAdd,
      onCommitItemsForView,
      onSelectInstance,
      onToast,
      watermarkText,
    },
    ref
  ) {
    const containerRef = useRef<HTMLDivElement>(null);
    const fabricHostRef = useRef<HTMLDivElement>(null);
    const canvasElRef = useRef<HTMLCanvasElement>(null);

    const fabricCanvasRef = useRef<Canvas | null>(null);
    const metaMapRef = useRef<WeakMap<FabricObject, FabricMotifMeta>>(new WeakMap());
    const zoneGuideObjectsRef = useRef<FabricObject[]>([]);
    const clipPathDRef = useRef<string | null>(null);

    const prevFittedTemplateIdRef = useRef<string | null>(null);
    const objectsTokenRef = useRef(0);
    const lastEmittedItemsRef = useRef<CanvasObjectItem[] | null>(null);
    const lastRenderedContextRef = useRef<{ view: ViewSide; templateId: string } | null>(
      null
    );
    const lastRotateWarnAtRef = useRef(0);

    // Simpan ref terbaru props untuk callback Fabric event listener agar tidak stale
    const latestPropsRef = useRef({
      template,
      activeView,
      baseColorHex,
      fillLayersConfig,
      motifs,
      zoneDict,
      showZoneGuides,
      itemsForActiveView,
      allItems,
      selectedInstanceId,
      validateBeforeAdd,
      onCommitItemsForView,
      onSelectInstance,
      onToast,
      watermarkText,
    });

    useEffect(() => {
      latestPropsRef.current = {
        template,
        activeView,
        baseColorHex,
        fillLayersConfig,
        motifs,
        zoneDict,
        showZoneGuides,
        itemsForActiveView,
        allItems,
        selectedInstanceId,
        validateBeforeAdd,
        onCommitItemsForView,
        onSelectInstance,
        onToast,
        watermarkText,
      };
    });

    const [showTexture, setShowTexture] = useState(false);
    const [previewFailed, setPreviewFailed] = useState(false);
    const [retry, setRetry] = useState(0);

    // Muat pola dasar segera. Di HP, siapkan isian saat mendekati kanvas.
    useEffect(() => {
      const container = containerRef.current;
      if (!container) return;
      if (!compactPreview() || !("IntersectionObserver" in window)) {
        const frame = requestAnimationFrame(() => setShowTexture(true));
        return () => cancelAnimationFrame(frame);
      }
      const observer = new IntersectionObserver(([entry]) => {
        if (entry.isIntersecting) {
          observer.disconnect();
          setShowTexture(true);
        }
      }, { rootMargin: "240px 0px" });
      observer.observe(container);
      return () => observer.disconnect();
    }, []);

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
      canvas.allowTouchScrolling = !activePan;
      canvas.upperCanvasEl.style.touchAction = activePan ? "none" : "pan-y pinch-zoom";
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

    const getMotifFabricObjects = useCallback((canvas: Canvas): FabricImage[] => {
      return canvas
        .getObjects()
        .filter((obj) => metaMapRef.current.has(obj)) as FabricImage[];
    }, []);

    const serializeCanvasItems = useCallback(
      (canvas: Canvas, viewSide: ViewSide): CanvasObjectItem[] => {
        const { motifs: motifList } = latestPropsRef.current;
        const motifById = new Map(motifList.map((m) => [m.id, m]));

        return getMotifFabricObjects(canvas).map((obj) => {
          const meta = metaMapRef.current.get(obj)!;
          const bbox = obj.getBoundingRect();
          const motifDef = motifById.get(meta.motifId);
          return {
            instanceId: meta.instanceId,
            motifId: meta.motifId,
            motifName: motifDef?.nama ?? meta.motifId,
            viewSide,
            leftPx: Math.round(bbox.left * 10) / 10,
            topPx: Math.round(bbox.top * 10) / 10,
            widthPx: Math.round(bbox.width * 10) / 10,
            heightPx: Math.round(bbox.height * 10) / 10,
            centerXPx: Math.round((obj.left ?? 0) * 100) / 100,
            centerYPx: Math.round((obj.top ?? 0) * 100) / 100,
            scaleX: Math.round((obj.scaleX ?? 1) * 10000) / 10000,
            scaleY: Math.round((obj.scaleY ?? 1) * 10000) / 10000,
            angleDeg: normalizeAngleDeg(obj.angle ?? 0),
            flipX: Boolean(obj.flipX),
            flipY: Boolean(obj.flipY),
            roleColors: { ...meta.roleColors },
            detectedZones: meta.detectedZones,
            primaryZoneLabel: meta.primaryZoneLabel,
            validationStatus: meta.validationStatus,
            validationMessages: meta.validationMessages,
          };
        });
      },
      [getMotifFabricObjects]
    );

    const commitFromCanvas = useCallback(
      (recordHistory = true) => {
        const canvas = fabricCanvasRef.current;
        if (!canvas) return;
        const {
          activeView: view,
          template: tpl,
          onCommitItemsForView: onCommit,
        } = latestPropsRef.current;
        const nextItems = serializeCanvasItems(canvas, view);
        lastEmittedItemsRef.current = nextItems;
        lastRenderedContextRef.current = { view, templateId: tpl.id };
        onCommit(view, nextItems, recordHistory);
      },
      [serializeCanvasItems]
    );

    const fitCanvasToContainer = useCallback(() => {
      const canvas = fabricCanvasRef.current;
      const container = containerRef.current;
      if (!canvas || !container) return;

      const wrapW = container.clientWidth;
      const wrapH = container.clientHeight;
      if (!wrapW || !wrapH) return;
      const { calibrasi_kanvas } = latestPropsRef.current.template;
      const tplW = calibrasi_kanvas.widthPx || 900;
      const tplH = calibrasi_kanvas.heightPx || 740;

      if (wrapW !== canvas.width || wrapH !== canvas.height) {
        canvas.setDimensions({ width: wrapW, height: wrapH });
      }

      const pad = 28;
      const scale = Math.max(
        0.25,
        Math.min((wrapW - pad * 2) / tplW, (wrapH - pad * 2) / tplH)
      );
      const offsetX = (wrapW - tplW * scale) / 2;
      const offsetY = (wrapH - tplH * scale) / 2;

      canvas.setViewportTransform([scale, 0, 0, scale, offsetX, offsetY]);
      canvas.requestRenderAll();
      setZoomPercent(Math.round(scale * 100));
    }, []);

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

        const { template: tpl, activeView: view } = latestPropsRef.current;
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
            selectable: false,
            evented: false,
            excludeFromExport: true,
          });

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

          added.push(rect, text);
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

    const applyObjectPakemEvaluation = useCallback(
      (obj: FabricObject, isDraggingOrDrop: boolean): boolean => {
        const meta = metaMapRef.current.get(obj);
        if (!meta) return true;

        const {
          motifs: motifList,
          template: tpl,
          activeView: view,
          zoneDict: zonesInfo,
          onToast: toast,
        } = latestPropsRef.current;

        const motifDef = motifList.find((m) => m.id === meta.motifId);
        if (!motifDef) return true;

        // Paksa pembatasan rotasi bila motif strict & dilarang terbalik
        const clamped = clampRotationForMotif(obj.angle ?? 0, motifDef);
        if (clamped.wasClamped) {
          obj.set("angle", clamped.angleDeg);
          obj.setCoords();
        }

        // Paksa lepas flipY jika dilarang keras
        if (
          obj.flipY &&
          !motifDef.constraints.allowFlipVertical &&
          motifDef.constraints.enforcementLevel === "strict"
        ) {
          obj.set("flipY", false);
          obj.setCoords();
          toast(
            motifDef.constraints.peringatanPelanggaran?.flipVertical ??
              motifDef.constraints.pakemMessage,
            "error"
          );
        }

        const placementZones = tpl.tampilan[view].placementZones;
        const result = validateMotifPlacement(
          motifDef,
          obj.angle ?? 0,
          Boolean(obj.flipY),
          obj.getBoundingRect(),
          placementZones,
          zonesInfo
        );

        if (
          isDraggingOrDrop &&
          result.severity === "violation" &&
          result.violationTypes.includes("zona") &&
          motifDef.constraints.enforcementLevel === "strict"
        ) {
          // Kembalikan ke posisi sah terakhir (snap-back)
          const prev = meta.lastValidTransform;
          obj.set({
            left: prev.left,
            top: prev.top,
            scaleX: prev.scaleX,
            scaleY: prev.scaleY,
            angle: prev.angle,
            flipX: prev.flipX,
            flipY: prev.flipY,
          });
          obj.setCoords();
          toast(
            result.messages[0] ??
              `Penempatan ${motifDef.nama} ditolak oleh aturan pakem ketat.`,
            "error"
          );
          return false;
        }

        meta.validationStatus = result.severity;
        meta.validationMessages = result.messages;
        meta.detectedZones = result.detectedZones;
        meta.primaryZoneLabel = result.primaryZone?.label ?? "Area Bebas Pola";
        meta.lastValidTransform = captureTransform(obj);

        if (result.severity === "advisory" && result.messages.length > 0 && isDraggingOrDrop) {
          toast(result.messages[0], "warning");
        } else if (clamped.wasClamped && clamped.warningMessage && isDraggingOrDrop) {
          toast(clamped.warningMessage, "warning");
        }

        return true;
      },
      []
    );

    const mountFabricMotifFromSpec = useCallback(
      async (
        canvas: Canvas,
        motif: MotifItem,
        spec: {
          instanceId: string;
          centerX: number;
          centerY: number;
          scaleX?: number;
          scaleY?: number;
          targetWidthPx?: number;
          angleDeg: number;
          flipX: boolean;
          flipY: boolean;
          roleColors: ColorRoleMap;
        }
      ): Promise<FabricImage> => {
        const rawSvg = await fetchSvgText(motif.svg_path);
        const tintedSvg = recolorMotifSvg(rawSvg, spec.roleColors);
        const img = await FabricImage.fromURL(svgToDataUrl(tintedSvg));

        const isStrict = motif.constraints.enforcementLevel === "strict";
        const lockRot = !motif.constraints.allowRotation && isStrict;

        img.set({
          originX: "center",
          originY: "center",
          left: spec.centerX,
          top: spec.centerY,
          angle: spec.angleDeg,
          flipX: spec.flipX,
          flipY: spec.flipY,
          lockRotation: lockRot,
          lockScalingFlip: true,
          transparentCorners: false,
          cornerStyle: "circle",
          cornerColor: "#18181B",
          cornerStrokeColor: "#FAFAFA",
          cornerSize: 10,
          borderColor: "#18181B",
          borderScaleFactor: 1.5,
          padding: 4,
          centeredRotation: true,
        });

        if (typeof spec.scaleX === "number" && typeof spec.scaleY === "number") {
          img.set({ scaleX: spec.scaleX, scaleY: spec.scaleY });
        } else if (spec.targetWidthPx) {
          img.scaleToWidth(spec.targetWidthPx);
        }

        if (lockRot) {
          img.setControlVisible("mtr", false);
        }

        if (clipPathDRef.current) {
          img.clipPath = new Path(clipPathDRef.current, {
            absolutePositioned: true,
          });
        }

        img.setCoords();

        const zones = latestPropsRef.current.template.tampilan[latestPropsRef.current.activeView]
          .placementZones;
        const validation = validateMotifPlacement(
          motif,
          img.angle ?? 0,
          Boolean(img.flipY),
          img.getBoundingRect(),
          zones,
          latestPropsRef.current.zoneDict
        );

        metaMapRef.current.set(img, {
          instanceId: spec.instanceId,
          motifId: motif.id,
          roleColors: { ...spec.roleColors },
          lastValidTransform: captureTransform(img),
          validationStatus: validation.severity,
          validationMessages: validation.messages,
          detectedZones: validation.detectedZones,
          primaryZoneLabel: validation.primaryZone?.label ?? "Area Bebas Pola",
        });

        return img;
      },
      []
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
        fabricCanvas = new Canvas(canvasEl, {
          allowTouchScrolling: true,
          enableRetinaScaling: !compactPreview(),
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

      const syncSelectionHighlight = (selectedObj: FabricObject | undefined) => {
        const meta = selectedObj ? metaMapRef.current.get(selectedObj) : undefined;
        const {
          onSelectInstance: selectCb,
          motifs: motifList,
          showZoneGuides: guidesOn,
        } = latestPropsRef.current;
        selectCb(meta ? meta.instanceId : null);
        const activeMotif = meta
          ? motifList.find((m) => m.id === meta.motifId) ?? null
          : null;
        renderZoneGuidesOverlay(fabricCanvas, activeMotif, guidesOn);
      };

      fabricCanvas.on("selection:created", (e) => {
        syncSelectionHighlight(e.selected?.[0]);
      });

      fabricCanvas.on("selection:updated", (e) => {
        syncSelectionHighlight(e.selected?.[0]);
      });

      fabricCanvas.on("selection:cleared", () => {
        syncSelectionHighlight(undefined);
      });

      fabricCanvas.on("object:rotating", (e) => {
        const obj = e.target;
        const meta = metaMapRef.current.get(obj);
        if (!meta) return;
        const motifDef = latestPropsRef.current.motifs.find(
          (m) => m.id === meta.motifId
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
        if (!obj || !metaMapRef.current.has(obj)) return;
        applyObjectPakemEvaluation(obj, true);
        fabricCanvas.requestRenderAll();
        commitFromCanvas(true);
      });

      fabricCanvas.on("mouse:down", (opt) => {
        const evt = opt.e as MouseEvent | TouchEvent;
        const isMiddleOrAlt =
          "button" in evt && (evt.button === 1 || evt.altKey);
        const wantsPan =
          isPanModeRef.current ||
          isSpacePressedRef.current ||
          isMiddleOrAlt ||
          (!opt.target && !("touches" in evt));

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
        if (!evt.ctrlKey && window.matchMedia("(max-width: 1023px)").matches) return;
        evt.preventDefault();
        evt.stopPropagation();

        let zoom = fabricCanvas.getZoom();
        zoom *= 0.999 ** evt.deltaY;
        zoom = Math.max(0.25, Math.min(2.6, zoom));
        fabricCanvas.zoomToPoint(opt.viewportPoint, zoom);
        clampViewportPan(fabricCanvas);
        fabricCanvas.setViewportTransform(fabricCanvas.viewportTransform);
        fabricCanvas.requestRenderAll();
        setZoomPercent(Math.round(zoom * 100));
      });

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
            fitCanvasToContainer();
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
        lastRenderedContextRef.current = null;
        fabricCanvas.dispose();
        fabricCanvasRef.current = null;
      };
    }, [
      applyObjectPakemEvaluation,
      clampViewportPan,
      commitFromCanvas,
      fitCanvasToContainer,
      renderZoneGuidesOverlay,
      syncPanCursor,
    ]);

    // ==============================================
    // SINKRONISASI TEMPLAT KAIN, WARNA DASAR & CLIP
    // ==============================================
    useEffect(() => {
      const canvas = fabricCanvasRef.current;
      if (!canvas) return;

      let cancelled = false;
      const controller = new AbortController();
      const { signal } = controller;
      const timer = window.setTimeout(() => controller.abort(), 16000);
      const viewConfig = template.tampilan[activeView];

      (async () => {
        try {
          const rawSvg = await fetchSvgText(viewConfig.svg_path);
          if (cancelled) return;

          const fillUnderlaySvg = showTexture
            ? buildFillUnderlayForSide({
                template,
                side: activeView,
                baseColorHex,
                fillLayersConfig,
                sideItems: itemsForActiveView,
                motifs,
              })
            : null;
          const layers = splitAndRecolorTemplateSvg(
            rawSvg,
            baseColorHex,
            fillUnderlaySvg
          );
          clipPathDRef.current = layers.clipPathD;

          const [bgImg, ovImg] = await Promise.all([
            previewBackground(layers.fabricBaseSvgString, compactPreview() && !!fillUnderlaySvg, signal),
            FabricImage.fromURL(svgToDataUrl(layers.detailsSvgString), { signal }),
          ]);
          if (cancelled) return;

          bgImg.set({
            originX: "left",
            originY: "top",
            left: 0,
            top: 0,
            selectable: false,
            evented: false,
          });
          ovImg.set({
            originX: "left",
            originY: "top",
            left: 0,
            top: 0,
            selectable: false,
            evented: false,
          });

          canvas.backgroundImage?.dispose();
          canvas.overlayImage?.dispose();
          canvas.backgroundImage = bgImg;
          canvas.overlayImage = ovImg;

          // Perbarui clipPath pada motif aktif agar selalu tepat mengikuti pola
          getMotifFabricObjects(canvas).forEach((mObj) => {
            mObj.clipPath = layers.clipPathD
              ? new Path(layers.clipPathD, { absolutePositioned: true })
              : undefined;
            mObj.dirty = true;
          });

          if (prevFittedTemplateIdRef.current !== template.id) {
            prevFittedTemplateIdRef.current = template.id;
            fitCanvasToContainer();
          } else {
            canvas.requestRenderAll();
          }
          setPreviewFailed(false);
          markStudioReady();
        } catch {
          if (cancelled) return;
          markStudioReady();
          setPreviewFailed(true);
        } finally {
          window.clearTimeout(timer);
        }
      })();
      return () => {
        cancelled = true;
        window.clearTimeout(timer);
        controller.abort();
      };
    }, [
      showTexture,
      retry,
      activeView,
      baseColorHex,
      fillLayersConfig,
      fitCanvasToContainer,
      getMotifFabricObjects,
      itemsForActiveView,
      motifs,
      template,
    ]);

    // ==============================================
    // SINKRONISASI PANDUAN ZONA KETIKA TOGGLE / SELEKSI BERUBAH
    // ==============================================
    useEffect(() => {
      const canvas = fabricCanvasRef.current;
      if (!canvas) return;
      const activeObj = canvas.getActiveObject();
      const activeMeta = activeObj ? metaMapRef.current.get(activeObj) : undefined;
      const activeMotif = activeMeta
        ? motifs.find((m) => m.id === activeMeta.motifId) ?? null
        : null;
      renderZoneGuidesOverlay(canvas, activeMotif, showZoneGuides);
    }, [activeView, template, motifs, renderZoneGuidesOverlay, selectedInstanceId, showZoneGuides]);

    // ==============================================
    // REBUILD MOTIF SAAT PINDAH SISI / TEMPLAT / UNDO / REDO
    // ==============================================
    useEffect(() => {
      const canvas = fabricCanvasRef.current;
      if (!canvas) return;

      // Bila pembaruan berasal dari aksi kanvas itu sendiri pada sisi & templat yang sama, hindari muat ulang penuh
      const sameContext =
        lastRenderedContextRef.current?.view === activeView &&
        lastRenderedContextRef.current?.templateId === template.id;
      if (sameContext && lastEmittedItemsRef.current === itemsForActiveView) {
        return;
      }

      lastRenderedContextRef.current = { view: activeView, templateId: template.id };
      lastEmittedItemsRef.current = itemsForActiveView;
      const token = ++objectsTokenRef.current;

      (async () => {
        // Pastikan clipPath sudah tersedia sebelum memuat ulang motif
        if (!clipPathDRef.current) {
          try {
            const rawTpl = await fetchSvgText(template.tampilan[activeView].svg_path);
            const layers = splitAndRecolorTemplateSvg(rawTpl, baseColorHex);
            clipPathDRef.current = layers.clipPathD;
          } catch {
            // abaikan jika templat belum siap
          }
        }
        if (token !== objectsTokenRef.current || fabricCanvasRef.current !== canvas) return;

        // Bersihkan motif lama saja (pertahankan panduan zona)
        const existingMotifs = getMotifFabricObjects(canvas);
        if (existingMotifs.length > 0) {
          canvas.discardActiveObject();
          canvas.remove(...existingMotifs);
        }

        const mounted: FabricImage[] = [];
        for (const item of itemsForActiveView) {
          const motifDef = motifs.find((m) => m.id === item.motifId);
          if (!motifDef) continue;

          const centerX =
            typeof item.centerXPx === "number"
              ? item.centerXPx
              : item.leftPx + item.widthPx / 2;
          const centerY =
            typeof item.centerYPx === "number"
              ? item.centerYPx
              : item.topPx + item.heightPx / 2;

          const fabricObj = await mountFabricMotifFromSpec(canvas, motifDef, {
            instanceId: item.instanceId,
            centerX,
            centerY,
            scaleX: item.scaleX,
            scaleY: item.scaleY,
            targetWidthPx: item.widthPx,
            angleDeg: item.angleDeg,
            flipX: item.flipX,
            flipY: item.flipY,
            roleColors: item.roleColors,
          });
          mounted.push(fabricObj);
        }

        if (token !== objectsTokenRef.current || fabricCanvasRef.current !== canvas) return;

        mounted.forEach((m) => canvas.add(m));

        const targetSelectedId = latestPropsRef.current.selectedInstanceId;
        if (targetSelectedId) {
          const target = mounted.find(
            (m) => metaMapRef.current.get(m)?.instanceId === targetSelectedId
          );
          if (target) {
            canvas.setActiveObject(target);
          }
        }

        canvas.requestRenderAll();
      })();
    }, [
      activeView,
      baseColorHex,
      getMotifFabricObjects,
      itemsForActiveView,
      motifs,
      mountFabricMotifFromSpec,
      template,
    ]);

    // ==============================================
    // AKSI IMPERATIF DARI SIDEBAR & TOOLBAR
    // ==============================================
    const addMotifInternal = useCallback(
      async (motifId: string, scenePoint?: { x: number; y: number }) => {
        const canvas = fabricCanvasRef.current;
        if (!canvas) return;
        const {
          motifs: motifList,
          template: tpl,
          activeView: view,
          zoneDict: zonesInfo,
          validateBeforeAdd: checkBeforeAdd,
          onSelectInstance: selectCb,
          onToast: toast,
        } = latestPropsRef.current;

        const motifDef = motifList.find((m) => m.id === motifId);
        if (!motifDef) return;

        if (checkBeforeAdd) {
          const compat = checkBeforeAdd(motifId);
          if (!compat.allowed) {
            toast(
              compat.message ??
                `${motifDef.nama} tidak dapat digabungkan dengan pakem yang sudah terpasang.`,
              "error"
            );
            return;
          }
        }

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
            const countExisting = getMotifFabricObjects(canvas).length;
            const stagger = (countExisting % 4) * 14 - 14;
            centerX = preferredZone.x + preferredZone.width / 2 + stagger;
            centerY = preferredZone.y + preferredZone.height / 2 + stagger;
            targetWidthPx = Math.max(
              72,
              Math.min(138, Math.min(preferredZone.width, preferredZone.height) * 0.72)
            );
          }
        }

        const instanceId = createInstanceId();
        const img = await mountFabricMotifFromSpec(canvas, motifDef, {
          instanceId,
          centerX,
          centerY,
          targetWidthPx,
          angleDeg: 0,
          flipX: false,
          flipY: false,
          roleColors: { ...motifDef.default_colors },
        });

        // Cek apakah posisi drop manual menabrak zona terlarang pada motif strict
        if (scenePoint && motifDef.constraints.enforcementLevel === "strict") {
          const check = validateMotifPlacement(
            motifDef,
            0,
            false,
            img.getBoundingRect(),
            zones,
            zonesInfo
          );
          if (check.severity === "violation" && check.violationTypes.includes("zona")) {
            toast(
              check.messages[0] ??
                `Penempatan ${motifDef.nama} pada zona tersebut dilarang aturan pakem.`,
              "error"
            );
            return;
          }
        }

        canvas.add(img);
        canvas.setActiveObject(img);
        canvas.requestRenderAll();
        selectCb(instanceId);
        commitFromCanvas(true);

        if (motifDef.constraints.enforcementLevel === "advisory") {
          toast(`${motifDef.nama} ditambahkan. ${motifDef.constraints.pakemMessage}`, "info");
        }
      },
      [commitFromCanvas, getMotifFabricObjects, mountFabricMotifFromSpec]
    );

    const getActiveMotifObject = useCallback((): {
      obj: FabricImage;
      meta: FabricMotifMeta;
      motifDef: MotifItem;
    } | null => {
      const canvas = fabricCanvasRef.current;
      if (!canvas) return null;
      const activeObj = canvas.getActiveObject();
      if (!activeObj || !(activeObj instanceof FabricImage)) return null;
      const meta = metaMapRef.current.get(activeObj);
      if (!meta) return null;
      const motifDef = latestPropsRef.current.motifs.find(
        (m) => m.id === meta.motifId
      );
      if (!motifDef) return null;
      return { obj: activeObj, meta, motifDef };
    }, []);

    useImperativeHandle(
      ref,
      () => ({
        addMotifAtCenter: async (motifId) => {
          await addMotifInternal(motifId);
        },

        addMotifAtClientPoint: async (motifId, clientX, clientY) => {
          const canvas = fabricCanvasRef.current;
          const container = containerRef.current;
          if (!canvas || !container) return;
          const rect = canvas.getElement().getBoundingClientRect();
          const vpPoint = new Point(clientX - rect.left, clientY - rect.top);
          const scenePoint = util.transformPoint(
            vpPoint,
            util.invertTransform(canvas.viewportTransform)
          );
          await addMotifInternal(motifId, { x: scenePoint.x, y: scenePoint.y });
        },

        updateSelectedAngle: (angleDeg) => {
          const canvas = fabricCanvasRef.current;
          const active = getActiveMotifObject();
          if (!canvas || !active) return;

          const clamped = clampRotationForMotif(angleDeg, active.motifDef);
          active.obj.set("angle", clamped.angleDeg);
          active.obj.setCoords();
          applyObjectPakemEvaluation(active.obj, false);
          if (clamped.wasClamped && clamped.warningMessage) {
            latestPropsRef.current.onToast(clamped.warningMessage, "warning");
          }
          canvas.requestRenderAll();
          commitFromCanvas(true);
        },

        updateSelectedScaleFactor: (factor) => {
          const canvas = fabricCanvasRef.current;
          const active = getActiveMotifObject();
          if (!canvas || !active) return;

          const nextScaleX = Math.max(0.12, Math.min(4.5, (active.obj.scaleX ?? 1) * factor));
          const nextScaleY = Math.max(0.12, Math.min(4.5, (active.obj.scaleY ?? 1) * factor));
          active.obj.set({ scaleX: nextScaleX, scaleY: nextScaleY });
          active.obj.setCoords();
          applyObjectPakemEvaluation(active.obj, false);
          canvas.requestRenderAll();
          commitFromCanvas(true);
        },

        toggleSelectedFlipX: () => {
          const canvas = fabricCanvasRef.current;
          const active = getActiveMotifObject();
          if (!canvas || !active) return;

          if (
            !active.motifDef.constraints.allowFlipHorizontal &&
            active.motifDef.constraints.enforcementLevel === "strict"
          ) {
            latestPropsRef.current.onToast(
              `Aturan Pakem: ${active.motifDef.nama} tidak diizinkan dicerminkan secara horizontal.`,
              "error"
            );
            return;
          }

          active.obj.set("flipX", !active.obj.flipX);
          active.obj.setCoords();
          applyObjectPakemEvaluation(active.obj, false);
          canvas.requestRenderAll();
          commitFromCanvas(true);
        },

        toggleSelectedFlipY: () => {
          const canvas = fabricCanvasRef.current;
          const active = getActiveMotifObject();
          if (!canvas || !active) return;

          if (
            !active.motifDef.constraints.allowFlipVertical &&
            active.motifDef.constraints.enforcementLevel === "strict"
          ) {
            latestPropsRef.current.onToast(
              active.motifDef.constraints.peringatanPelanggaran?.flipVertical ??
                active.motifDef.constraints.pakemMessage,
              "error"
            );
            return;
          }

          active.obj.set("flipY", !active.obj.flipY);
          active.obj.setCoords();
          applyObjectPakemEvaluation(active.obj, false);
          canvas.requestRenderAll();
          commitFromCanvas(true);
        },

        updateSelectedRoleColor: async (role, hex) => {
          const canvas = fabricCanvasRef.current;
          const active = getActiveMotifObject();
          if (!canvas || !active) return;

          const nextColors: ColorRoleMap = {
            ...active.meta.roleColors,
            [role]: hex,
          };
          active.meta.roleColors = nextColors;

          const rawSvg = await fetchSvgText(active.motifDef.svg_path);
          const tintedSvg = recolorMotifSvg(rawSvg, nextColors);
          await active.obj.setSrc(svgToDataUrl(tintedSvg));
          active.obj.setCoords();
          canvas.requestRenderAll();
          commitFromCanvas(true);
        },

        resetSelectedColors: async () => {
          const canvas = fabricCanvasRef.current;
          const active = getActiveMotifObject();
          if (!canvas || !active) return;

          const defaults: ColorRoleMap = { ...active.motifDef.default_colors };
          active.meta.roleColors = defaults;

          const rawSvg = await fetchSvgText(active.motifDef.svg_path);
          const tintedSvg = recolorMotifSvg(rawSvg, defaults);
          await active.obj.setSrc(svgToDataUrl(tintedSvg));
          active.obj.setCoords();
          canvas.requestRenderAll();
          commitFromCanvas(true);
          latestPropsRef.current.onToast(
            `Warna motif ${active.motifDef.nama} dikembalikan ke palet Lime Ba bawaan.`,
            "info"
          );
        },

        bringSelectedForward: () => {
          const canvas = fabricCanvasRef.current;
          const active = getActiveMotifObject();
          if (!canvas || !active) return;
          canvas.bringObjectForward(active.obj);
          canvas.requestRenderAll();
          commitFromCanvas(true);
        },

        sendSelectedBackward: () => {
          const canvas = fabricCanvasRef.current;
          const active = getActiveMotifObject();
          if (!canvas || !active) return;
          const guideCount = zoneGuideObjectsRef.current.length;
          const currentIdx = canvas.getObjects().indexOf(active.obj);
          if (currentIdx <= guideCount) return;
          canvas.sendObjectBackwards(active.obj);
          canvas.requestRenderAll();
          commitFromCanvas(true);
        },

        duplicateSelected: async () => {
          const canvas = fabricCanvasRef.current;
          const active = getActiveMotifObject();
          if (!canvas || !active) return;

          const instanceId = createInstanceId();
          const clone = await mountFabricMotifFromSpec(canvas, active.motifDef, {
            instanceId,
            centerX: (active.obj.left ?? 0) + 22,
            centerY: (active.obj.top ?? 0) + 22,
            scaleX: active.obj.scaleX ?? 1,
            scaleY: active.obj.scaleY ?? 1,
            angleDeg: active.obj.angle ?? 0,
            flipX: Boolean(active.obj.flipX),
            flipY: Boolean(active.obj.flipY),
            roleColors: { ...active.meta.roleColors },
          });
          canvas.add(clone);
          canvas.setActiveObject(clone);
          canvas.requestRenderAll();
          latestPropsRef.current.onSelectInstance(instanceId);
          commitFromCanvas(true);
        },

        deleteSelected: () => {
          const canvas = fabricCanvasRef.current;
          const active = getActiveMotifObject();
          if (!canvas || !active) return;
          canvas.discardActiveObject();
          canvas.remove(active.obj);
          canvas.requestRenderAll();
          latestPropsRef.current.onSelectInstance(null);
          commitFromCanvas(true);
        },

        focusObjectById: (instanceId) => {
          const canvas = fabricCanvasRef.current;
          if (!canvas) return;
          const match = getMotifFabricObjects(canvas).find(
            (o) => metaMapRef.current.get(o)?.instanceId === instanceId
          );
          if (match) {
            canvas.setActiveObject(match);
            canvas.requestRenderAll();
            latestPropsRef.current.onSelectInstance(instanceId);
          }
        },

        resetViewportZoom: () => {
          fitCanvasToContainer();
        },

        renderSnapshots: async () => {
          const {
            template: tpl,
            baseColorHex: clothHex,
            fillLayersConfig: fillConfig,
            motifs: motifList,
            allItems: itemsSnapshot,
            watermarkText: wmText,
          } = latestPropsRef.current;

          const renderOneSide = async (
            side: ViewSide
          ): Promise<{ clean: string; watermarked: string }> => {
            const tplW = tpl.calibrasi_kanvas.widthPx || 900;
            const tplH = tpl.calibrasi_kanvas.heightPx || 740;
            const staticCanvas = new StaticCanvas(undefined, {
              width: tplW,
              height: tplH,
              enableRetinaScaling: false,
              renderOnAddRemove: false,
              backgroundColor: "#FFFFFF",
            });

            try {
              const rawTpl = await fetchSvgText(tpl.tampilan[side].svg_path);
              const sideItems = itemsSnapshot.filter((it) => it.viewSide === side);
              const fillUnderlaySvg = buildFillUnderlayForSide({
                template: tpl,
                side,
                baseColorHex: clothHex,
                fillLayersConfig: fillConfig,
                sideItems,
                motifs: motifList,
              });
              const layers = splitAndRecolorTemplateSvg(
                rawTpl,
                clothHex,
                fillUnderlaySvg
              );
              const [bgImg, ovImg] = await Promise.all([
                FabricImage.fromURL(svgToDataUrl(layers.fabricBaseSvgString)),
                FabricImage.fromURL(svgToDataUrl(layers.detailsSvgString)),
              ]);

              bgImg.set({
                originX: "left",
                originY: "top",
                left: 0,
                top: 0,
              });
              ovImg.set({
                originX: "left",
                originY: "top",
                left: 0,
                top: 0,
              });

              staticCanvas.backgroundImage = bgImg;
              staticCanvas.overlayImage = ovImg;

              for (const item of sideItems) {
                const motifDef = motifList.find((m) => m.id === item.motifId);
                if (!motifDef) continue;
                const rawMotif = await fetchSvgText(motifDef.svg_path);
                const tintedMotif = recolorMotifSvg(rawMotif, item.roleColors);
                const mImg = await FabricImage.fromURL(svgToDataUrl(tintedMotif));

                const cx =
                  typeof item.centerXPx === "number"
                    ? item.centerXPx
                    : item.leftPx + item.widthPx / 2;
                const cy =
                  typeof item.centerYPx === "number"
                    ? item.centerYPx
                    : item.topPx + item.heightPx / 2;

                mImg.set({
                  originX: "center",
                  originY: "center",
                  left: cx,
                  top: cy,
                  angle: item.angleDeg,
                  flipX: item.flipX,
                  flipY: item.flipY,
                });

                if (
                  typeof item.scaleX === "number" &&
                  typeof item.scaleY === "number"
                ) {
                  mImg.set({ scaleX: item.scaleX, scaleY: item.scaleY });
                } else {
                  mImg.scaleToWidth(item.widthPx);
                }

                if (layers.clipPathD) {
                  mImg.clipPath = new Path(layers.clipPathD, {
                    absolutePositioned: true,
                  });
                }

                staticCanvas.add(mImg);
              }

              const clean = staticCanvas.toDataURL({
                format: "png",
                multiplier: 2,
              });

              // Tambah lapisan watermark berulang untuk pratinjau gratis
              for (let wy = 90; wy < tplH; wy += 195) {
                for (let wx = 120; wx < tplW; wx += 420) {
                  const wm = new FabricText(wmText, {
                    left: wx,
                    top: wy,
                    originX: "center",
                    originY: "center",
                    fontSize: 16,
                    fontFamily: "sans-serif",
                    fontWeight: "bold",
                    fill: "#18181B",
                    opacity: 0.14,
                    angle: -24,
                  });
                  staticCanvas.add(wm);
                }
              }

              const watermarked = staticCanvas.toDataURL({
                format: "png",
                multiplier: 1.25,
              });

              return { clean, watermarked };
            } finally {
              await staticCanvas.dispose();
            }
          };

          // Lepaskan kanvas pertama sebelum menyiapkan sisi lain.
          const frontRes = await renderOneSide("tampak_depan");
          const backRes = await renderOneSide("tampak_belakang");

          return {
            frontClean: frontRes.clean,
            frontWatermarked: frontRes.watermarked,
            backClean: backRes.clean,
            backWatermarked: backRes.watermarked,
            items: itemsSnapshot,
          };
        },
      }),
      [
        addMotifInternal,
        applyObjectPakemEvaluation,
        commitFromCanvas,
        fitCanvasToContainer,
        getActiveMotifObject,
        getMotifFabricObjects,
        mountFabricMotifFromSpec,
      ]
    );

    const handleAdjustZoom = (delta: number) => {
      const canvas = fabricCanvasRef.current;
      if (!canvas) return;
      const nextZoom = Math.max(0.25, Math.min(2.6, canvas.getZoom() + delta));
      const center = new Point(canvas.getWidth() / 2, canvas.getHeight() / 2);
      canvas.zoomToPoint(center, nextZoom);
      clampViewportPan(canvas);
      canvas.setViewportTransform(canvas.viewportTransform);
      canvas.requestRenderAll();
      setZoomPercent(Math.round(nextZoom * 100));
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
      await addMotifInternal(motifId, { x: scenePoint.x, y: scenePoint.y });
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
        <div ref={fabricHostRef} className="absolute inset-0">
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
        <div className="pointer-events-none absolute left-3 top-3 flex flex-wrap items-center gap-1.5">
          <span className="rounded border border-[#E4E4E7] bg-[#FFFFFF]/95 px-2.5 py-1 text-xs font-semibold text-[#18181B] shadow-xs">
            {activeView === "tampak_depan" ? "Tampak Depan" : "Tampak Belakang"}
          </span>
          <span className="rounded border border-[#E4E4E7] bg-[#FFFFFF]/95 px-2 py-1 font-mono text-[11px] text-[#52525B] shadow-xs">
            Skala {template.calibrasi_kanvas.pxPerCm} px/cm
          </span>
        </div>

        {/* Petunjuk Singkat Saat Kanvas Sisi Aktif Masih Kosong */}
        {itemsForActiveView.length === 0 && (
          <div className="pointer-events-none absolute bottom-14 left-3 right-3 lg:bottom-3 lg:right-auto max-w-xs rounded-md border border-[#E4E4E7] bg-[#FFFFFF]/95 px-3 py-2 text-xs text-[#52525B] shadow-xs">
            <span className="lg:hidden">Usap untuk menggulir. Tekan ikon tangan untuk menggeser pola.</span>
            <span className="hidden lg:inline">Klik atau seret motif dari panel kiri ke pola ini untuk memulai desain Benang Bintik.</span>
          </div>
        )}

        {/* Kontrol Geser & Zoom di Pojok Kanan Bawah */}
        <div
          aria-label="Kontrol geser dan perbesaran kanvas"
          className="absolute bottom-3 right-3 flex items-center gap-1 rounded-md border border-[#E4E4E7] bg-[#FFFFFF] p-1 shadow-xs"
        >
          <button
            type="button"
            onClick={() => setIsPanMode((prev) => !prev)}
            aria-label="Mode geser kanvas"
            aria-pressed={isPanMode}
            title="Geser kanvas (Tahan Spasi atau seret area kosong)"
            className={`inline-flex h-7 w-7 items-center justify-center rounded transition-colors ${
              isPanMode
                ? "bg-[#18181B] text-[#FAFAFA]"
                : "text-[#18181B] hover:bg-[#F3F4F6]"
            }`}
          >
            <Hand className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <span className="h-4 w-px bg-[#E4E4E7]" aria-hidden="true" />
          <button
            type="button"
            onClick={() => handleAdjustZoom(-0.15)}
            aria-label="Perkecil kanvas"
            className="inline-flex h-7 w-7 items-center justify-center rounded text-[#18181B] hover:bg-[#F3F4F6]"
          >
            <ZoomOut className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <span className="min-w-[44px] text-center font-mono text-[11px] font-medium text-[#18181B]">
            {zoomPercent}%
          </span>
          <button
            type="button"
            onClick={() => handleAdjustZoom(0.15)}
            aria-label="Perbesar kanvas"
            className="inline-flex h-7 w-7 items-center justify-center rounded text-[#18181B] hover:bg-[#F3F4F6]"
          >
            <ZoomIn className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={fitCanvasToContainer}
            aria-label="Sesuaikan ukuran kanvas ke layar"
            title="Pas ke layar"
            className="inline-flex h-7 w-7 items-center justify-center rounded text-[#18181B] hover:bg-[#F3F4F6]"
          >
            <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    );
  }
);
