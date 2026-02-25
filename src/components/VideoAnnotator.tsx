import { useRef, useState, useEffect, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Square, Pencil, Trash2, Undo2, Redo2 } from "lucide-react";

export type AnnotationData =
  | { type: "box"; x: number; y: number; width: number; height: number }
  | {
      type: "freehand";
      points: { x: number; y: number }[];
      boundingBox: { x: number; y: number; width: number; height: number };
    };

interface VideoAnnotatorProps {
  videoUrl: string;
  onAnnotationChange: (annotation: AnnotationData | null) => void;
}

type DrawMode = "box" | "freehand";

const HANDLE_RADIUS = 8;
const HANDLE_DRAW_RADIUS = 5;

function getResolvedPrimaryColors(): { stroke: string; fill: string } {
  const raw = getComputedStyle(document.documentElement).getPropertyValue("--primary").trim();
  if (!raw) return { stroke: "hsl(245 80% 55%)", fill: "hsla(245, 80%, 55%, 0.5)" };
  // raw is like "245 80% 55%"
  const parts = raw.split(/\s+/);
  if (parts.length >= 3) {
    return {
      stroke: `hsl(${parts[0]}, ${parts[1]}, ${parts[2]})`,
      fill: `hsla(${parts[0]}, ${parts[1]}, ${parts[2]}, 0.5)`,
    };
  }
  return { stroke: `hsl(${raw})`, fill: `hsla(${raw}, 0.5)` };
}

function getHandlePositions(ann: AnnotationData, canvas: HTMLCanvasElement): { x: number; y: number }[] {
  if (ann.type === "box") {
    const { x, y, width, height } = ann;
    return [
      { x: x * canvas.width, y: y * canvas.height },
      { x: (x + width) * canvas.width, y: y * canvas.height },
      { x: (x + width) * canvas.width, y: (y + height) * canvas.height },
      { x: x * canvas.width, y: (y + height) * canvas.height },
    ];
  }
  const bb = ann.boundingBox;
  return [
    { x: bb.x * canvas.width, y: bb.y * canvas.height },
    { x: (bb.x + bb.width) * canvas.width, y: bb.y * canvas.height },
    { x: (bb.x + bb.width) * canvas.width, y: (bb.y + bb.height) * canvas.height },
    { x: bb.x * canvas.width, y: (bb.y + bb.height) * canvas.height },
  ];
}

function hitTestHandles(px: number, py: number, handles: { x: number; y: number }[]): number {
  for (let i = 0; i < handles.length; i++) {
    const dx = px - handles[i].x;
    const dy = py - handles[i].y;
    if (Math.sqrt(dx * dx + dy * dy) <= HANDLE_RADIUS) return i;
  }
  return -1;
}

