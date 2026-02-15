import { useRef, useState, useCallback } from "react";
import { motion } from "framer-motion";
import { GripVertical } from "lucide-react";

export function BeforeAfterSlider() {
  const containerRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState(50);
  const isDragging = useRef(false);

  const updatePosition = useCallback((clientX: number) => {
    const container = containerRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    const x = Math.max(0, Math.min(clientX - rect.left, rect.width));
    setPosition((x / rect.width) * 100);
  }, []);

  const handlePointerDown = useCallback((e: React.PointerEvent) => {
    isDragging.current = true;
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    updatePosition(e.clientX);
  }, [updatePosition]);

  const handlePointerMove = useCallback((e: React.PointerEvent) => {
    if (!isDragging.current) return;
    updatePosition(e.clientX);
  }, [updatePosition]);

  const handlePointerUp = useCallback(() => {
    isDragging.current = false;
  }, []);

  return (
    <motion.div
      initial={{ opacity: 0, y: 50 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.8, delay: 0.3 }}
      className="mx-auto mt-16 max-w-5xl"
    >
      <div
        ref={containerRef}
        className="relative overflow-hidden rounded-xl border border-border shadow-2xl shadow-primary/5 select-none touch-none cursor-col-resize"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
      >
        {/* Before scene */}
        <div className="aspect-video w-full bg-gradient-to-br from-muted via-muted/80 to-muted/50 relative">
          {/* Table scene mockup */}
          <div className="absolute inset-0 flex items-end justify-center pb-[15%]">
            <div className="w-[60%] h-[8%] rounded-t-md bg-muted-foreground/10" />
          </div>
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="w-[50%] h-[3%] rounded bg-muted-foreground/5" />
          </div>
          {/* Ambient light */}
          <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[40%] h-[30%] bg-muted-foreground/[0.03] rounded-full blur-3xl" />
        </div>

        {/* After scene (clipped) */}
        <div
          className="absolute inset-0 aspect-video w-full bg-gradient-to-br from-primary/5 via-muted/80 to-primary/10"
          style={{ clipPath: `inset(0 ${100 - position}% 0 0)` }}
        >
          {/* Same table */}
          <div className="absolute inset-0 flex items-end justify-center pb-[15%]">
            <div className="w-[60%] h-[8%] rounded-t-md bg-muted-foreground/10" />
          </div>
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="w-[50%] h-[3%] rounded bg-muted-foreground/5" />
          </div>
          {/* Product placement highlight */}
          <div className="absolute top-[30%] left-[35%] w-[20%] h-[25%] rounded-lg border-2 border-primary/40 bg-primary/10 backdrop-blur-sm flex items-center justify-center">
            <div className="w-[60%] h-[60%] rounded bg-primary/20" />
          </div>
          {/* Glow effect */}
          <div className="absolute top-[25%] left-[30%] w-[30%] h-[35%] bg-primary/5 rounded-full blur-2xl" />
          {/* Ambient light */}
          <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[40%] h-[30%] bg-primary/[0.05] rounded-full blur-3xl" />
        </div>

        {/* Divider line */}
        <div
          className="absolute top-0 bottom-0 w-0.5 bg-foreground/80 z-10"
          style={{ left: `${position}%` }}
        >
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 flex h-10 w-10 items-center justify-center rounded-full bg-background border-2 border-foreground/20 shadow-lg">
            <GripVertical className="h-4 w-4 text-foreground/60" />
          </div>
        </div>

        {/* Labels */}
        <div className="absolute top-3 left-3 z-10 rounded-full bg-background/80 backdrop-blur px-3 py-1 text-xs font-medium text-muted-foreground">
          Before
        </div>
        <div className="absolute top-3 right-3 z-10 rounded-full bg-background/80 backdrop-blur px-3 py-1 text-xs font-medium text-primary">
          After
        </div>

        {/* Browser chrome bar */}
        <div className="absolute top-0 left-0 right-0 flex items-center gap-2 border-b border-border bg-muted/60 backdrop-blur px-4 py-3 z-20">
          <div className="h-3 w-3 rounded-full bg-destructive/60" />
          <div className="h-3 w-3 rounded-full bg-warning/60" />
          <div className="h-3 w-3 rounded-full bg-success/60" />
          <span className="ml-2 text-xs text-muted-foreground font-mono">PlaceAI Studio — Product Placement Preview</span>
        </div>
      </div>
    </motion.div>
  );
}
