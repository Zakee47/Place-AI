import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { projectId, prompt, model, videoUrl, maskUrl, productImageUrl } = await req.json();

    if (!projectId || !prompt) {
      return new Response(JSON.stringify({ error: "projectId and prompt are required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseKey);

    // Create generation record
    const { data: generation, error: genError } = await supabase
      .from("generations")
      .insert({
        project_id: projectId,
        user_id: "00000000-0000-0000-0000-000000000000",
        prompt,
        model: model || "kling",
        status: "processing",
      })
      .select()
      .single();

    if (genError) {
      console.error("Failed to create generation:", genError);
      return new Response(JSON.stringify({ error: "Failed to create generation record" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Update project status
    await supabase.from("projects").update({ status: "processing" }).eq("id", projectId);

    // Call Lovable AI for scene analysis
    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) {
      await supabase.from("generations").update({ status: "failed", error_message: "AI API key not configured" }).eq("id", generation.id);
      await supabase.from("projects").update({ status: "failed" }).eq("id", projectId);
      return new Response(JSON.stringify({ error: "AI API key not configured" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const systemPrompt = `You are an AI video production assistant specializing in product placement. 
Analyze the scene described and generate a detailed description of how the product should be composited into the video.
Include details about: lighting direction, shadows, perspective matching, color grading adjustments, and blending technique.
Respond with a JSON object containing:
- "analysis": a detailed scene analysis
- "placement_instructions": step-by-step compositing instructions  
- "confidence_score": 0-100 rating of placement feasibility
- "suggested_adjustments": array of recommended tweaks`;

    const userPrompt = `Scene context: ${prompt}
Video URL: ${videoUrl || "not provided"}
Mask area: ${maskUrl ? "provided" : "not provided"}
Product image: ${productImageUrl ? "provided" : "not provided"}
Model requested: ${model || "kling"}

Analyze this scene and provide product placement instructions.`;

    const aiResponse = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-3-flash-preview",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
      }),
    });

    if (!aiResponse.ok) {
      const errText = await aiResponse.text();
      console.error("AI gateway error:", aiResponse.status, errText);
      
      const status = aiResponse.status;
      let errorMsg = "AI analysis failed";
      if (status === 429) errorMsg = "Rate limit exceeded, please try again later";
      if (status === 402) errorMsg = "AI credits exhausted, please add funds";

      await supabase.from("generations").update({ status: "failed", error_message: errorMsg, completed_at: new Date().toISOString() }).eq("id", generation.id);
      await supabase.from("projects").update({ status: "failed" }).eq("id", projectId);

      return new Response(JSON.stringify({ error: errorMsg }), {
        status: status === 429 ? 429 : status === 402 ? 402 : 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const aiData = await aiResponse.json();
    const aiContent = aiData.choices?.[0]?.message?.content || "No analysis generated";

    // Update generation as completed with AI analysis
    await supabase.from("generations").update({
      status: "completed",
      completed_at: new Date().toISOString(),
      settings: { ai_analysis: aiContent, model_used: model || "kling" },
    }).eq("id", generation.id);

    await supabase.from("projects").update({ status: "completed" }).eq("id", projectId);

    return new Response(JSON.stringify({
      success: true,
      generationId: generation.id,
      analysis: aiContent,
    }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("generate-video error:", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
