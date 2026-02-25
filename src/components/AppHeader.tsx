import { Link, useNavigate } from "react-router-dom";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Button } from "@/components/ui/button";
import { Wand2, Plus } from "lucide-react";
import { NavLink } from "@/components/NavLink";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";

const ANON_USER_ID = "00000000-0000-0000-0000-000000000000";

export function AppHeader() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [creating, setCreating] = useState(false);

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

  return (
    <header className="sticky top-0 z-50 border-b border-border bg-background/80 backdrop-blur-xl">
      <div className="container mx-auto flex h-14 items-center justify-between px-4">
        <Link to="/dashboard" className="flex items-center gap-2 font-bold tracking-tight">
          <div className="flex h-7 w-7 items-center justify-center rounded-md bg-primary">
            <Wand2 className="h-3.5 w-3.5 text-primary-foreground" />
          </div>
          PlaceAI
        </Link>

        <div className="flex items-center gap-6">
          <nav className="flex items-center gap-1">
            <NavLink to="/dashboard" className="rounded-md px-3 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground" activeClassName="text-foreground bg-muted">Dashboard</NavLink>
            <NavLink to="/marketplace" className="rounded-md px-3 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground" activeClassName="text-foreground bg-muted">Marketplace</NavLink>
            <NavLink to="/settings" className="rounded-md px-3 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground" activeClassName="text-foreground bg-muted">Settings</NavLink>
          </nav>
          <Button size="sm" onClick={createProject} disabled={creating} className="gap-1.5">
            <Plus className="h-3.5 w-3.5" /> New Project
          </Button>
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}
