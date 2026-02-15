import { useState, useEffect, useRef, useCallback } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { Tables } from "@/integrations/supabase/types";
import { AppHeader } from "@/components/AppHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Slider } from "@/components/ui/slider";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Progress } from "@/components/ui/progress";
import { useToast } from "@/hooks/use-toast";
import {
  Upload, Paintbrush, Package, Sparkles,
  ArrowLeft, ArrowRight, Undo2, Redo2, Eraser,
  Download, Check, ChevronLeft
} from "lucide-react";

type Project = Tables<"projects">;

const STEPS = [
  { id: 1, label: "Upload Video", icon: Upload },
  { id: 2, label: "Mask Area", icon: Paintbrush },
  { id: 3, label: "Product & Prompt", icon: Package },
  { id: 4, label: "Generate", icon: Sparkles },
];

export default function Studio() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [project, setProject] = useState<Project | null>(null);
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(true);

  // Step 1: Video
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [capturedFrame, setCapturedFrame] = useState<string | null>(null);

  // Step 2: Mask
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [brushSize, setBrushSize] = useState(20);
  const [maskHistory, setMaskHistory] = useState<ImageData[]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);

  // Step 3: Product
  const [productFile, setProductFile] = useState<File | null>(null);
  const [productPreview, setProductPreview] = useState<string | null>(null);
  const [prompt, setPrompt] = useState("");
  const [model, setModel] = useState("kling");

  // Step 4: Generate
  const [generating, setGenerating] = useState(false);
  const [progress, setProgress] = useState(0);
  const [resultUrl, setResultUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!id || !user) return;
    supabase.from("projects").select("*").eq("id", id).eq("user_id", user.id).single()
      .then(({ data, error }) => {
        if (error || !data) {
          toast({ variant: "destructive", title: "Project not found" });
          navigate("/dashboard");
          return;
        }
        setProject(data);
        if (data.video_url) setVideoUrl(data.video_url);
        if (data.prompt) setPrompt(data.prompt);
        if (data.model) setModel(data.model);
        setLoading(false);
      });
  }, [id, user]);

  // Video upload
  const handleVideoUpload = async (file: File) => {
    if (!user || !id) return;
    setVideoFile(file);
    const localUrl = URL.createObjectURL(file);
    setVideoUrl(localUrl);

    const path = `${user.id}/${id}/${file.name}`;
    const { error } = await supabase.storage.from("videos").upload(path, file, { upsert: true });
    if (error) {
      toast({ variant: "destructive", title: "Upload failed", description: error.message });
      return;
    }
    const { data: urlData } = supabase.storage.from("videos").getPublicUrl(path);
    await supabase.from("projects").update({ video_url: urlData.publicUrl }).eq("id", id);
  };

  // Capture frame
  const captureFrame = () => {
    const video = videoRef.current;
    if (!video) return;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    ctx?.drawImage(video, 0, 0);
    setCapturedFrame(canvas.toDataURL("image/png"));
    toast({ title: "Frame captured", description: "Move to Step 2 to start masking." });
  };

  // Init mask canvas
  useEffect(() => {
    if (step === 2 && capturedFrame && canvasRef.current) {
      const canvas = canvasRef.current;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      const img = new Image();
      img.onload = () => {
        canvas.width = img.width;
        canvas.height = img.height;
        ctx.drawImage(img, 0, 0);
        const initial = ctx.getImageData(0, 0, canvas.width, canvas.height);
        setMaskHistory([initial]);
        setHistoryIndex(0);
      };
      img.src = capturedFrame;
    }
  }, [step, capturedFrame]);

  // Drawing
  const getPos = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = canvasRef.current!.getBoundingClientRect();
    const scaleX = canvasRef.current!.width / rect.width;
    const scaleY = canvasRef.current!.height / rect.height;
    return { x: (e.clientX - rect.left) * scaleX, y: (e.clientY - rect.top) * scaleY };
  };

  const startDraw = (e: React.MouseEvent<HTMLCanvasElement>) => {
    setIsDrawing(true);
    draw(e);
  };

  const draw = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!isDrawing || !canvasRef.current) return;
    const ctx = canvasRef.current.getContext("2d");
    if (!ctx) return;
    const { x, y } = getPos(e);
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = "rgba(138, 43, 226, 0.4)";
    ctx.beginPath();
    ctx.arc(x, y, brushSize, 0, Math.PI * 2);
    ctx.fill();
  };

  const endDraw = () => {
    if (!isDrawing || !canvasRef.current) return;
    setIsDrawing(false);
    const ctx = canvasRef.current.getContext("2d");
    if (!ctx) return;
    const snapshot = ctx.getImageData(0, 0, canvasRef.current.width, canvasRef.current.height);
    const newHistory = maskHistory.slice(0, historyIndex + 1);
    newHistory.push(snapshot);
    setMaskHistory(newHistory);
    setHistoryIndex(newHistory.length - 1);
  };

  const undo = () => {
    if (historyIndex <= 0 || !canvasRef.current) return;
    const ctx = canvasRef.current.getContext("2d");
    if (!ctx) return;
    const newIndex = historyIndex - 1;
    ctx.putImageData(maskHistory[newIndex], 0, 0);
    setHistoryIndex(newIndex);
  };

  const redo = () => {
    if (historyIndex >= maskHistory.length - 1 || !canvasRef.current) return;
    const ctx = canvasRef.current.getContext("2d");
    if (!ctx) return;
    const newIndex = historyIndex + 1;
    ctx.putImageData(maskHistory[newIndex], 0, 0);
    setHistoryIndex(newIndex);
  };

  const clearMask = () => {
    if (!canvasRef.current || !capturedFrame) return;
    const ctx = canvasRef.current.getContext("2d");
    if (!ctx) return;
    const img = new Image();
    img.onload = () => {
      ctx.clearRect(0, 0, canvasRef.current!.width, canvasRef.current!.height);
      ctx.drawImage(img, 0, 0);
      const snapshot = ctx.getImageData(0, 0, canvasRef.current!.width, canvasRef.current!.height);
      setMaskHistory([snapshot]);
      setHistoryIndex(0);
    };
    img.src = capturedFrame;
  };

  // Product image
  const handleProductUpload = (file: File) => {
    setProductFile(file);
    setProductPreview(URL.createObjectURL(file));
  };

  // Save project state
  const saveProject = async () => {
    if (!id) return;
    await supabase.from("projects").update({ prompt, model }).eq("id", id);
  };

  // Generate (mock for now - will wire to edge function)
  const handleGenerate = async () => {
    if (!user || !id) return;
    setGenerating(true);
    setProgress(0);
    await saveProject();

    // Upload mask
    if (canvasRef.current) {
      const blob = await new Promise<Blob | null>(r => canvasRef.current!.toBlob(r, "image/png"));
      if (blob) {
        const path = `${user.id}/${id}/mask.png`;
        await supabase.storage.from("masks").upload(path, blob, { upsert: true });
        const { data: maskUrlData } = supabase.storage.from("masks").getPublicUrl(path);
        await supabase.from("projects").update({ mask_url: maskUrlData.publicUrl }).eq("id", id);
      }
    }

    // Upload product image
    if (productFile) {
      const path = `${user.id}/${id}/${productFile.name}`;
      await supabase.storage.from("products").upload(path, productFile, { upsert: true });
      const { data: prodUrlData } = supabase.storage.from("products").getPublicUrl(path);
      await supabase.from("projects").update({ product_image_url: prodUrlData.publicUrl }).eq("id", id);
    }

    // Create generation record
    await supabase.from("generations").insert({
      project_id: id,
      user_id: user.id,
      prompt,
      model,
      status: "processing",
    });

    // Simulate progress
    const interval = setInterval(() => {
      setProgress(prev => {
        if (prev >= 100) {
          clearInterval(interval);
          return 100;
        }
        return prev + 5;
      });
    }, 500);

    setTimeout(async () => {
      clearInterval(interval);
      setProgress(100);
      setGenerating(false);
      await supabase.from("projects").update({ status: "completed" }).eq("id", id);
      toast({ title: "Generation complete!", description: "Your product placement is ready to review." });
    }, 10000);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-background">
        <AppHeader />
        <div className="flex items-center justify-center py-32">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <AppHeader />

      {/* Step indicator */}
      <div className="border-b border-border bg-card">
        <div className="container mx-auto flex items-center gap-2 px-4 py-3">
          <Button variant="ghost" size="icon" onClick={() => navigate("/dashboard")}>
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Input
            value={project?.name || ""}
            onChange={async e => {
              setProject(prev => prev ? { ...prev, name: e.target.value } : prev);
              await supabase.from("projects").update({ name: e.target.value }).eq("id", id!);
            }}
            className="max-w-xs border-none bg-transparent text-base font-medium focus-visible:ring-0"
          />
          <div className="ml-auto flex items-center gap-1">
            {STEPS.map((s, i) => (
              <button
                key={s.id}
                onClick={() => setStep(s.id)}
                className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  step === s.id
                    ? "bg-primary text-primary-foreground"
                    : step > s.id
                    ? "bg-primary/10 text-primary"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <s.icon className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{s.label}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      <main className="container mx-auto px-4 py-6">
        {/* Step 1: Upload */}
        {step === 1 && (
          <div className="mx-auto max-w-4xl space-y-6">
            <div>
              <h2 className="text-xl font-semibold">Upload Video</h2>
              <p className="text-sm text-muted-foreground">Upload a video clip and select a key frame for product placement.</p>
            </div>

            {!videoUrl ? (
              <label className="flex aspect-video cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-border bg-muted/30 transition-colors hover:border-primary/50 hover:bg-muted/50">
                <Upload className="mb-3 h-10 w-10 text-muted-foreground/50" />
                <span className="text-sm font-medium">Drop a video file or click to browse</span>
                <span className="text-xs text-muted-foreground">MP4, WebM, MOV up to 500MB</span>
                <input
                  type="file"
                  accept="video/*"
                  className="hidden"
                  onChange={e => e.target.files?.[0] && handleVideoUpload(e.target.files[0])}
                />
              </label>
            ) : (
              <div className="space-y-4">
                <div className="overflow-hidden rounded-xl border border-border bg-card">
                  <video
                    ref={videoRef}
                    src={videoUrl}
                    controls
                    className="w-full"
                  />
                </div>
                <div className="flex gap-3">
                  <Button onClick={captureFrame} className="gap-2">
                    <Check className="h-4 w-4" /> Capture This Frame
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => { setVideoUrl(null); setVideoFile(null); setCapturedFrame(null); }}
                  >
                    Replace Video
                  </Button>
                </div>
                {capturedFrame && (
                  <Card>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-sm">Captured Frame</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <img src={capturedFrame} alt="Captured frame" className="max-h-48 rounded-lg" />
                    </CardContent>
                  </Card>
                )}
              </div>
            )}

            <div className="flex justify-end">
              <Button onClick={() => setStep(2)} disabled={!capturedFrame} className="gap-2">
                Next: Mask Area <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        )}

        {/* Step 2: Mask */}
        {step === 2 && (
          <div className="mx-auto max-w-5xl space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-xl font-semibold">Mask Area</h2>
                <p className="text-sm text-muted-foreground">Paint over the area where the product should be placed.</p>
              </div>
              <div className="flex items-center gap-2">
                <Button variant="outline" size="icon" onClick={undo} disabled={historyIndex <= 0}>
                  <Undo2 className="h-4 w-4" />
                </Button>
                <Button variant="outline" size="icon" onClick={redo} disabled={historyIndex >= maskHistory.length - 1}>
                  <Redo2 className="h-4 w-4" />
                </Button>
                <Button variant="outline" size="sm" onClick={clearMask} className="gap-1.5">
                  <Eraser className="h-3.5 w-3.5" /> Clear
                </Button>
              </div>
            </div>

            <div className="flex gap-4">
              <Card className="w-48 shrink-0 p-4 space-y-4">
                <div>
                  <Label className="text-xs">Brush Size</Label>
                  <Slider
                    value={[brushSize]}
                    onValueChange={v => setBrushSize(v[0])}
                    min={2}
                    max={80}
                    step={1}
                    className="mt-2"
                  />
                  <span className="text-xs text-muted-foreground">{brushSize}px</span>
                </div>
                <div className="rounded-lg bg-muted p-3">
                  <div
                    className="mx-auto rounded-full bg-primary/40"
                    style={{ width: Math.min(brushSize, 60), height: Math.min(brushSize, 60) }}
                  />
                </div>
              </Card>

              <div className="flex-1 overflow-auto rounded-xl border border-border bg-card">
                <canvas
                  ref={canvasRef}
                  className="w-full cursor-crosshair"
                  onMouseDown={startDraw}
                  onMouseMove={draw}
                  onMouseUp={endDraw}
                  onMouseLeave={endDraw}
                />
              </div>
            </div>

            <div className="flex justify-between">
              <Button variant="outline" onClick={() => setStep(1)} className="gap-2">
                <ArrowLeft className="h-4 w-4" /> Back
              </Button>
              <Button onClick={() => setStep(3)} className="gap-2">
                Next: Product & Prompt <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        )}

        {/* Step 3: Product & Prompt */}
        {step === 3 && (
          <div className="mx-auto max-w-3xl space-y-6">
            <div>
              <h2 className="text-xl font-semibold">Product & Prompt</h2>
              <p className="text-sm text-muted-foreground">Upload your product image and describe the placement.</p>
            </div>

            <div className="grid gap-6 md:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle className="text-sm">Product Image</CardTitle>
                </CardHeader>
                <CardContent>
                  {!productPreview ? (
                    <label className="flex aspect-square cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed border-border hover:border-primary/50">
                      <Package className="mb-2 h-8 w-8 text-muted-foreground/50" />
                      <span className="text-xs text-muted-foreground">Upload product image</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={e => e.target.files?.[0] && handleProductUpload(e.target.files[0])}
                      />
                    </label>
                  ) : (
                    <div className="space-y-2">
                      <img src={productPreview} alt="Product" className="rounded-lg" />
                      <Button variant="outline" size="sm" onClick={() => { setProductFile(null); setProductPreview(null); }}>
                        Replace
                      </Button>
                    </div>
                  )}
                </CardContent>
              </Card>

              <div className="space-y-4">
                <div className="space-y-2">
                  <Label>Prompt</Label>
                  <Textarea
                    value={prompt}
                    onChange={e => setPrompt(e.target.value)}
                    placeholder="e.g. Place a Coca-Cola can on the table, matching the scene lighting and perspective"
                    rows={4}
                  />
                </div>
                <div className="space-y-2">
                  <Label>AI Model</Label>
                  <Select value={model} onValueChange={setModel}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="kling">Kling v1.5</SelectItem>
                      <SelectItem value="veo">Google Veo 2</SelectItem>
                      <SelectItem value="runway">Runway Gen-3</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </div>

            <div className="flex justify-between">
              <Button variant="outline" onClick={() => setStep(2)} className="gap-2">
                <ArrowLeft className="h-4 w-4" /> Back
              </Button>
              <Button onClick={() => setStep(4)} disabled={!prompt} className="gap-2">
                Next: Generate <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        )}

        {/* Step 4: Generate */}
        {step === 4 && (
          <div className="mx-auto max-w-3xl space-y-6">
            <div>
              <h2 className="text-xl font-semibold">Generate & Review</h2>
              <p className="text-sm text-muted-foreground">Submit your project for AI-powered product placement.</p>
            </div>

            {/* Summary */}
            <Card>
              <CardContent className="p-6">
                <div className="grid gap-4 md:grid-cols-3">
                  <div>
                    <Label className="text-xs text-muted-foreground">Model</Label>
                    <p className="text-sm font-medium capitalize">{model}</p>
                  </div>
                  <div>
                    <Label className="text-xs text-muted-foreground">Product</Label>
                    <p className="text-sm font-medium">{productFile?.name || "Not uploaded"}</p>
                  </div>
                  <div>
                    <Label className="text-xs text-muted-foreground">Prompt</Label>
                    <p className="text-sm font-medium truncate">{prompt || "Not set"}</p>
                  </div>
                </div>
              </CardContent>
            </Card>

            {generating ? (
              <Card>
                <CardContent className="p-6 text-center space-y-4">
                  <div className="h-8 w-8 mx-auto animate-spin rounded-full border-4 border-primary border-t-transparent" />
                  <div>
                    <p className="font-medium">Generating product placement...</p>
                    <p className="text-sm text-muted-foreground">This may take a moment</p>
                  </div>
                  <Progress value={progress} className="max-w-md mx-auto" />
                  <p className="text-xs text-muted-foreground font-mono">{progress}%</p>
                </CardContent>
              </Card>
            ) : resultUrl ? (
              <Card>
                <CardContent className="p-6 space-y-4">
                  <div className="rounded-lg overflow-hidden border border-border">
                    <video src={resultUrl} controls className="w-full" />
                  </div>
                  <div className="flex gap-3">
                    <Button className="gap-2">
                      <Download className="h-4 w-4" /> Download Result
                    </Button>
                    <Button variant="outline" onClick={() => { setGenerating(false); setResultUrl(null); setProgress(0); }}>
                      Generate Again
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ) : (
              <div className="flex flex-col items-center gap-4 py-8">
                <Button size="lg" onClick={handleGenerate} className="gap-2 px-8">
                  <Sparkles className="h-5 w-5" /> Generate Product Placement
                </Button>
                <p className="text-xs text-muted-foreground">This will use your configured AI API key</p>
              </div>
            )}

            <div className="flex justify-start">
              <Button variant="outline" onClick={() => setStep(3)} className="gap-2">
                <ArrowLeft className="h-4 w-4" /> Back
              </Button>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
