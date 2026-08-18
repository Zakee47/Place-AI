import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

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
    const { mode, videoUrl, productDescription, messages, productContext, productImageUrls } = await req.json();

    const aiGatewayUrl = Deno.env.get("AI_GATEWAY_URL");
    if (!aiGatewayUrl) throw new Error("AI_GATEWAY_URL is not configured");
    const aiApiKey = Deno.env.get("AI_API_KEY");
    if (!aiApiKey) throw new Error("AI_API_KEY is not configured");

    if (!videoUrl) {
      return new Response(JSON.stringify({ error: "videoUrl is required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (mode === "scan") {
      // Scan mode: structured output via tool calling
      const hasProductImages = Array.isArray(productImageUrls) && productImageUrls.length > 0;
      const systemPrompt = `You are a video analysis expert specializing in product placement opportunities.
Analyze the provided video and identify segments where a product could be naturally placed.
${hasProductImages ? "You can see the actual product in the attached images. Consider its size, shape, color, and style when proposing placements — ensure the surface and context match the product dimensions and aesthetic." : ""}
Look for:
- Stable flat surfaces (tables, desks, counters, shelves) that match the product's size
- Low-motion segments where placement would look natural
- High-engagement moments that maximize visibility
- Areas with good lighting and clear visibility
${productDescription ? `The product being placed is: ${productDescription}` : ""}
Identify 3-8 placement opportunities with precise timestamps.`;

      const userContent: any[] = [
        { type: "video_url", video_url: { url: videoUrl } },
      ];
      if (hasProductImages) {
        for (const imgUrl of productImageUrls) {
          userContent.push({ type: "image_url", image_url: { url: imgUrl } });
        }
      }
      userContent.push({
        type: "text",
        text: `Analyze this video and identify the best product placement opportunities.${hasProductImages ? " The product images are attached — consider the product's physical dimensions, shape, and style when evaluating surfaces and scenes." : ""} Return structured proposals with timestamps, confidence scores, and reasoning.`,
      });

      const response = await fetch(aiGatewayUrl, {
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
          tools: [
            {
              type: "function",
              function: {
                name: "placement_proposals",
                description: "Return product placement proposals with timestamps and confidence scores.",
                parameters: {
                  type: "object",
                  properties: {
                    proposals: {
                      type: "array",
                      items: {
                        type: "object",
                        properties: {
                          timestamp_start: {
                            type: "string",
                            description: "Start time in MM:SS format",
                          },
                          timestamp_end: {
                            type: "string",
                            description: "End time in MM:SS format",
                          },
                          confidence: {
                            type: "number",
                            description: "Confidence score 0-100",
                          },
                          reasoning: {
                            type: "string",
                            description: "Brief explanation of why this segment is suitable for product placement",
                          },
                        },
                        required: ["timestamp_start", "timestamp_end", "confidence", "reasoning"],
                      },
                    },
                  },
                  required: ["proposals"],
                },
              },
            },
          ],
          tool_choice: { type: "function", function: { name: "placement_proposals" } },
        }),
      });

      if (!response.ok) {
        if (response.status === 429) {
          return new Response(JSON.stringify({ error: "Rate limit exceeded. Please try again shortly." }), {
            status: 429,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }
        if (response.status === 402) {
          return new Response(JSON.stringify({ error: "AI credits exhausted. Please add credits." }), {
            status: 402,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }
        const errText = await response.text();
        console.error("AI gateway scan error:", response.status, errText);
        throw new Error("AI gateway error during video scan");
      }

      const data = await response.json();
      
      // Extract proposals from tool call response
      let proposals: any[] = [];
      const toolCalls = data.choices?.[0]?.message?.tool_calls;
      if (toolCalls && toolCalls.length > 0) {
        try {
          const args = JSON.parse(toolCalls[0].function.arguments);
          proposals = args.proposals || [];
        } catch {
          console.error("Failed to parse tool call arguments");
        }
      }

      // Fallback: try to parse from content if no tool calls
      if (proposals.length === 0 && data.choices?.[0]?.message?.content) {
        try {
          const content = data.choices[0].message.content;
          const parsed = JSON.parse(content);
          proposals = parsed.proposals || parsed || [];
        } catch {
          // Not JSON, ignore
        }
      }

      return new Response(JSON.stringify({ proposals }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    } else if (mode === "chat") {
      // Chat mode: streaming SSE
      const hasProductImages = Array.isArray(productImageUrls) && productImageUrls.length > 0;
      const systemPrompt = `You are an AI video analysis agent specializing in product placement.
You have analyzed a video and can discuss its content in detail.
${hasProductImages ? "You can see the actual product in the attached images. Use this visual context to give placement advice that accounts for the product's size, shape, color, and style." : ""}
Your role is to help the user identify the perfect segments for product placement.
You can reference specific timestamps in the video using the format [MM:SS].
${productContext ? `Product context: ${productContext}` : ""}
Keep responses concise and actionable. When suggesting timestamps, be specific.`;

      const initialUserContent: any[] = [
        { type: "video_url", video_url: { url: videoUrl } },
      ];
      if (hasProductImages) {
        for (const imgUrl of productImageUrls) {
          initialUserContent.push({ type: "image_url", image_url: { url: imgUrl } });
        }
      }
      initialUserContent.push({ type: "text", text: "I've uploaded a video and product images for analysis. I'll ask questions about it." });

      const chatMessages = [
        { role: "system", content: systemPrompt },
        { role: "user", content: initialUserContent },
        { role: "assistant", content: "I've reviewed your video. I can help you identify the best segments for product placement. What would you like to know?" },
        ...(messages || []),
      ];

      const response = await fetch(aiGatewayUrl, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${aiApiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "google/gemini-3-flash-preview",
          messages: chatMessages,
          stream: true,
        }),
      });

      if (!response.ok) {
        if (response.status === 429) {
          return new Response(JSON.stringify({ error: "Rate limit exceeded. Please try again shortly." }), {
            status: 429,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }
        if (response.status === 402) {
          return new Response(JSON.stringify({ error: "AI credits exhausted. Please add credits." }), {
            status: 402,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }
        const errText = await response.text();
        console.error("AI gateway chat error:", response.status, errText);
        throw new Error("AI gateway error during chat");
      }

      return new Response(response.body, {
        headers: { ...corsHeaders, "Content-Type": "text/event-stream" },
      });
    } else {
      return new Response(JSON.stringify({ error: "Invalid mode. Use 'scan' or 'chat'." }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
  } catch (e) {
    console.error("analyze-video error:", e);
    return new Response(
      JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
