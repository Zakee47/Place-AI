import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Tables } from "@/integrations/supabase/types";
import { AppHeader } from "@/components/AppHeader";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Plus, Video, Clock, FolderOpen, Trash2, RefreshCw, ChevronRight, ImageIcon } from "lucide-react";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { format } from "date-fns";
import { useToast } from "@/hooks/use-toast";
import { GenerationDetailDialog, getElementThumbnail } from "@/components/GenerationDetailDialog";

type Project = Tables<"projects">;
type Generation = Tables<"generations">;
type MarketplaceJob = Tables<"marketplace_jobs">;

const ANON_USER_ID = "00000000-0000-0000-0000-000000000000";

const statusColors: Record<string, string> = {
  draft: "bg-muted text-muted-foreground",
  processing: "bg-warning/20 text-warning",
  completed: "bg-success/20 text-success",
  failed: "bg-destructive/20 text-destructive",
};

export default function Dashboard() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [projects, setProjects] = useState<Project[]>([]);
  const [generations, setGenerations] = useState<Generation[]>([]);
  const [resultUrlMap, setResultUrlMap] = useState<Record<string, string>>({});
  const [projectMap, setProjectMap] = useState<Record<string, Project>>({});
  const [jobMap, setJobMap] = useState<Record<string, MarketplaceJob>>({});
  const [elementImageMap, setElementImageMap] = useState<Record<string, string>>({});
  const [selectedGen, setSelectedGen] = useState<Generation | null>(null);
  const [filter, setFilter] = useState("all");
  const [sort, setSort] = useState("newest");
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [checkingStatus, setCheckingStatus] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const fetchData = async () => {
      const [projRes, genRes] = await Promise.all([
        supabase.from("projects").select("*").order("updated_at", { ascending: false }),
        supabase.from("generations").select("*").order("started_at", { ascending: false }).limit(20),
      ]);
      if (projRes.data) {
        setProjects(projRes.data);

        // Fetch result URLs for completed projects
        const completedIds = projRes.data
          .filter(p => p.status === "completed")
          .map(p => p.id);

        if (completedIds.length > 0) {
          const { data: genData } = await supabase
            .from("generations")
            .select("project_id, result_url")
            .in("project_id", completedIds)
            .eq("status", "completed")
            .order("completed_at", { ascending: false });

          if (genData) {
            const map: Record<string, string> = {};
            for (const g of genData) {
              if (g.result_url && !map[g.project_id]) {
                map[g.project_id] = g.result_url;
              }
            }
            setResultUrlMap(map);
          }
        }
      }
      if (genRes.data) {
        setGenerations(genRes.data);

        // Build project & job lookup maps for history tab
        const projectIds = [...new Set(genRes.data.map(g => g.project_id))];
        if (projectIds.length > 0) {
          const [projLookup, jobLookup] = await Promise.all([
            supabase.from("projects").select("*").in("id", projectIds),
            supabase.from("marketplace_jobs").select("*").in("project_id", projectIds),
          ]);
          if (projLookup.data) {
            const pMap: Record<string, Project> = {};
            for (const p of projLookup.data) pMap[p.id] = p;
            setProjectMap(pMap);
          }
          if (jobLookup.data) {
            const jMap: Record<string, MarketplaceJob> = {};
            for (const j of jobLookup.data) {
              if (j.project_id) jMap[j.project_id] = j;
            }
            setJobMap(jMap);
          }

          // Storage fallback for projects missing element_image_urls
          if (projLookup.data) {
            const missingProjects = projLookup.data.filter(p => {
              const s = p.settings as Record<string, any> | null;
              return !s?.element_image_urls?.length && !p.product_image_url;
            });
            if (missingProjects.length > 0) {
              const elemMap: Record<string, string> = {};
              await Promise.all(missingProjects.map(async (p) => {
                const { data: files } = await supabase.storage
                  .from("products")
                  .list(`anon/${p.id}`, { limit: 5 });
                const elementFile = files?.find(f => f.name.startsWith("element_"));
                if (elementFile) {
                  const { data } = supabase.storage
                    .from("products")
                    .getPublicUrl(`anon/${p.id}/${elementFile.name}`);
                  elemMap[p.id] = data.publicUrl;
                }
              }));
              setElementImageMap(elemMap);
            }
          }
        }
      }
      setLoading(false);
    };
    fetchData();
  }, []);

  const createProject = async () => {
    if (creating) return;
    setCreating(true);
    const { count } = await supabase
      .from("projects")
      .select("id", { count: "exact", head: true })
      .like("name", "Untitled Project%");
    const nextNum = (count || 0) + 1;
    const { data, error } = await supabase
      .from("projects")
      .insert({ user_id: ANON_USER_ID, name: `Untitled Project ${nextNum}` })
      .select()
      .single();
    if (error) {
      toast({ variant: "destructive", title: "Error", description: error.message });
      setCreating(false);
    } else if (data) {
      navigate(`/project/${data.id}/workflow`);
    }
  };

  const deleteProject = async (projectId: string) => {
    // Clear foreign key reference from marketplace_jobs first
    const { error: clearError } = await supabase
      .from("marketplace_jobs")
      .update({ project_id: null })
      .eq("project_id", projectId);
    if (clearError) {
      toast({ variant: "destructive", title: "Error", description: clearError.message });
      return;
    }
    const { error } = await supabase.from("projects").delete().eq("id", projectId);
    if (error) {
      toast({ variant: "destructive", title: "Error", description: error.message });
    } else {
      setProjects(prev => prev.filter(p => p.id !== projectId));
      toast({ title: "Project deleted" });
    }
  };

  const checkGenerationStatus = async (projectId: string) => {
    setCheckingStatus(prev => ({ ...prev, [projectId]: true }));
    try {
      // Find the latest processing generation for this project
      const { data: gens } = await supabase
        .from("generations")
        .select("id")
        .eq("project_id", projectId)
        .eq("status", "processing")
        .order("started_at", { ascending: false })
        .limit(1);

      if (!gens || gens.length === 0) {
        toast({ title: "No processing generation found for this project" });
        return;
      }

      const response = await supabase.functions.invoke("check-generation", {
        body: { generationId: gens[0].id },
      });

      if (response.error) throw new Error(response.error.message);

      const result = response.data;
      if (result.status === "completed") {
        setProjects(prev => prev.map(p => p.id === projectId ? { ...p, status: "completed" as const } : p));
        toast({ title: "Video ready!", description: "Your generated video is available." });
      } else if (result.status === "failed") {
        setProjects(prev => prev.map(p => p.id === projectId ? { ...p, status: "failed" as const } : p));
        toast({ variant: "destructive", title: "Generation failed", description: result.error });
      } else {
        toast({ title: "Still processing", description: "The video is not ready yet. Try again in a few minutes." });
      }
    } catch (err: any) {
      toast({ variant: "destructive", title: "Error", description: err.message });
    } finally {
      setCheckingStatus(prev => ({ ...prev, [projectId]: false }));
    }
  };

  const filtered = projects.filter(p => filter === "all" || p.status === filter);
  const sorted = [...filtered].sort((a, b) => {
    if (sort === "newest") return new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime();
    return new Date(a.updated_at).getTime() - new Date(b.updated_at).getTime();
  });

  return (
    <div className="min-h-screen bg-background">
      <AppHeader />
      <main className="container mx-auto px-4 py-8">
        <Tabs defaultValue="projects">
          <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h1 className="text-2xl font-bold tracking-tight">Dashboard</h1>
              <p className="text-sm text-muted-foreground">Manage your product placement projects</p>
            </div>
            <div className="flex items-center gap-3">
              <TabsList>
                <TabsTrigger value="projects">Projects</TabsTrigger>
                <TabsTrigger value="history">History</TabsTrigger>
              </TabsList>
              <Button onClick={createProject} disabled={creating} className="gap-2">
                <Plus className="h-4 w-4" /> {creating ? "Creating…" : "New Project"}
              </Button>
            </div>
          </div>

          <TabsContent value="projects">
            <div className="mb-4 flex gap-3">
              <Select value={filter} onValueChange={setFilter}>
                <SelectTrigger className="w-36"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Status</SelectItem>
                  <SelectItem value="draft">Draft</SelectItem>
                  <SelectItem value="processing">Processing</SelectItem>
                  <SelectItem value="completed">Completed</SelectItem>
                  <SelectItem value="failed">Failed</SelectItem>
                </SelectContent>
              </Select>
              <Select value={sort} onValueChange={setSort}>
                <SelectTrigger className="w-36"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="newest">Newest First</SelectItem>
                  <SelectItem value="oldest">Oldest First</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {loading ? (
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {[1, 2, 3].map(i => (
                  <Card key={i} className="animate-pulse">
                    <CardContent className="p-0">
                      <div className="aspect-video bg-muted" />
                      <div className="p-4 space-y-2">
                        <div className="h-4 w-2/3 rounded bg-muted" />
                        <div className="h-3 w-1/3 rounded bg-muted" />
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            ) : sorted.length === 0 ? (
              <Card className="flex flex-col items-center justify-center py-16">
                <FolderOpen className="mb-4 h-12 w-12 text-muted-foreground/50" />
                <h3 className="mb-2 text-lg font-medium">No projects yet</h3>
                <p className="mb-6 text-sm text-muted-foreground">Create your first product placement project</p>
                <Button onClick={createProject} className="gap-2">
                  <Plus className="h-4 w-4" /> New Project
                </Button>
              </Card>
            ) : (
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {sorted.map(project => (
                  <Card
                    key={project.id}
                    className="cursor-pointer transition-shadow hover:shadow-lg hover:shadow-primary/5"
                    onClick={() => navigate((project as any).workflow ? `/studio/${project.id}` : `/project/${project.id}/workflow`)}
                  >
                    <CardContent className="p-0">
                      <div className="aspect-video bg-muted/50 flex items-center justify-center">
                        {resultUrlMap[project.id] ? (
                          <video
                            src={resultUrlMap[project.id]}
                            muted
                            className="w-full h-full object-cover"
                            preload="metadata"
                          />
                        ) : (
                          <Video className="h-8 w-8 text-muted-foreground/30" />
                        )}
                      </div>
                      <div className="p-4">
                        <div className="mb-2 flex items-center justify-between">
                          <h3 className="font-medium truncate cursor-pointer" onClick={() => navigate(`/studio/${project.id}`)}>{project.name}</h3>
                          <div className="flex items-center gap-2">
                            <Badge variant="secondary" className={statusColors[project.status]}>
                              {project.status}
                            </Badge>
                            {project.status === "processing" && (
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7 text-muted-foreground hover:text-primary"
                                disabled={checkingStatus[project.id]}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  checkGenerationStatus(project.id);
                                }}
                              >
                                <RefreshCw className={`h-4 w-4 ${checkingStatus[project.id] ? "animate-spin" : ""}`} />
                              </Button>
                            )}
                            <AlertDialog>
                              <AlertDialogTrigger asChild>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-7 w-7 text-muted-foreground hover:text-destructive"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <Trash2 className="h-4 w-4" />
                                </Button>
                              </AlertDialogTrigger>
                              <AlertDialogContent onClick={(e) => e.stopPropagation()}>
                                <AlertDialogHeader>
                                  <AlertDialogTitle>Delete project?</AlertDialogTitle>
                                  <AlertDialogDescription>
                                    This will permanently delete "{project.name}". This action cannot be undone.
                                  </AlertDialogDescription>
                                </AlertDialogHeader>
                                <AlertDialogFooter>
                                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                                  <AlertDialogAction
                                    onClick={() => deleteProject(project.id)}
                                    className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                                  >
                                    Delete
                                  </AlertDialogAction>
                                </AlertDialogFooter>
                              </AlertDialogContent>
                            </AlertDialog>
                          </div>
                        </div>
                        <p className="text-xs text-muted-foreground">
                          Updated {format(new Date(project.updated_at), "MMM d, yyyy")}
                        </p>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </TabsContent>

          <TabsContent value="history">
            {generations.length === 0 ? (
              <Card className="flex flex-col items-center justify-center py-16">
                <Clock className="mb-4 h-12 w-12 text-muted-foreground/50" />
                <h3 className="mb-2 text-lg font-medium">No generations yet</h3>
                <p className="text-sm text-muted-foreground">Your AI generation history will appear here</p>
              </Card>
            ) : (
              <div className="space-y-3">
                {generations.map(gen => {
                  const proj = projectMap[gen.project_id];
                  const job = jobMap[gen.project_id];
                  const thumb = getElementThumbnail(proj, job, elementImageMap[gen.project_id]);
                  return (
                    <Card
                      key={gen.id}
                      className="p-4 cursor-pointer transition-colors hover:bg-muted/30"
                      onClick={() => setSelectedGen(gen)}
                    >
                      <div className="flex items-center gap-3">
                        {/* Thumbnail */}
                        <div className="h-12 w-12 shrink-0 rounded-md bg-muted/50 flex items-center justify-center overflow-hidden border border-border">
                          {thumb ? (
                            <img src={thumb} alt="Element" className="h-full w-full object-cover" />
                          ) : (
                            <ImageIcon className="h-5 w-5 text-muted-foreground/40" />
                          )}
                        </div>
                        {/* Info */}
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium line-clamp-2">{gen.prompt || "No prompt"}</p>
                          <p className="text-xs text-muted-foreground">
                            {gen.model} · {format(new Date(gen.started_at), "MMM d, yyyy HH:mm")}
                            {proj ? ` · ${proj.name}` : ""}
                          </p>
                        </div>
                        {/* Status + chevron */}
                        <Badge variant="secondary" className={statusColors[gen.status]}>
                          {gen.status}
                        </Badge>
                        <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />
                      </div>
                    </Card>
                  );
                })}
              </div>
            )}

            <GenerationDetailDialog
              generation={selectedGen}
              project={selectedGen ? projectMap[selectedGen.project_id] : undefined}
              job={selectedGen ? jobMap[selectedGen.project_id] : undefined}
              storageFallbackUrl={selectedGen ? elementImageMap[selectedGen.project_id] : undefined}
              open={!!selectedGen}
              onOpenChange={(open) => { if (!open) setSelectedGen(null); }}
            />
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
}
