import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { AppHeader } from "@/components/AppHeader";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Plus, Briefcase, Tag, DollarSign } from "lucide-react";
import { AspectRatio } from "@/components/ui/aspect-ratio";

interface MarketplaceJob {
  id: string;
  brand_name: string;
  product_name: string;
  product_image_url: string | null;
  description: string;
  video_topic: string | null;
  industry_category: string | null;
  budget: string | null;
  status: string;
  created_at: string;
}

const CATEGORIES = [
  "All", "Beverages", "Tech", "Fashion", "Beauty", "Food", "Fitness",
  "Travel", "Gaming", "Home", "Finance", "Other",
];

export default function Marketplace() {
  const [jobs, setJobs] = useState<MarketplaceJob[]>([]);
  const [loading, setLoading] = useState(true);
  const [category, setCategory] = useState("All");
  const [statusFilter, setStatusFilter] = useState("open");

  useEffect(() => {
    const fetchJobs = async () => {
      setLoading(true);
      let query = supabase
        .from("marketplace_jobs")
        .select("id, brand_name, product_name, product_image_url, description, video_topic, industry_category, budget, status, created_at")
        .order("created_at", { ascending: false });

      if (statusFilter !== "all") query = query.eq("status", statusFilter);
      if (category !== "All") query = query.eq("industry_category", category);

      const { data } = await query;
      setJobs((data as MarketplaceJob[]) || []);
      setLoading(false);
    };
    fetchJobs();
  }, [category, statusFilter]);

  return (
    <div className="min-h-screen bg-background">
      <AppHeader />
      <div className="container mx-auto px-4 py-8">
        <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Marketplace</h1>
            <p className="text-muted-foreground">Browse product placement jobs from advertisers</p>
          </div>
          <Link to="/marketplace/new">
            <Button className="gap-2">
              <Plus className="h-4 w-4" /> Post a Job
            </Button>
          </Link>
        </div>

        <div className="mb-6 flex flex-wrap gap-3">
          <Select value={category} onValueChange={setCategory}>
            <SelectTrigger className="w-40">
              <SelectValue placeholder="Category" />
            </SelectTrigger>
            <SelectContent>
              {CATEGORIES.map(c => (
                <SelectItem key={c} value={c}>{c}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-36">
              <SelectValue placeholder="Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Status</SelectItem>
              <SelectItem value="open">Open</SelectItem>
              <SelectItem value="in_progress">In Progress</SelectItem>
              <SelectItem value="completed">Completed</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {loading ? (
          <div className="flex justify-center py-20">
            <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
          </div>
        ) : jobs.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <Briefcase className="mb-4 h-12 w-12 text-muted-foreground/40" />
            <h3 className="text-lg font-medium">No jobs found</h3>
            <p className="text-sm text-muted-foreground">Try adjusting your filters or post a new job.</p>
          </div>
        ) : (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {jobs.map(job => (
              <Link key={job.id} to={`/marketplace/${job.id}`}>
                <Card className="overflow-hidden transition-shadow hover:shadow-md">
                  {job.product_image_url && (
                    <AspectRatio ratio={16 / 9}>
                      <img
                        src={job.product_image_url}
                        alt={job.product_name}
                        className="h-full w-full object-cover"
                      />
                    </AspectRatio>
                  )}
                  <CardContent className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold leading-tight">{job.brand_name}</p>
                        <p className="text-sm text-muted-foreground">{job.product_name}</p>
                      </div>
                      <Badge variant={job.status === "open" ? "default" : "secondary"} className="shrink-0">
                        {job.status}
                      </Badge>
                    </div>
                    <p className="text-sm text-muted-foreground line-clamp-2">{job.description}</p>
                    <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
                      {job.industry_category && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5">
                          <Tag className="h-3 w-3" /> {job.industry_category}
                        </span>
                      )}
                      {job.budget && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5">
                          <DollarSign className="h-3 w-3" /> {job.budget}
                        </span>
                      )}
                    </div>
                  </CardContent>
                </Card>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
