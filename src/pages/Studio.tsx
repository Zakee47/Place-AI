import { useState, useEffect, useRef } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Tables } from "@/integrations/supabase/types";
import { AppHeader } from "@/components/AppHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { useToast } from "@/hooks/use-toast";
import {
  Upload, Package, Sparkles,
  ArrowLeft, ArrowRight,
  Download, Check, ChevronLeft, AlertCircle, X, ImagePlus, Briefcase, RefreshCw, Wand2, Crosshair, Loader2
} from "lucide-react";
import { VideoAnnotator, type AnnotationData } from "@/components/VideoAnnotator";

type Project = Tables<"projects">;

const ANON_USER_ID = "00000000-0000-0000-0000-000000000000";

/** Map raw fal.ai error messages to user-friendly guidance */
function mapFalError(msg: string): string {
  const lower = msg.toLowerCase();
  if (lower.includes("frontal_image_url") && lower.includes("reference_image_urls")) {
    return "When using product reference images, you must also upload a frontal image. Please go back and add one.";
  }
  if (lower.includes("rate limit") || lower.includes("429") || lower.includes("too many requests")) {
    return "Too many requests. Please wait a moment and try again.";
  }
  if (lower.includes("insufficient") || lower.includes("402") || lower.includes("payment")) {
    return "Video service billing error. Please check your account credits.";
  }
  if (/^5\d{2}/.test(msg) || lower.includes("internal server error") || lower.includes("service unavailable")) {
    return "Video service temporarily unavailable. Please try again in a few minutes.";
  }
  return msg;
}

const STEPS = [
  { id: 1, label: "Upload Video", icon: Upload },
  { id: 2, label: "Product Asset", icon: ImagePlus },
  { id: 3, label: "Placement Prompt", icon: Crosshair },
  { id: 4, label: "Generate", icon: Sparkles },
];

