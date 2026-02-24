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
    const { projectId, prompt, videoUrl, elements } = await req.json();

    if (!projectId || !prompt || !videoUrl) {
      return new Response(JSON.stringify({ error: "projectId, prompt, and videoUrl are required" }), {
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

    // Create generation record
    const { data: generation, error: genError } = await supabase
      .from("generations")
      .insert({
        project_id: projectId,
        user_id: "00000000-0000-0000-0000-000000000000",
        prompt,
        model: "kling-o3",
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

    await supabase.from("projects").update({ status: "processing" }).eq("id", projectId);

    // Build fal.ai request body
    const falBody: Record<string, unknown> = {
      prompt,
      video_url: videoUrl,
      keep_audio: true,
      shot_type: "customize",
    };

    if (elements && elements.length > 0) {
      falBody.elements = elements;
    }

    const FAL_MODEL_ID = "fal-ai/kling-video";
    const FAL_SUBPATH = "o3/standard/video-to-video/edit";

    console.log("Submitting to fal.ai queue:", JSON.stringify(falBody));

    // Submit to fal.ai queue (uses full path with subpath)
    const submitRes = await fetch(
      `https://queue.fal.run/${FAL_MODEL_ID}/${FAL_SUBPATH}`,
      {
        method: "POST",
        headers: {
          Authorization: `Key ${FAL_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(falBody),
      }
    );

    if (!submitRes.ok) {
      const errText = await submitRes.text();
      console.error("fal.ai submit error:", submitRes.status, errText);

      // Parse fal.ai error response for user-friendly message
      let userMessage = `fal.ai submission failed: ${submitRes.status}`;
      try {
        const errJson = JSON.parse(errText);
        if (errJson.detail && Array.isArray(errJson.detail)) {
          userMessage = errJson.detail.map((d: any) => d.msg).filter(Boolean).join("; ") || userMessage;
        } else if (errJson.message) {
          userMessage = errJson.message;
        } else if (errJson.error) {
          userMessage = typeof errJson.error === "string" ? errJson.error : JSON.stringify(errJson.error);
        }
      } catch {
        // Not JSON, use raw text if short enough
        if (errText.length < 500) userMessage = errText;
      }

      await supabase.from("generations").update({ status: "failed", error_message: userMessage, completed_at: new Date().toISOString() }).eq("id", generation.id);
      await supabase.from("projects").update({ status: "failed" }).eq("id", projectId);
      return new Response(JSON.stringify({ error: userMessage }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const submitData = await submitRes.json();
    const requestId = submitData.request_id;
    console.log("fal.ai request_id:", requestId);

    // Save request_id in generation settings — CRITICAL: check for errors
    const { error: saveError } = await supabase.from("generations").update({
      settings: { fal_request_id: requestId },
    }).eq("id", generation.id);

    if (saveError) {
      console.error("CRITICAL: Failed to save fal_request_id:", saveError);
      return new Response(JSON.stringify({ error: "Failed to save generation tracking ID. The generation may still complete on fal.ai but cannot be recovered." }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Poll for completion (max ~5 minutes)
    const maxPolls = 60;
    const pollInterval = 5000;
    let resultData = null;

    for (let i = 0; i < maxPolls; i++) {
      await new Promise((r) => setTimeout(r, pollInterval));

      const statusRes = await fetch(
        `https://queue.fal.run/${FAL_MODEL_ID}/requests/${requestId}/status`,
        {
          headers: { Authorization: `Key ${FAL_KEY}` },
        }
      );

      if (!statusRes.ok) {
        console.error("Poll status error:", statusRes.status);
        continue;
      }

      const statusData = await statusRes.json();
      console.log(`Poll ${i + 1}: status=${statusData.status}`);

      if (statusData.status === "COMPLETED") {
        // Fetch result
        const resultRes = await fetch(
          `https://queue.fal.run/${FAL_MODEL_ID}/requests/${requestId}`,
          {
            headers: { Authorization: `Key ${FAL_KEY}` },
          }
        );
        if (resultRes.ok) {
          resultData = await resultRes.json();
        }
        break;
      }

      if (statusData.status === "FAILED") {
        const rawErr = statusData.error;
        const errMsg = typeof rawErr === "string" ? rawErr : rawErr ? JSON.stringify(rawErr) : "Video generation failed";
        await supabase.from("generations").update({ status: "failed", error_message: errMsg, completed_at: new Date().toISOString() }).eq("id", generation.id);
        await supabase.from("projects").update({ status: "failed" }).eq("id", projectId);
        return new Response(JSON.stringify({ error: errMsg }), {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    }

    // FIX #1: If polling timed out, keep status as "processing" (fal.ai is still working)
    if (!resultData) {
      console.log("Polling timed out — fal.ai still processing. Keeping status as 'processing' for recovery via check-generation.");
      return new Response(JSON.stringify({
        status: "processing",
        generationId: generation.id,
        message: "Generation is taking longer than expected. Use Check Status to retrieve the video when ready.",
      }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // FIX #3: Validate video URL before marking as completed
    const videoResultUrl = resultData.video?.url;
    if (!videoResultUrl || typeof videoResultUrl !== "string") {
      console.error("No video URL in fal.ai response:", JSON.stringify(resultData));
      await supabase.from("generations").update({
        status: "failed",
        error_message: "No video URL in fal.ai response",
        completed_at: new Date().toISOString(),
      }).eq("id", generation.id);
      await supabase.from("projects").update({ status: "failed" }).eq("id", projectId);
      return new Response(JSON.stringify({ error: "No video URL in response from fal.ai" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    console.log("Result video URL:", videoResultUrl);

    // FIX #4: Merge settings with spread instead of overwriting
    const { data: currentGen } = await supabase.from("generations").select("settings").eq("id", generation.id).single();
    const existingSettings = (currentGen?.settings as Record<string, unknown>) || {};

    await supabase.from("generations").update({
      status: "completed",
      result_url: videoResultUrl,
      completed_at: new Date().toISOString(),
      settings: { ...existingSettings, fal_request_id: requestId, fal_result: resultData },
    }).eq("id", generation.id);

    await supabase.from("projects").update({ status: "completed" }).eq("id", projectId);

    return new Response(JSON.stringify({
      success: true,
      generationId: generation.id,
      videoUrl: videoResultUrl,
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
