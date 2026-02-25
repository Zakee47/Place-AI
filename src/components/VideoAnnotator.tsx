import { useRef, useState, useEffect, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Square, Pencil, Trash2 } from "lucide-react";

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

export function VideoAnnotator({ videoUrl, onAnnotationChange }: VideoAnnotatorProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const [mode, setMode] = useState<DrawMode>("box");
  const [drawing, setDrawing] = useState(false);
  const [annotation, setAnnotation] = useState<AnnotationData | null>(null);

  // Box drawing state
  const startPoint = useRef<{ x: number; y: number } | null>(null);
  // Freehand drawing state
  const freehandPoints = useRef<{ x: number; y: number }[]>([]);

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

  // Sync canvas size to video display size
  useEffect(() => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;

    const syncSize = () => {
      canvas.width = video.clientWidth;
      canvas.height = video.clientHeight;
      redraw();
    };

    video.addEventListener("loadeddata", syncSize);
    window.addEventListener("resize", syncSize);
    // Also sync once now
    if (video.readyState >= 2) syncSize();

    return () => {
      video.removeEventListener("loadeddata", syncSize);
      window.removeEventListener("resize", syncSize);
    };
  }, [annotation]);

  const redraw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    if (!annotation) return;

    ctx.strokeStyle = "hsl(var(--primary))";
    ctx.lineWidth = 2;
    ctx.fillStyle = "hsla(var(--primary), 0.15)";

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
      ctx.moveTo(
        annotation.points[0].x * canvas.width,
        annotation.points[0].y * canvas.height
      );
      for (let i = 1; i < annotation.points.length; i++) {
        ctx.lineTo(
          annotation.points[i].x * canvas.width,
          annotation.points[i].y * canvas.height
        );
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }, [annotation]);

  useEffect(() => {
    redraw();
  }, [annotation, redraw]);

  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const coords = getCanvasCoords(e);
    setDrawing(true);

    if (mode === "box") {
      startPoint.current = coords;
    } else {
      freehandPoints.current = [coords];
    }
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!drawing) return;
    const coords = getCanvasCoords(e);
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Redraw existing annotation if any (but we clear while drawing)
    ctx.strokeStyle = "hsl(var(--primary))";
    ctx.lineWidth = 2;
    ctx.fillStyle = "hsla(var(--primary), 0.15)";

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
      ctx.stroke();
    }
  };

  const handleMouseUp = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!drawing) return;
    setDrawing(false);
    const coords = getCanvasCoords(e);

    if (mode === "box" && startPoint.current) {
      const x = Math.min(startPoint.current.x, coords.x);
      const y = Math.min(startPoint.current.y, coords.y);
      const width = Math.abs(coords.x - startPoint.current.x);
      const height = Math.abs(coords.y - startPoint.current.y);
      if (width > 0.01 && height > 0.01) {
        const ann: AnnotationData = { type: "box", x, y, width, height };
        setAnnotation(ann);
        onAnnotationChange(ann);
      }
      startPoint.current = null;
    } else if (mode === "freehand") {
      const pts = freehandPoints.current;
      if (pts.length > 2) {
        const xs = pts.map((p) => p.x);
        const ys = pts.map((p) => p.y);
        const minX = Math.min(...xs);
        const minY = Math.min(...ys);
        const maxX = Math.max(...xs);
        const maxY = Math.max(...ys);
        const ann: AnnotationData = {
          type: "freehand",
          points: pts,
          boundingBox: {
            x: minX,
            y: minY,
            width: maxX - minX,
            height: maxY - minY,
          },
        };
        setAnnotation(ann);
        onAnnotationChange(ann);
      }
      freehandPoints.current = [];
    }
  };

  const clearAnnotation = () => {
    setAnnotation(null);
    onAnnotationChange(null);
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
