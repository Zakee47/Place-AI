import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { AppHeader } from "@/components/AppHeader";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import {
  Select, SelectTrigger, SelectContent, SelectItem, SelectValue,
} from "@/components/ui/select";
import {
  ArrowLeft, CheckCircle, Tag, DollarSign, FileText,
  Shield, MousePointerClick, Clock, Video,
} from "lucide-react";
import type { Json } from "@/integrations/supabase/types";

const ANON_USER_ID = "00000000-0000-0000-0000-000000000000";

interface MarketplaceJob {
  id: string;
  user_id: string;
  brand_name: string;
  product_name: string;
  product_image_url: string | null;
  additional_image_urls: Json;
  description: string;
  video_topic: string | null;
  deliverables: string | null;
  usage_rights: string | null;
  call_to_action: string | null;
  exclusivity: string | null;
  industry_category: string | null;
  budget: string | null;
  status: string;
  accepted_by: string | null;
  project_id: string | null;
  created_at: string;
}

export default function MarketplaceJobDetail() {
  const { jobId } = useParams<{ jobId: string }>();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [job, setJob] = useState<MarketplaceJob | null>(null);
  const [loading, setLoading] = useState(true);
  const [accepting, setAccepting] = useState(false);

  useEffect(() => {
    if (!jobId) return;
    supabase
      .from("marketplace_jobs")
      .select("*")
      .eq("id", jobId)
      .single()
      .then(({ data, error }) => {
        if (error || !data) {
          toast({ variant: "destructive", title: "Job not found" });
          navigate("/marketplace");
          return;
        }
        setJob(data as unknown as MarketplaceJob);
        setLoading(false);
      });
  }, [jobId]);

  const acceptJob = async () => {
    if (!job) return;
    setAccepting(true);

    // 1. Create project pre-filled with job data
    const { data: project, error: projErr } = await supabase
      .from("projects")
      .insert({
        user_id: ANON_USER_ID,
        name: `${job.brand_name} Placement`,
        prompt: job.description,
        product_image_url: job.product_image_url,
      })
      .select()
      .single();

    if (projErr || !project) {
      toast({ variant: "destructive", title: "Error", description: projErr?.message || "Could not create project" });
      setAccepting(false);
      return;
    }

    // 2. Update marketplace job
    await supabase
      .from("marketplace_jobs")
      .update({
        status: "in_progress",
        accepted_by: ANON_USER_ID,
        project_id: project.id,
      })
      .eq("id", job.id);

    toast({ title: "Job accepted!", description: "Your project has been created. Upload your video to get started." });
    navigate(`/project/${project.id}/workflow`);
  };

  const additionalImages: string[] = Array.isArray(job?.additional_image_urls)
    ? (job.additional_image_urls as string[])
    : [];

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

  if (!job) return null;

  const briefItems = [
    { icon: Video, label: "Video Topic", value: job.video_topic },
    { icon: FileText, label: "Deliverables", value: job.deliverables },
    { icon: Clock, label: "Usage Rights", value: job.usage_rights },
    { icon: MousePointerClick, label: "Call to Action", value: job.call_to_action },
    { icon: Shield, label: "Exclusivity", value: job.exclusivity },
  ];

  return (
    <div className="min-h-screen bg-background">
      <AppHeader />
      <div className="container mx-auto max-w-4xl px-4 py-8">
        <Button variant="ghost" onClick={() => navigate("/marketplace")} className="mb-6 gap-2">
          <ArrowLeft className="h-4 w-4" /> Back to Marketplace
        </Button>

        <div className="grid gap-8 lg:grid-cols-3">
          {/* Left: images */}
          <div className="space-y-4 lg:col-span-1">
            {job.product_image_url && (
              <div className="overflow-hidden rounded-xl border border-border">
                <img src={job.product_image_url} alt={job.product_name} className="w-full object-cover" />
              </div>
            )}
            {additionalImages.length > 0 && (
              <div className="grid grid-cols-2 gap-2">
                {additionalImages.map((url, i) => (
                  <div key={i} className="overflow-hidden rounded-lg border border-border">
                    <img src={url} alt={`Reference ${i + 1}`} className="aspect-square w-full object-cover" />
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Right: details */}
          <div className="space-y-6 lg:col-span-2">
            <div>
              <div className="mb-2 flex items-center gap-3">
                <Select
                  value={job.status}
                  onValueChange={async (value) => {
                    const { error } = await supabase
                      .from("marketplace_jobs")
                      .update({ status: value })
                      .eq("id", job.id);
                    if (error) {
                      toast({ variant: "destructive", title: "Failed to update status", description: error.message });
                    } else {
                      setJob({ ...job, status: value });
                      toast({ title: "Status updated", description: `Job status changed to ${value}` });
                    }
                  }}
                >
                  <SelectTrigger className="h-7 w-auto gap-1.5 rounded-full border-none px-2.5 py-0.5 text-xs font-semibold data-[status=open]:bg-green-500/15 data-[status=open]:text-green-700 data-[status=in_progress]:bg-blue-500/15 data-[status=in_progress]:text-blue-700 data-[status=completed]:bg-purple-500/15 data-[status=completed]:text-purple-700 data-[status=closed]:bg-muted data-[status=closed]:text-muted-foreground" data-status={job.status}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="open">open</SelectItem>
                    <SelectItem value="in_progress">in_progress</SelectItem>
                    <SelectItem value="completed">completed</SelectItem>
                    <SelectItem value="closed">closed</SelectItem>
                  </SelectContent>
                </Select>
                {job.industry_category && (
                  <span className="inline-flex items-center gap-1 text-sm text-muted-foreground">
                    <Tag className="h-3.5 w-3.5" /> {job.industry_category}
                  </span>
                )}
                {job.budget && (
                  <span className="inline-flex items-center gap-1 text-sm text-muted-foreground">
                    <DollarSign className="h-3.5 w-3.5" /> {job.budget}
                  </span>
                )}
              </div>
              <h1 className="text-2xl font-bold">{job.brand_name}</h1>
              <p className="text-lg text-muted-foreground">{job.product_name}</p>
            </div>

            <Card>
              <CardHeader><CardTitle className="text-base">Creative Brief</CardTitle></CardHeader>
              <CardContent className="space-y-2">
                <p className="text-sm whitespace-pre-wrap">{job.description}</p>
              </CardContent>
            </Card>

            <div className="grid gap-4 sm:grid-cols-2">
              {briefItems.map(item => item.value && (
                <Card key={item.label}>
                  <CardContent className="p-4">
                    <div className="mb-1 flex items-center gap-2 text-xs font-medium text-muted-foreground">
                      <item.icon className="h-3.5 w-3.5" /> {item.label}
                    </div>
                    <p className="text-sm">{item.value}</p>
                  </CardContent>
                </Card>
              ))}
            </div>

            {job.status === "open" && (
              <Button size="lg" onClick={acceptJob} disabled={accepting} className="gap-2 w-full sm:w-auto">
                <CheckCircle className="h-5 w-5" /> {accepting ? "Creating project..." : "Accept Job"}
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
