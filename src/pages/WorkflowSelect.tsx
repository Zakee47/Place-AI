import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { AppHeader } from "@/components/AppHeader";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { Film, Scissors, ArrowRight } from "lucide-react";

export default function WorkflowSelect() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [projectName, setProjectName] = useState("");
  const [selecting, setSelecting] = useState(false);

  useEffect(() => {
    if (!id) return;
    supabase
      .from("projects")
      .select("name, workflow")
      .eq("id", id)
      .single()
      .then(({ data, error }) => {
        if (error || !data) {
          toast({ variant: "destructive", title: "Project not found" });
          navigate("/dashboard");
          return;
        }
        // If workflow already chosen, go straight to studio
        if ((data as any).workflow) {
          navigate(`/studio/${id}`, { replace: true });
          return;
        }
        setProjectName(data.name);
      });
  }, [id]);

  const selectClip = async () => {
    if (selecting || !id) return;
    setSelecting(true);
    await supabase
      .from("projects")
      .update({ workflow: "clip" } as any)
      .eq("id", id);
    navigate(`/studio/${id}`);
  };

  const selectEditor = async () => {
    if (selecting || !id) return;
    setSelecting(true);
    await supabase
      .from("projects")
      .update({ workflow: "editor" } as any)
      .eq("id", id);
    navigate(`/editor/${id}`);
  };

  return (
    <div className="min-h-screen bg-background">
      <AppHeader />
      <div className="container mx-auto max-w-3xl px-4 py-16">
        <div className="mb-10 text-center">
          <h1 className="text-3xl font-bold tracking-tight">Choose Your Workflow</h1>
          <p className="mt-2 text-muted-foreground">
            How would you like to work on{" "}
            <span className="font-medium text-foreground">{projectName || "this project"}</span>?
          </p>
        </div>

        <div className="grid gap-6 sm:grid-cols-2">
          {/* Video Clip */}
          <Card
            className="group relative cursor-pointer border-2 transition-all hover:border-primary hover:shadow-lg hover:shadow-primary/10"
            onClick={selectClip}
          >
            <CardContent className="flex flex-col items-center p-8 text-center">
              <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-xl bg-primary/10">
                <Film className="h-7 w-7 text-primary" />
              </div>
              <h2 className="mb-2 text-xl font-semibold">Video Clip</h2>
              <p className="mb-6 text-sm text-muted-foreground">
                Upload a short 3-10s clip and generate AI product placement
              </p>
              <Button
                size="sm"
                className="gap-1.5"
                disabled={selecting}
                onClick={(e) => {
                  e.stopPropagation();
                  selectClip();
                }}
              >
                Get Started <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </CardContent>
          </Card>

          {/* Video Editor */}
          <Card
            className="group relative cursor-pointer border-2 transition-all hover:border-primary hover:shadow-lg hover:shadow-primary/10"
            onClick={selectEditor}
          >
            <CardContent className="flex flex-col items-center p-8 text-center">
              <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-xl bg-primary/10">
                <Scissors className="h-7 w-7 text-primary" />
              </div>
              <h2 className="mb-2 text-xl font-semibold">Video Editor</h2>
              <p className="mb-6 text-sm text-muted-foreground">
                AI-powered video analysis with smart placement detection
              </p>
              <Button
                size="sm"
                className="gap-1.5"
                disabled={selecting}
                onClick={(e) => {
                  e.stopPropagation();
                  selectEditor();
                }}
              >
                Get Started <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