export default function Studio() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [project, setProject] = useState<Project | null>(null);
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(true);
  const originalName = useRef("");

  // Step 1: Video
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);

  // Step 2: Product Asset
  const [elementImages, setElementImages] = useState<{ file: File; preview: string }[]>([]);
  const [frontalImage, setFrontalImage] = useState<{ file: File; preview: string } | null>(null);
  // AI image generation
  const [aiSourceImage, setAiSourceImage] = useState<{ file: File; preview: string } | null>(null);
  const [aiPrompt, setAiPrompt] = useState("");
  const [generatingAiImage, setGeneratingAiImage] = useState(false);
  const [aiGeneratedPreview, setAiGeneratedPreview] = useState<string | null>(null);

  // Step 3: Placement Prompt
  const [prompt, setPrompt] = useState("");
  const [annotation, setAnnotation] = useState<AnnotationData | null>(null);
  const [generatingPrompt, setGeneratingPrompt] = useState(false);

  // Step 4: Generate
  const [generating, setGenerating] = useState(false);
  const [progress, setProgress] = useState(0);
  const [resultVideoUrl, setResultVideoUrl] = useState<string | null>(null);
  const [generationError, setGenerationError] = useState<string | null>(null);
  const [checkingStatus, setCheckingStatus] = useState(false);

  // Marketplace job context
  const [marketplaceJob, setMarketplaceJob] = useState<{ brand_name: string; product_image_url: string | null; additional_image_urls: any } | null>(null);

  useEffect(() => {
    if (!id) return;
    supabase.from("projects").select("*").eq("id", id).single()
      .then(async ({ data, error }) => {
        if (error || !data) {
          toast({ variant: "destructive", title: "Project not found" });
          navigate("/dashboard");
          return;
        }
        if (!(data as any).workflow) {
          navigate(`/project/${id}/workflow`, { replace: true });
          return;
        }

        setProject(data);
        originalName.current = data.name;
        if (data.video_url) setVideoUrl(data.video_url);
        if (data.prompt) setPrompt(data.prompt);

        // Restore completed video from generations
        if (data.status === "completed") {
          const { data: gen } = await supabase
            .from("generations")
            .select("result_url")
            .eq("project_id", id)
            .eq("status", "completed")
            .order("completed_at", { ascending: false })
            .limit(1)
            .single();
          if (gen?.result_url) {
            setResultVideoUrl(gen.result_url);
          }
          setStep(4);
        } else if (data.status === "processing") {
          setStep(4);
        }

        // Check if this project is linked to a marketplace job
        const { data: jobData } = await supabase
          .from("marketplace_jobs")
          .select("brand_name, product_image_url, additional_image_urls")
          .eq("project_id", id)
          .single();

        if (jobData) {
          setMarketplaceJob(jobData as any);
          const urls: string[] = [];
          if (jobData.product_image_url) urls.push(jobData.product_image_url);
          if (Array.isArray(jobData.additional_image_urls)) {
            urls.push(...(jobData.additional_image_urls as string[]));
          }
          if (urls.length > 0) {
            const preloaded = await Promise.all(
              urls.slice(0, 4).map(async (url) => {
                const res = await fetch(url);
                const blob = await res.blob();
                const file = new File([blob], url.split("/").pop() || "image.jpg", { type: blob.type });
                return { file, preview: url };
              })
            );
            setElementImages(preloaded);
          }
        }

        setLoading(false);
      });
  }, [id]);

  const sanitizeFilename = (name: string) => name.replace(/[^a-zA-Z0-9._-]/g, '_');

  // Video upload
  const handleVideoUpload = async (file: File) => {
    if (!id) return;
    setVideoFile(file);
    const localUrl = URL.createObjectURL(file);
    setVideoUrl(localUrl);

    const safeName = sanitizeFilename(file.name);
    const path = `anon/${id}/${safeName}`;
    const { error } = await supabase.storage.from("videos").upload(path, file, { upsert: true });
    if (error) {
      toast({ variant: "destructive", title: "Upload failed", description: error.message });
      return;
    }
    const { data: urlData } = supabase.storage.from("videos").getPublicUrl(path);
    setVideoUrl(urlData.publicUrl);
    await supabase.from("projects").update({ video_url: urlData.publicUrl }).eq("id", id);
  };

  // Element image upload
  const addElementImage = (file: File) => {
    if (elementImages.length >= 4) {
      toast({ variant: "destructive", title: "Max 4 element images" });
      return;
    }
    setElementImages(prev => [...prev, { file, preview: URL.createObjectURL(file) }]);
  };

  const removeElementImage = (index: number) => {
    setElementImages(prev => prev.filter((_, i) => i !== index));
  };

  // Frontal image
  const handleFrontalImage = (file: File) => {
    setFrontalImage({ file, preview: URL.createObjectURL(file) });
  };

  // AI image generation (NanoBanana)
  const handleGenerateAiImage = async () => {
    if (!aiPrompt.trim()) {
      toast({ variant: "destructive", title: "Please enter a prompt for AI generation" });
      return;
    }
    setGeneratingAiImage(true);
    setAiGeneratedPreview(null);
    try {
      let imageUrl: string | undefined;
      if (aiSourceImage) {
        // Convert file to base64
        const reader = new FileReader();
        imageUrl = await new Promise<string>((resolve, reject) => {
          reader.onload = () => resolve(reader.result as string);
          reader.onerror = reject;
          reader.readAsDataURL(aiSourceImage.file);
        });
      }

      const { data, error } = await supabase.functions.invoke("generate-product-image", {
        body: { imageUrl, prompt: aiPrompt },
      });
      if (error) throw error;
      if (data?.imageUrl) {
        setAiGeneratedPreview(data.imageUrl);
        toast({ title: "Image generated!", description: "You can add it to your reference or frontal images." });
      } else {
        throw new Error(data?.error || "No image returned");
      }
    } catch (err: any) {
      toast({ variant: "destructive", title: "AI generation failed", description: err.message });
    } finally {
      setGeneratingAiImage(false);
    }
  };

  const addAiImageAsElement = async () => {
    if (!aiGeneratedPreview || !id) return;
    // Convert base64 to File and upload to storage
    const res = await fetch(aiGeneratedPreview);
    const blob = await res.blob();
    const file = new File([blob], `ai_generated_${Date.now()}.png`, { type: "image/png" });

    const path = `anon/${id}/ai_element_${Date.now()}.png`;
    await supabase.storage.from("products").upload(path, file, { upsert: true });
    const { data: urlData } = supabase.storage.from("products").getPublicUrl(path);

    addElementImage(file);
    // Update preview to use the public URL
    setElementImages(prev => {
      const updated = [...prev];
      updated[updated.length - 1] = { file, preview: urlData.publicUrl };
      return updated;
    });
    setAiGeneratedPreview(null);
    toast({ title: "Added to reference images" });
  };

  const setAiImageAsFrontal = async () => {
    if (!aiGeneratedPreview || !id) return;
    const res = await fetch(aiGeneratedPreview);
    const blob = await res.blob();
    const file = new File([blob], `ai_frontal_${Date.now()}.png`, { type: "image/png" });

    const path = `anon/${id}/ai_frontal_${Date.now()}.png`;
    await supabase.storage.from("products").upload(path, file, { upsert: true });
    const { data: urlData } = supabase.storage.from("products").getPublicUrl(path);

    setFrontalImage({ file, preview: urlData.publicUrl });
    setAiGeneratedPreview(null);
    toast({ title: "Set as frontal image" });
  };

  // Generate
  const handleGenerate = async () => {
    if (!id || !videoUrl || !prompt) return;
    setGenerating(true);
    setProgress(0);
    setGenerationError(null);
    setResultVideoUrl(null);

    await supabase.from("projects").update({ prompt }).eq("id", id);
    setProgress(10);

    const elementUploadPromises = elementImages.map(async (img, i) => {
      const safeName = sanitizeFilename(img.file.name);
      const path = `anon/${id}/element_${i}_${Date.now()}_${safeName}`;
      await supabase.storage.from("products").upload(path, img.file, { upsert: true });
      const { data } = supabase.storage.from("products").getPublicUrl(path);
      return data.publicUrl;
    });

    let frontalUrl: string | undefined;
    if (frontalImage) {
      const safeName = sanitizeFilename(frontalImage.file.name);
      const path = `anon/${id}/frontal_${safeName}`;
      await supabase.storage.from("products").upload(path, frontalImage.file, { upsert: true });
      const { data } = supabase.storage.from("products").getPublicUrl(path);
      frontalUrl = data.publicUrl;
    }

    const referenceImageUrls = await Promise.all(elementUploadPromises);

    await supabase.from("projects").update({
      prompt,
      settings: {
        ...((project?.settings as Record<string, unknown>) || {}),
        element_image_urls: referenceImageUrls,
        frontal_image_url: frontalUrl || null,
      },
    }).eq("id", id);

    setProgress(25);

    const elements = referenceImageUrls.length > 0
      ? [{
          reference_image_urls: referenceImageUrls,
          ...(frontalUrl ? { frontal_image_url: frontalUrl } : {}),
        }]
      : undefined;

    const resolvedVideoUrl = project?.video_url || videoUrl;

    if (elements && elements.length > 0 && !frontalUrl) {
      setGenerating(false);
      setGenerationError("A frontal image is required when using product reference images. Please go back and add one.");
      toast({ variant: "destructive", title: "Missing frontal image", description: "A frontal image is required when using product reference images." });
      return;
    }

    try {
      const response = await supabase.functions.invoke("generate-video", {
        body: {
          projectId: id,
          prompt,
          videoUrl: resolvedVideoUrl,
          elements,
        },
      });

      if (response.error) {
        const detail = response.data?.error || response.error.message || "Generation failed";
        throw new Error(detail);
      }

      setProgress(100);
      setProject(prev => prev ? { ...prev, status: "processing" as const } : prev);
      toast({
        title: "Generation submitted",
        description: "Video is being generated. Status will be checked automatically.",
      });
    } catch (err: any) {
      console.error("Generation error:", err);
      const msg = mapFalError(err.message || "An unexpected error occurred");
      setGenerationError(msg);
      toast({ variant: "destructive", title: "Generation failed", description: msg });
    } finally {
      setGenerating(false);
    }
  };

  // Check generation status
  const checkGenerationStatus = async () => {
    if (!id) return;
    setCheckingStatus(true);
    try {
      const { data: gens } = await supabase
        .from("generations")
        .select("id, settings")
        .eq("project_id", id)
        .order("started_at", { ascending: false })
        .limit(1);

      const settings = gens?.[0]?.settings as Record<string, unknown> | null;
      if (!gens || gens.length === 0 || !settings?.fal_request_id) return;

      const response = await supabase.functions.invoke("check-generation", {
        body: { generationId: gens[0].id },
      });

      if (response.error) {
        const detail = response.data?.error || response.error.message || "Status check failed";
        throw new Error(detail);
      }

      const result = response.data;
      if (result.status === "completed" && result.videoUrl) {
        setResultVideoUrl(result.videoUrl);
        setProject(prev => prev ? { ...prev, status: "completed" as const } : prev);
        toast({ title: "Video ready!", description: "Your generated video has been retrieved." });
      } else if (result.status === "failed") {
        const msg = mapFalError(result.error || "Generation failed");
        setGenerationError(msg);
        setProject(prev => prev ? { ...prev, status: "failed" as const } : prev);
        toast({ variant: "destructive", title: "Generation failed", description: msg });
      } else {
        toast({ title: "Still processing", description: "The video is not ready yet. Try again in a few minutes." });
      }
    } catch (err: any) {
      console.error("Check status error:", err);
      toast({ variant: "destructive", title: "Status check failed", description: err.message });
    } finally {
      setCheckingStatus(false);
    }
  };

  // Cancel generation
  const cancelGeneration = async () => {
    if (!id) return;
    try {
      const { data: gens } = await supabase
        .from("generations")
        .select("id")
        .eq("project_id", id)
        .order("started_at", { ascending: false })
        .limit(1);

      if (gens && gens.length > 0) {
        await supabase
          .from("generations")
          .update({
            status: "failed" as const,
            error_message: "Cancelled by user",
            completed_at: new Date().toISOString(),
          })
          .eq("id", gens[0].id);
      }

      await supabase
        .from("projects")
        .update({ status: "draft" as const })
        .eq("id", id);

      setProject(prev => prev ? { ...prev, status: "draft" as const } : prev);
      setGenerationError(null);
      setResultVideoUrl(null);
      toast({ title: "Generation cancelled" });
    } catch (err: any) {
      console.error("Cancel error:", err);
      toast({ variant: "destructive", title: "Cancel failed", description: err.message });
    }
  };

  // Auto-poll every 30s while project is processing
  useEffect(() => {
    if (project?.status !== "processing" || generating || resultVideoUrl) return;
    checkGenerationStatus();
    const interval = setInterval(() => {
      checkGenerationStatus();
    }, 30000);
    return () => clearInterval(interval);
  }, [project?.status, generating, resultVideoUrl]);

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
            onChange={e => {
              setProject(prev => prev ? { ...prev, name: e.target.value } : prev);
            }}
            onFocus={e => {
              if (/^Untitled Project\s*\d*$/.test(e.target.value)) {
                e.target.select();
              }
            }}
            onBlur={async () => {
              const trimmed = (project?.name || "").trim();
              if (!trimmed) {
                setProject(prev => prev ? { ...prev, name: originalName.current } : prev);
                await supabase.from("projects").update({ name: originalName.current }).eq("id", id!);
              } else if (trimmed !== originalName.current) {
                originalName.current = trimmed;
                setProject(prev => prev ? { ...prev, name: trimmed } : prev);
                await supabase.from("projects").update({ name: trimmed }).eq("id", id!);
              }
            }}
            className="max-w-xs border-none bg-transparent text-base font-medium focus-visible:ring-0"
          />
          <div className="ml-auto flex items-center gap-1">
            {STEPS.map((s) => (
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
        {marketplaceJob && (
          <div className="mb-6 mx-auto max-w-4xl rounded-lg border border-primary/20 bg-primary/5 p-4 flex items-center gap-3">
            <Briefcase className="h-5 w-5 text-primary shrink-0" />
            <div>
              <p className="text-sm font-medium">Marketplace Job: <span className="text-primary">{marketplaceJob.brand_name}</span></p>
              <p className="text-xs text-muted-foreground">Upload your video and generate the product placement.</p>
            </div>
          </div>
        )}

        {/* Step 1: Upload Video */}
        {step === 1 && (
          <div className="mx-auto max-w-4xl space-y-6">
            <div>
              <h2 className="text-xl font-semibold">Upload Video</h2>
              <p className="text-sm text-muted-foreground">Upload a video clip (MP4/MOV, 3-10s, 720-2160px resolution).</p>
            </div>

            {!videoUrl ? (
              <label className="flex aspect-video cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-border bg-muted/30 transition-colors hover:border-primary/50 hover:bg-muted/50">
                <Upload className="mb-3 h-10 w-10 text-muted-foreground/50" />
                <span className="text-sm font-medium">Drop a video file or click to browse</span>
                <span className="text-xs text-muted-foreground">MP4, MOV — max 200MB, 3-10 seconds</span>
                <input type="file" accept="video/mp4,video/quicktime" className="hidden" onChange={e => e.target.files?.[0] && handleVideoUpload(e.target.files[0])} />
              </label>
            ) : (
              <div className="space-y-4">
                <div className="overflow-hidden rounded-xl border border-border bg-card">
                  <video src={videoUrl} controls className="w-full" />
                </div>
                <Button variant="outline" onClick={() => { setVideoUrl(null); setVideoFile(null); }}>
                  Replace Video
                </Button>
              </div>
            )}

            <div className="flex justify-end">
              <Button onClick={() => setStep(2)} disabled={!videoUrl} className="gap-2">
                Next: Product Asset <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        )}

        {/* Step 2: Product Asset */}
        {step === 2 && (
          <div className="mx-auto max-w-4xl space-y-6">
            <div>
              <h2 className="text-xl font-semibold">Product Asset</h2>
              <p className="text-sm text-muted-foreground">
                Upload product reference and frontal images, or generate new assets with AI.
              </p>
            </div>

            <div className="grid gap-6 md:grid-cols-2">
              {/* Left column: Manual uploads */}
              <div className="space-y-4">
                <Card>
                  <CardHeader><CardTitle className="text-sm">Reference Images (Element)</CardTitle></CardHeader>
                  <CardContent className="space-y-3">
                    <div className="grid grid-cols-2 gap-2">
                      {elementImages.map((img, i) => (
                        <div key={i} className="group relative">
                          <img src={img.preview} alt={`Element ${i + 1}`} className="aspect-square rounded-lg object-cover" />
                          <button
                            onClick={() => removeElementImage(i)}
                            className="absolute right-1 top-1 rounded-full bg-destructive p-1 text-destructive-foreground opacity-0 transition-opacity group-hover:opacity-100"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </div>
                      ))}
                      {elementImages.length < 4 && (
                        <label className="flex aspect-square cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed border-border hover:border-primary/50">
                          <ImagePlus className="mb-1 h-6 w-6 text-muted-foreground/50" />
                          <span className="text-[10px] text-muted-foreground">Add image</span>
                          <input type="file" accept="image/*" className="hidden" onChange={e => e.target.files?.[0] && addElementImage(e.target.files[0])} />
                        </label>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground">Up to 4 reference images for @Element1</p>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader><CardTitle className="text-sm">Frontal Image (Optional)</CardTitle></CardHeader>
                  <CardContent>
                    {!frontalImage ? (
                      <label className="flex h-24 cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed border-border hover:border-primary/50">
                        <ImagePlus className="mb-1 h-5 w-5 text-muted-foreground/50" />
                        <span className="text-xs text-muted-foreground">Front-facing product shot</span>
                        <input type="file" accept="image/*" className="hidden" onChange={e => e.target.files?.[0] && handleFrontalImage(e.target.files[0])} />
                      </label>
                    ) : (
                      <div className="space-y-2">
                        <img src={frontalImage.preview} alt="Frontal" className="h-24 rounded-lg object-cover" />
                        <Button variant="outline" size="sm" onClick={() => setFrontalImage(null)}>Replace</Button>
                      </div>
                    )}
                  </CardContent>
                </Card>
              </div>

              {/* Right column: AI image generation */}
              <Card>
                <CardHeader>
                  <CardTitle className="text-sm flex items-center gap-2">
                    <Wand2 className="h-4 w-4 text-primary" />
                    Generate with AI
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="space-y-2">
                    <Label className="text-xs">Source Image (optional)</Label>
                    {!aiSourceImage ? (
                      <label className="flex h-20 cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed border-border hover:border-primary/50">
                        <ImagePlus className="mb-1 h-5 w-5 text-muted-foreground/50" />
                        <span className="text-[10px] text-muted-foreground">Upload product to edit</span>
                        <input type="file" accept="image/*" className="hidden" onChange={e => {
                          const f = e.target.files?.[0];
                          if (f) setAiSourceImage({ file: f, preview: URL.createObjectURL(f) });
                        }} />
                      </label>
                    ) : (
                      <div className="flex items-center gap-2">
                        <img src={aiSourceImage.preview} alt="Source" className="h-16 w-16 rounded-lg object-cover" />
                        <Button variant="ghost" size="sm" onClick={() => setAiSourceImage(null)}>
                          <X className="h-4 w-4" />
                        </Button>
                      </div>
                    )}
                  </div>

                  <div className="space-y-2">
                    <Label className="text-xs">Prompt</Label>
                    <Textarea
                      value={aiPrompt}
                      onChange={e => setAiPrompt(e.target.value)}
                      placeholder="e.g. Generate a clean product shot of this soda can on a white background"
                      rows={3}
                      className="text-sm"
                    />
                  </div>

                  <Button
                    onClick={handleGenerateAiImage}
                    disabled={generatingAiImage || !aiPrompt.trim()}
                    className="w-full gap-2"
                    size="sm"
                  >
                    {generatingAiImage ? (
                      <><Loader2 className="h-4 w-4 animate-spin" /> Generating...</>
                    ) : (
                      <><Wand2 className="h-4 w-4" /> Generate Image</>
                    )}
                  </Button>

                  {aiGeneratedPreview && (
                    <div className="space-y-3">
                      <div className="overflow-hidden rounded-lg border border-primary/30">
                        <img src={aiGeneratedPreview} alt="AI Generated" className="w-full" />
                      </div>
                      <div className="flex gap-2">
                        <Button size="sm" variant="outline" onClick={addAiImageAsElement} disabled={elementImages.length >= 4} className="flex-1 gap-1 text-xs">
                          <ImagePlus className="h-3 w-3" /> Add as Reference
                        </Button>
                        <Button size="sm" variant="outline" onClick={setAiImageAsFrontal} className="flex-1 gap-1 text-xs">
                          <Package className="h-3 w-3" /> Set as Frontal
                        </Button>
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>

            <div className="flex justify-between">
              <Button variant="outline" onClick={() => setStep(1)} className="gap-2"><ArrowLeft className="h-4 w-4" /> Back</Button>
              <Button onClick={() => setStep(3)} className="gap-2">Next: Placement Prompt <ArrowRight className="h-4 w-4" /></Button>
            </div>
          </div>
        )}

        {/* Step 3: Placement Prompt */}
        {step === 3 && (
          <div className="mx-auto max-w-4xl space-y-6">
            <div>
              <h2 className="text-xl font-semibold">Placement Prompt</h2>
              <p className="text-sm text-muted-foreground">
                Annotate the video to mark product placement and generate a prompt for the AI model.
              </p>
            </div>

            {/* Read-only product asset thumbnails */}
            {(elementImages.length > 0 || frontalImage) && (
              <Card>
                <CardContent className="p-4">
                  <div className="flex items-center gap-3 flex-wrap">
                    <span className="text-xs font-medium text-muted-foreground">Product Assets:</span>
                    {elementImages.map((img, i) => (
                      <img key={i} src={img.preview} alt={`Element ${i + 1}`} className="h-10 w-10 rounded object-cover border border-border" />
                    ))}
                    {frontalImage && (
                      <img src={frontalImage.preview} alt="Frontal" className="h-10 w-10 rounded object-cover border border-primary/50" />
                    )}
                    <Button variant="ghost" size="sm" className="text-xs text-primary" onClick={() => setStep(2)}>
                      Edit Assets
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )}

            <div className="grid gap-6 md:grid-cols-2">
              {/* Left column: Video annotator */}
              <div className="space-y-4">
                {videoUrl && (
                  <div>
                    <Label className="text-sm font-medium mb-2 block">Video — Annotate Placement Area</Label>
                    <VideoAnnotator
                      videoUrl={project?.video_url || videoUrl}
                      onAnnotationChange={setAnnotation}
                    />
                    <p className="text-xs text-muted-foreground mt-1">
                      Draw on the video to mark where the product should appear.
                    </p>
                  </div>
                )}
              </div>

              {/* Right column: Prompt */}
              <div className="space-y-4">
                <div className="space-y-2">
                  <Label>Prompt</Label>
                  <Textarea
                    value={prompt}
                    onChange={e => setPrompt(e.target.value)}
                    placeholder="e.g. Place the product from @Element1 on the table, matching the scene lighting"
                    rows={4}
                  />
                  <p className="text-xs text-muted-foreground">
                    Use @Element1 to reference your product images. Use @Video1 to reference the video.
                  </p>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={generatingPrompt}
                    onClick={async () => {
                      setGeneratingPrompt(true);
                      try {
                        const { data, error } = await supabase.functions.invoke("generate-prompt", {
                          body: {
                            annotation,
                            model: project?.model || "kling",
                            hasElementImages: elementImages.length > 0,
                            hasFrontalImage: !!frontalImage,
                            videoUrl: project?.video_url || videoUrl,
                          },
                        });
                        if (error) throw error;
                        if (data?.prompt) setPrompt(data.prompt);
                        toast({ title: "Prompt generated", description: "You can edit the prompt before generating." });
                      } catch (err: any) {
                        toast({ variant: "destructive", title: "Prompt generation failed", description: err.message });
                      } finally {
                        setGeneratingPrompt(false);
                      }
                    }}
                    className="gap-1.5"
                  >
                    <Wand2 className="h-3.5 w-3.5" />
                    {generatingPrompt ? "Generating..." : "Generate Prompt with AI"}
                  </Button>
                </div>
              </div>
            </div>

            <div className="flex justify-between">
              <Button variant="outline" onClick={() => setStep(2)} className="gap-2"><ArrowLeft className="h-4 w-4" /> Back</Button>
              <Button onClick={() => setStep(4)} disabled={!prompt} className="gap-2">Next: Generate <ArrowRight className="h-4 w-4" /></Button>
            </div>
          </div>
        )}

        {/* Step 4: Generate */}
        {step === 4 && (
          <div className="mx-auto max-w-3xl space-y-6">
            <div>
              <h2 className="text-xl font-semibold">Generate & Review</h2>
              <p className="text-sm text-muted-foreground">Submit for AI-powered video editing via Kling O3.</p>
            </div>

            <Card>
              <CardContent className="p-6">
                <div className="grid gap-4 md:grid-cols-3">
                  <div>
                    <Label className="text-xs text-muted-foreground">Video</Label>
                    <p className="text-sm font-medium">{videoUrl ? "✓ Uploaded" : "Not uploaded"}</p>
                  </div>
                  <div>
                    <Label className="text-xs text-muted-foreground">Elements</Label>
                    <p className="text-sm font-medium">{elementImages.length} image(s)</p>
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
                    <p className="font-medium">Generating video with Kling O3...</p>
                    <p className="text-sm text-muted-foreground">This may take 2-5 minutes</p>
                  </div>
                  <Progress value={progress} className="max-w-md mx-auto" />
                  <p className="text-xs text-muted-foreground font-mono">{progress}%</p>
                </CardContent>
              </Card>
            ) : generationError ? (
              <Card className="border-destructive/50">
                <CardContent className="p-6 space-y-4">
                  <div className="flex items-center gap-3 text-destructive">
                    <AlertCircle className="h-5 w-5" />
                    <p className="font-medium">Generation Failed</p>
                  </div>
                  <p className="text-sm text-muted-foreground">{generationError}</p>
                  <Button onClick={() => { setGenerationError(null); handleGenerate(); }} className="gap-2">
                    <Sparkles className="h-4 w-4" /> Try Again
                  </Button>
                </CardContent>
              </Card>
            ) : resultVideoUrl ? (
              <Card>
                <CardContent className="p-6 space-y-4">
                  <div className="flex items-center gap-2 text-primary">
                    <Check className="h-5 w-5" />
                    <p className="font-medium">Video Generated!</p>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <p className="text-sm font-medium text-muted-foreground">Before</p>
                      <div className="overflow-hidden rounded-lg border border-border">
                        <video src={videoUrl!} controls className="w-full" />
                      </div>
                    </div>
                    <div className="space-y-2">
                      <p className="text-sm font-medium text-primary">After</p>
                      <div className="overflow-hidden rounded-lg border border-primary/30">
                        <video src={resultVideoUrl} controls className="w-full" />
                      </div>
                    </div>
                  </div>
                  <div className="flex gap-3">
                    <Button asChild className="gap-2">
                      <a href={resultVideoUrl} download target="_blank" rel="noopener noreferrer">
                        <Download className="h-4 w-4" /> Download Video
                      </a>
                    </Button>
                    <Button variant="outline" onClick={() => { setResultVideoUrl(null); }}>
                      Generate Again
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ) : (
              <div className="flex flex-col items-center gap-4 py-8">
                {project?.status === "processing" ? (
                  <>
                    <div className="h-8 w-8 mx-auto animate-spin rounded-full border-4 border-primary border-t-transparent" />
                    <div className="text-center space-y-2">
                      <p className="font-medium">Video is being generated...</p>
                      <p className="text-sm text-muted-foreground">Checking status automatically every 30 seconds.</p>
                    </div>
                    <div className="flex gap-2">
                      <Button variant="outline" size="sm" onClick={checkGenerationStatus} disabled={checkingStatus} className="gap-2">
                        <RefreshCw className={`h-4 w-4 ${checkingStatus ? "animate-spin" : ""}`} /> {checkingStatus ? "Checking..." : "Check Now"}
                      </Button>
                      <Button variant="outline" size="sm" onClick={cancelGeneration} className="gap-2 text-destructive border-destructive/50 hover:bg-destructive/10">
                        <X className="h-4 w-4" /> Cancel Generation
                      </Button>
                    </div>
                  </>
                ) : (
                  <>
                    <Button size="lg" onClick={handleGenerate} disabled={!videoUrl || !prompt} className="gap-2 px-8">
                      <Sparkles className="h-5 w-5" /> Generate Video
                    </Button>
                    <p className="text-xs text-muted-foreground">Kling O3 will edit your video based on the prompt and reference elements</p>
                  </>
                )}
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
