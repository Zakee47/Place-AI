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
    const { generationId } = await req.json();

    if (!generationId) {
      return new Response(JSON.stringify({ error: "generationId is required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const FAL_KEY = Deno.env.get("FAL_KEY");
    if (!FAL_KEY) {
      return new Response(JSON.stringify({ error: "FAL_KEY not configured" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseKey);

    // Look up the generation record
    const { data: generation, error: genError } = await supabase
      .from("generations")
      .select("*")
      .eq("id", generationId)
      .single();

    if (genError || !generation) {
      return new Response(JSON.stringify({ error: "Generation not found" }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Already completed?
    if (generation.status === "completed" && generation.result_url) {
      return new Response(JSON.stringify({
        status: "completed",
        videoUrl: generation.result_url,
      }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const settings = generation.settings as Record<string, unknown> | null;
    const falRequestId = settings?.fal_request_id as string | undefined;

    if (!falRequestId) {
      return new Response(JSON.stringify({ error: "No fal_request_id found for this generation" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const FAL_MODEL_ID = "fal-ai/kling-video";

    // Check status on fal.ai
    const statusRes = await fetch(
      `https://queue.fal.run/${FAL_MODEL_ID}/requests/${falRequestId}/status?logs=1`,
      { headers: { Authorization: `Key ${FAL_KEY}` } }
    );

    if (!statusRes.ok) {
      const errText = await statusRes.text();
      console.error("fal.ai status error:", statusRes.status, errText);
      return new Response(JSON.stringify({ error: `fal.ai status check failed: ${statusRes.status}` }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const statusData = await statusRes.json();
    console.log("fal.ai status:", statusData.status);

    if (statusData.status === "COMPLETED") {
      // Try to get result from status response directly, then response_url, then full subpath
      let resultData = statusData.response;

      if (!resultData) {
        // Try response_url first, then full subpath
        const urls = [
          statusData.response_url,
          `https://queue.fal.run/${FAL_MODEL_ID}/o3/standard/video-to-video/edit/requests/${falRequestId}`,
        ].filter(Boolean);

        for (const url of urls) {
          try {
            const res = await fetch(url, {
              method: "GET",
              headers: { Authorization: `Key ${FAL_KEY}` },
            });
            if (res.ok) {
              resultData = await res.json();
              break;
            }
            const errText = await res.text();
            console.error(`fal.ai result fetch error (${url}):`, res.status, errText);

            // If 422 validation error, this generation was submitted with invalid input — mark as failed
            if (res.status === 422) {
              let userMessage = "Generation failed due to invalid input";
              try {
                const errJson = JSON.parse(errText);
                if (errJson.detail && Array.isArray(errJson.detail)) {
                  userMessage = errJson.detail.map((d: any) => d.msg).filter(Boolean).join("; ") || userMessage;
                }
              } catch { /* use default */ }

              await supabase.from("generations").update({
                status: "failed",
                error_message: userMessage,
                completed_at: new Date().toISOString(),
              }).eq("id", generationId);
              await supabase.from("projects").update({ status: "failed" }).eq("id", generation.project_id);

              return new Response(JSON.stringify({ status: "failed", error: userMessage }), {
                headers: { ...corsHeaders, "Content-Type": "application/json" },
              });
            }
          } catch (fetchErr) {
            console.error("Fetch error:", fetchErr);
          }
        }
      }

      if (!resultData) {
        return new Response(JSON.stringify({ error: "Failed to retrieve result from fal.ai" }), {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const videoUrl = resultData?.video?.url || null;
      console.log("Retrieved video URL:", videoUrl);

      if (!videoUrl) {
        return new Response(JSON.stringify({ error: "No video URL in fal.ai response" }), {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      await supabase.from("generations").update({
        status: "completed",
        result_url: videoUrl,
        completed_at: new Date().toISOString(),
        settings: { ...settings, fal_result: resultData },
      }).eq("id", generationId);

      await supabase.from("projects").update({ status: "completed" }).eq("id", generation.project_id);

      return new Response(JSON.stringify({ status: "completed", videoUrl }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (statusData.status === "FAILED") {
      const rawErr = statusData.error;
      const errMsg = typeof rawErr === "string" ? rawErr : rawErr ? JSON.stringify(rawErr) : "Generation failed on fal.ai";
      await supabase.from("generations").update({
        status: "failed",
        error_message: errMsg,
        completed_at: new Date().toISOString(),
      }).eq("id", generationId);
      await supabase.from("projects").update({ status: "failed" }).eq("id", generation.project_id);

      return new Response(JSON.stringify({ status: "failed", error: errMsg }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Still in progress
    return new Response(JSON.stringify({
      status: "processing",
      falStatus: statusData.status,
    }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("check-generation error:", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