export function VideoAnnotator({ videoUrl, onAnnotationChange }: VideoAnnotatorProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const [mode, setMode] = useState<DrawMode>("box");
  const [drawing, setDrawing] = useState(false);
  const [annotation, setAnnotation] = useState<AnnotationData | null>(null);
  const [draggingHandle, setDraggingHandle] = useState<number | null>(null);
  const [history, setHistory] = useState<(AnnotationData | null)[]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);

  const startPoint = useRef<{ x: number; y: number } | null>(null);
  const freehandPoints = useRef<{ x: number; y: number }[]>([]);
  const dragStartAnn = useRef<AnnotationData | null>(null);

  const getCanvasCoords = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      const canvas = canvasRef.current;
      if (!canvas) return { x: 0, y: 0 };
      const rect = canvas.getBoundingClientRect();
      return {
        x: (e.clientX - rect.left) / rect.width,
        y: (e.clientY - rect.top) / rect.height,
      };
    },
    []
  );

  const getPixelCoords = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      const canvas = canvasRef.current;
      if (!canvas) return { x: 0, y: 0 };
      const rect = canvas.getBoundingClientRect();
      return { x: e.clientX - rect.left, y: e.clientY - rect.top };
    },
    []
  );

  const pushToHistory = useCallback(
    (ann: AnnotationData | null) => {
      setHistory((prev) => [...prev.slice(0, historyIndex + 1), ann]);
      setHistoryIndex((prev) => prev + 1);
      setAnnotation(ann);
      onAnnotationChange(ann);
    },
    [historyIndex, onAnnotationChange]
  );

  const undo = useCallback(() => {
    if (historyIndex < 0) return;
    const newIndex = historyIndex - 1;
    setHistoryIndex(newIndex);
    const ann = newIndex >= 0 ? history[newIndex] : null;
    setAnnotation(ann);
    onAnnotationChange(ann);
  }, [historyIndex, history, onAnnotationChange]);

  const redo = useCallback(() => {
    if (historyIndex >= history.length - 1) return;
    const newIndex = historyIndex + 1;
    setHistoryIndex(newIndex);
    const ann = history[newIndex];
    setAnnotation(ann);
    onAnnotationChange(ann);
  }, [historyIndex, history, onAnnotationChange]);

  // Keyboard shortcuts
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "z" && !e.shiftKey) {
        e.preventDefault();
        undo();
      } else if ((e.ctrlKey || e.metaKey) && e.key === "z" && e.shiftKey) {
        e.preventDefault();
        redo();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [undo, redo]);

  // Sync canvas size
  useEffect(() => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;
    const syncSize = () => {
      canvas.width = video.clientWidth;
      canvas.height = video.clientHeight;
    };
    video.addEventListener("loadeddata", syncSize);
    window.addEventListener("resize", syncSize);
    if (video.readyState >= 2) syncSize();
    return () => {
      video.removeEventListener("loadeddata", syncSize);
      window.removeEventListener("resize", syncSize);
    };
  }, []);

  // Redraw
  const redraw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!annotation) return;

    const colors = getResolvedPrimaryColors();
    ctx.strokeStyle = colors.stroke;
    ctx.lineWidth = 2;
    ctx.fillStyle = colors.fill;

    if (annotation.type === "box") {
      const x = annotation.x * canvas.width;
      const y = annotation.y * canvas.height;
      const w = annotation.width * canvas.width;
      const h = annotation.height * canvas.height;
      ctx.fillRect(x, y, w, h);
      ctx.strokeRect(x, y, w, h);
    } else {
      if (annotation.points.length < 2) return;
      ctx.beginPath();
      ctx.moveTo(annotation.points[0].x * canvas.width, annotation.points[0].y * canvas.height);
      for (let i = 1; i < annotation.points.length; i++) {
        ctx.lineTo(annotation.points[i].x * canvas.width, annotation.points[i].y * canvas.height);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Draw handles when not actively drawing
    if (!drawing) {
      const handles = getHandlePositions(annotation, canvas);
      ctx.fillStyle = colors.stroke;
      ctx.strokeStyle = "white";
      ctx.lineWidth = 2;
      for (const h of handles) {
        ctx.beginPath();
        ctx.arc(h.x, h.y, HANDLE_DRAW_RADIUS, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }
  }, [annotation, drawing]);

  useEffect(() => {
    redraw();
  }, [annotation, redraw]);

  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const pixel = getPixelCoords(e);
    const coords = getCanvasCoords(e);

    // Check handle hit first
    if (annotation) {
      const handles = getHandlePositions(annotation, canvas);
      const hit = hitTestHandles(pixel.x, pixel.y, handles);
      if (hit >= 0) {
        setDraggingHandle(hit);
        dragStartAnn.current = annotation;
        return;
      }
    }

    setDrawing(true);
    if (mode === "box") {
      startPoint.current = coords;
    } else {
      freehandPoints.current = [coords];
    }
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const coords = getCanvasCoords(e);
    const pixel = getPixelCoords(e);

    // Handle dragging
    if (draggingHandle !== null && dragStartAnn.current) {
      const ann = dragStartAnn.current;
      let newAnn: AnnotationData;

      if (ann.type === "box") {
        const corners = [
          { x: ann.x, y: ann.y },
          { x: ann.x + ann.width, y: ann.y },
          { x: ann.x + ann.width, y: ann.y + ann.height },
          { x: ann.x, y: ann.y + ann.height },
        ];
        corners[draggingHandle] = coords;
        // Also adjust adjacent corners to maintain rectangle
        if (draggingHandle === 0) { corners[1].y = coords.y; corners[3].x = coords.x; }
        else if (draggingHandle === 1) { corners[0].y = coords.y; corners[2].x = coords.x; }
        else if (draggingHandle === 2) { corners[3].y = coords.y; corners[1].x = coords.x; }
        else if (draggingHandle === 3) { corners[2].y = coords.y; corners[0].x = coords.x; }

        const xs = corners.map(c => c.x);
        const ys = corners.map(c => c.y);
        newAnn = {
          type: "box",
          x: Math.min(...xs),
          y: Math.min(...ys),
          width: Math.max(...xs) - Math.min(...xs),
          height: Math.max(...ys) - Math.min(...ys),
        };
      } else {
        // Scale freehand points based on bounding box handle drag
        const bb = ann.boundingBox;
        const bbCorners = [
          { x: bb.x, y: bb.y },
          { x: bb.x + bb.width, y: bb.y },
          { x: bb.x + bb.width, y: bb.y + bb.height },
          { x: bb.x, y: bb.y + bb.height },
        ];
        bbCorners[draggingHandle] = coords;
        if (draggingHandle === 0) { bbCorners[1].y = coords.y; bbCorners[3].x = coords.x; }
        else if (draggingHandle === 1) { bbCorners[0].y = coords.y; bbCorners[2].x = coords.x; }
        else if (draggingHandle === 2) { bbCorners[3].y = coords.y; bbCorners[1].x = coords.x; }
        else if (draggingHandle === 3) { bbCorners[2].y = coords.y; bbCorners[0].x = coords.x; }

        const newMinX = Math.min(...bbCorners.map(c => c.x));
        const newMinY = Math.min(...bbCorners.map(c => c.y));
        const newW = Math.max(...bbCorners.map(c => c.x)) - newMinX;
        const newH = Math.max(...bbCorners.map(c => c.y)) - newMinY;

        const scaleX = bb.width > 0 ? newW / bb.width : 1;
        const scaleY = bb.height > 0 ? newH / bb.height : 1;

        const newPoints = ann.points.map(p => ({
          x: newMinX + (p.x - bb.x) * scaleX,
          y: newMinY + (p.y - bb.y) * scaleY,
        }));

        newAnn = {
          type: "freehand",
          points: newPoints,
          boundingBox: { x: newMinX, y: newMinY, width: newW, height: newH },
        };
      }

      setAnnotation(newAnn);
      onAnnotationChange(newAnn);
      dragStartAnn.current = newAnn;
      return;
    }

    // Cursor change on handle hover
    if (!drawing && annotation) {
      const handles = getHandlePositions(annotation, canvas);
      const hit = hitTestHandles(pixel.x, pixel.y, handles);
      canvas.style.cursor = hit >= 0 ? "grab" : "crosshair";
    }

    if (!drawing) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const colors = getResolvedPrimaryColors();
    ctx.strokeStyle = colors.stroke;
    ctx.lineWidth = 2;
    ctx.fillStyle = colors.fill;

    if (mode === "box" && startPoint.current) {
      const sx = startPoint.current.x * canvas.width;
      const sy = startPoint.current.y * canvas.height;
      const w = (coords.x - startPoint.current.x) * canvas.width;
      const h = (coords.y - startPoint.current.y) * canvas.height;
      ctx.fillRect(sx, sy, w, h);
      ctx.strokeRect(sx, sy, w, h);
    } else if (mode === "freehand") {
      freehandPoints.current.push(coords);
      const pts = freehandPoints.current;
      ctx.beginPath();
      ctx.moveTo(pts[0].x * canvas.width, pts[0].y * canvas.height);
      for (let i = 1; i < pts.length; i++) {
        ctx.lineTo(pts[i].x * canvas.width, pts[i].y * canvas.height);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  };

  const handleMouseUp = (e: React.MouseEvent<HTMLCanvasElement>) => {
    // Finalize handle drag
    if (draggingHandle !== null) {
      setDraggingHandle(null);
      if (annotation) {
        pushToHistory(annotation);
      }
      dragStartAnn.current = null;
      return;
    }

    if (!drawing) return;
    setDrawing(false);
    const coords = getCanvasCoords(e);

    if (mode === "box" && startPoint.current) {
      const x = Math.min(startPoint.current.x, coords.x);
      const y = Math.min(startPoint.current.y, coords.y);
      const width = Math.abs(coords.x - startPoint.current.x);
      const height = Math.abs(coords.y - startPoint.current.y);
      if (width > 0.01 && height > 0.01) {
        pushToHistory({ type: "box", x, y, width, height });
      }
      startPoint.current = null;
    } else if (mode === "freehand") {
      const pts = freehandPoints.current;
      if (pts.length > 2) {
        const xs = pts.map((p) => p.x);
        const ys = pts.map((p) => p.y);
        pushToHistory({
          type: "freehand",
          points: pts,
          boundingBox: {
            x: Math.min(...xs),
            y: Math.min(...ys),
            width: Math.max(...xs) - Math.min(...xs),
            height: Math.max(...ys) - Math.min(...ys),
          },
        });
      }
      freehandPoints.current = [];
    }
  };

  const clearAnnotation = () => {
    pushToHistory(null);
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext("2d");
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
    }
  };

  return (
    <div className="space-y-2">
      <div ref={containerRef} className="relative rounded-lg overflow-hidden border border-border bg-black">
        <video
          ref={videoRef}
          src={videoUrl}
          className="w-full block"
          muted
          playsInline
          onLoadedData={(e) => {
            const v = e.currentTarget;
            v.currentTime = 0;
            v.pause();
          }}
        />
        <canvas
          ref={canvasRef}
          className="absolute inset-0 w-full h-full cursor-crosshair"
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={() => {
            if (drawing) {
              setDrawing(false);
              freehandPoints.current = [];
              startPoint.current = null;
            }
            if (draggingHandle !== null) {
              setDraggingHandle(null);
              dragStartAnn.current = null;
            }
          }}
        />
      </div>
      <div className="flex items-center gap-2">
        <Button
          variant={mode === "box" ? "default" : "outline"}
          size="sm"
          onClick={() => setMode("box")}
          className="gap-1.5"
        >
          <Square className="h-3.5 w-3.5" /> Box
        </Button>
        <Button
          variant={mode === "freehand" ? "default" : "outline"}
          size="sm"
          onClick={() => setMode("freehand")}
          className="gap-1.5"
        >
          <Pencil className="h-3.5 w-3.5" /> Draw
        </Button>
        <div className="w-px h-5 bg-border mx-1" />
        <Button
          variant="ghost"
          size="sm"
          onClick={undo}
          disabled={historyIndex < 0}
          className="gap-1.5 text-muted-foreground"
          title="Undo (Ctrl+Z)"
        >
          <Undo2 className="h-3.5 w-3.5" />
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={redo}
          disabled={historyIndex >= history.length - 1}
          className="gap-1.5 text-muted-foreground"
          title="Redo (Ctrl+Shift+Z)"
        >
          <Redo2 className="h-3.5 w-3.5" />
        </Button>
        <div className="w-px h-5 bg-border mx-1" />
        <Button
          variant="ghost"
          size="sm"
          onClick={clearAnnotation}
          disabled={!annotation}
          className="gap-1.5 text-muted-foreground"
        >
          <Trash2 className="h-3.5 w-3.5" /> Clear
        </Button>
        {annotation && (
          <span className="ml-auto text-xs text-muted-foreground">
            {annotation.type === "box"
              ? `Box: ${Math.round(annotation.x * 100)}%, ${Math.round(annotation.y * 100)}%`
              : `Path: ${annotation.points.length} points`}
          </span>
        )}
      </div>
    </div>
  );
}
