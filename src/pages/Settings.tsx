import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { AppHeader } from "@/components/AppHeader";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { BarChart3, Settings as SettingsIcon, Info } from "lucide-react";

export default function Settings() {
  const [defaultModel, setDefaultModel] = useState("kling");
  const [genCount, setGenCount] = useState(0);
  const [lastGenerated, setLastGenerated] = useState<string | null>(null);

  useEffect(() => {
    supabase.from("generations").select("id, started_at").order("started_at", { ascending: false })
      .then(({ data }) => {
        if (data) {
          setGenCount(data.length);
          if (data.length > 0) setLastGenerated(new Date(data[0].started_at).toLocaleDateString());
        }
      });
  }, []);

  return (
    <div className="min-h-screen bg-background">
      <AppHeader />
      <main className="container mx-auto max-w-2xl px-4 py-8 space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Settings</h1>
          <p className="text-sm text-muted-foreground">Application preferences</p>
        </div>

        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <SettingsIcon className="h-5 w-5 text-primary" />
              <CardTitle>General</CardTitle>
            </div>
            <CardDescription>Configure your workspace preferences</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label>Default AI Model</Label>
              <Select value={defaultModel} onValueChange={setDefaultModel}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="kling">Kling v1.5</SelectItem>
                  <SelectItem value="veo">Google Veo 2</SelectItem>
                  <SelectItem value="runway">Runway Gen-3</SelectItem>
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">This model will be pre-selected when creating new projects.</p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <BarChart3 className="h-5 w-5 text-primary" />
              <CardTitle>Usage</CardTitle>
            </div>
            <CardDescription>Your generation statistics</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="rounded-lg bg-muted p-4">
                <p className="text-2xl font-bold">{genCount}</p>
                <p className="text-xs text-muted-foreground">Total Generations</p>
              </div>
              <div className="rounded-lg bg-muted p-4">
                <p className="text-2xl font-bold">{lastGenerated || "—"}</p>
                <p className="text-xs text-muted-foreground">Last Generated</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Info className="h-5 w-5 text-primary" />
              <CardTitle>About</CardTitle>
            </div>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">
              AI Product Placement Studio — Seamlessly place products into video content using AI-powered scene analysis and compositing.
            </p>
            <p className="mt-2 text-xs text-muted-foreground">Version 1.0.0</p>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
