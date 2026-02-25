import { Tables } from "@/integrations/supabase/types";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { format } from "date-fns";
import { AlertCircle, Image as ImageIcon } from "lucide-react";

type Generation = Tables<"generations">;
type Project = Tables<"projects">;
type MarketplaceJob = Tables<"marketplace_jobs">;

const statusColors: Record<string, string> = {
  draft: "bg-muted text-muted-foreground",
  processing: "bg-warning/20 text-warning",
  completed: "bg-success/20 text-success",
  failed: "bg-destructive/20 text-destructive",
};

function formatDuration(startedAt: string, completedAt: string | null): string | null {
  if (!completedAt) return null;
  const mins = Math.round((new Date(completedAt).getTime() - new Date(startedAt).getTime()) / 60000);
  if (mins < 60) return `${mins}m`;
  return `${Math.floor(mins / 60)}h ${mins % 60}m`;
}

export function getElementThumbnail(
  project: Project | undefined,
  job: MarketplaceJob | undefined,
  fallbackUrl?: string | null
): string | null {
  if (project) {
    const settings = project.settings as Record<string, any> | null;
    const urls = settings?.element_image_urls;
    if (Array.isArray(urls) && urls.length > 0) return urls[0];
    if (project.product_image_url) return project.product_image_url;
  }
  if (job?.product_image_url) return job.product_image_url;
  if (fallbackUrl) return fallbackUrl;
  return null;
}

interface Props {
  generation: Generation | null;
  project?: Project;
  job?: MarketplaceJob;
  storageFallbackUrl?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function GenerationDetailDialog({ generation, project, job, storageFallbackUrl, open, onOpenChange }: Props) {
  if (!generation) return null;

  const settings = project?.settings as Record<string, any> | null;
  const elementUrls: string[] = Array.isArray(settings?.element_image_urls) ? settings.element_image_urls
    : storageFallbackUrl ? [storageFallbackUrl] : [];
  const frontalUrl: string | null = settings?.frontal_image_url || null;
  const duration = formatDuration(generation.started_at, generation.completed_at);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Generation Details</DialogTitle>
        </DialogHeader>

        {/* Status / Meta */}
        <div className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm">
          <div className="flex items-center gap-2">
            <span className="text-muted-foreground">Status</span>
            <Badge variant="secondary" className={statusColors[generation.status]}>{generation.status}</Badge>
          </div>
          <div>
            <span className="text-muted-foreground">Model: </span>
            <span className="font-medium">{generation.model || "—"}</span>
          </div>
          <div>
            <span className="text-muted-foreground">Started: </span>
            <span>{format(new Date(generation.started_at), "MMM d, yyyy HH:mm")}</span>
          </div>
          <div>
            <span className="text-muted-foreground">
              {generation.completed_at ? "Completed: " : ""}
            </span>
            <span>
              {generation.completed_at
                ? `${format(new Date(generation.completed_at), "MMM d, yyyy HH:mm")}${duration ? ` (${duration})` : ""}`
                : "—"}
            </span>
          </div>
        </div>

        {/* Prompt */}
        <div className="space-y-1">
          <h4 className="text-sm font-medium text-muted-foreground">Prompt</h4>
          <p className="text-sm rounded-md bg-muted/50 p-3">{generation.prompt || "No prompt"}</p>
        </div>

        {/* Assets Used */}
        {(elementUrls.length > 0 || frontalUrl) && (
          <div className="space-y-2">
            <h4 className="text-sm font-medium text-muted-foreground">Assets Used</h4>
            <div className="flex flex-wrap gap-2">
              {elementUrls.map((url, i) => (
                <img key={i} src={url} alt={`Element ${i + 1}`} className="h-16 w-16 rounded-md object-cover border border-border" />
              ))}
              {frontalUrl && (
                <img src={frontalUrl} alt="Frontal" className="h-16 w-16 rounded-md object-cover border border-primary/30" />
              )}
            </div>
          </div>
        )}

        {/* Videos */}
        {(project?.video_url || generation.result_url) && (
          <div className="space-y-2">
            <h4 className="text-sm font-medium text-muted-foreground">Videos</h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {project?.video_url && (
                <div>
                  <p className="text-xs text-muted-foreground mb-1">Original</p>
                  <video src={project.video_url} controls className="w-full rounded-md border border-border" preload="metadata" />
                </div>
              )}
              {generation.result_url && (
                <div>
                  <p className="text-xs text-muted-foreground mb-1">Generated</p>
                  <video src={generation.result_url} controls className="w-full rounded-md border border-border" preload="metadata" />
                </div>
              )}
            </div>
          </div>
        )}

        {/* Error Details */}
        {generation.status === "failed" && generation.error_message && (
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>{generation.error_message}</AlertDescription>
          </Alert>
        )}

        {/* Marketplace Job */}
        {job && (
          <div className="space-y-1 rounded-md border border-border p-3">
            <h4 className="text-sm font-medium text-muted-foreground">Marketplace Job</h4>
            <div className="text-sm space-y-1">
              <p><span className="text-muted-foreground">Brand:</span> {job.brand_name}</p>
              <p><span className="text-muted-foreground">Product:</span> {job.product_name}</p>
              {job.budget && <p><span className="text-muted-foreground">Budget:</span> {job.budget}</p>}
              <p className="text-muted-foreground text-xs mt-1">{job.description}</p>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
