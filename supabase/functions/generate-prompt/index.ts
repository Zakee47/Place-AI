import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

function describePosition(x: number, y: number, w: number, h: number): string {
  const cx = x + w / 2;
  const cy = y + h / 2;
  const horiz = cx < 0.33 ? "left" : cx > 0.66 ? "right" : "center";
  const vert = cy < 0.33 ? "top" : cy > 0.66 ? "bottom" : "middle";
  const size = w * h;
  const sizeDesc = size > 0.25 ? "large" : size > 0.1 ? "medium" : "small";
  return `${vert}-${horiz} of the frame, covering a ${sizeDesc} area (approximately ${Math.round(w * 100)}% × ${Math.round(h * 100)}% of the frame)`;
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { annotation, model, hasElementImages, hasFrontalImage, userContext, videoUrl } =
      await req.json();

    const aiGatewayUrl = Deno.env.get("AI_GATEWAY_URL");
    if (!aiGatewayUrl) throw new Error("AI_GATEWAY_URL is not configured");
    const aiApiKey = Deno.env.get("AI_API_KEY");
    if (!aiApiKey) throw new Error("AI_API_KEY is not configured");

    // Build position description from annotation
    let positionDesc = "the user did not annotate a specific region";
    if (annotation) {
      if (annotation.type === "box") {
        positionDesc = describePosition(
          annotation.x,
          annotation.y,
          annotation.width,
          annotation.height
        );
      } else if (annotation.type === "freehand" && annotation.boundingBox) {
        const bb = annotation.boundingBox;
        positionDesc = describePosition(bb.x, bb.y, bb.width, bb.height);
      }
    }

    const modelName = (model || "kling").toLowerCase();

    let modelRules = "";
    if (modelName === "kling") {
      modelRules = `Rules for the Kling model:
- Use @Element1 to reference uploaded product images
- Use @Video1 to reference the source video
- Describe the placement location, lighting match, and natural integration
- Keep the prompt under 200 words
- The prompt should be direct and descriptive, not conversational`;
    }

    const systemPrompt = `You are a prompt engineer for AI video editing models.
You will be given a video and an annotation marking where a product should be placed.

First, analyze the video to understand:
- The scene content, environment, and setting
- Lighting conditions (direction, color temperature, intensity)
- Surface types and textures at the annotated region
- Camera movement and angle
- Any objects already present in the annotated area

Then, generate a concise, effective prompt that leverages this scene understanding to describe how the product should be naturally integrated at the annotated position.

${modelRules}

Context:
- The user has ${hasElementImages ? "uploaded product reference images (available as @Element1)" : "NOT uploaded any product reference images"}
- The user has ${hasFrontalImage ? "uploaded a frontal product image" : "NOT uploaded a frontal product image"}
- Annotated region: ${positionDesc}
${userContext ? `- Additional user instructions: ${userContext}` : ""}

Return ONLY the prompt text, nothing else. No explanations, no markdown.`;

    // Build multimodal user content
    const userContent: any[] = [];
    if (videoUrl) {
      userContent.push({
        type: "video_url",
        video_url: { url: videoUrl },
      });
    }
    userContent.push({
      type: "text",
      text: "Analyze the video and generate the video editing prompt based on the annotation and context provided.",
    });

    const response = await fetch(
      aiGatewayUrl,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${aiApiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "google/gemini-3-flash-preview",
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: userContent },
          ],
        }),
      }
    );

    if (!response.ok) {
      if (response.status === 429) {
        return new Response(
          JSON.stringify({ error: "Rate limit exceeded. Please try again shortly." }),
          { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      if (response.status === 402) {
        return new Response(
          JSON.stringify({ error: "AI credits exhausted. Please add credits." }),
          { status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      const text = await response.text();
      console.error("AI gateway error:", response.status, text);
      throw new Error("AI gateway error");
    }

    const data = await response.json();
    const prompt =
      data.choices?.[0]?.message?.content?.trim() || "Place the product naturally in the scene.";

    return new Response(JSON.stringify({ prompt }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("generate-prompt error:", e);
    return new Response(
      JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
