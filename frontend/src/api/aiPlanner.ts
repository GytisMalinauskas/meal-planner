import type { AiPlanGenerateRequest, AiPlanGenerateResponse } from "../types/aiPlanner";

export async function generateAiPlan(
  payload: AiPlanGenerateRequest
): Promise<AiPlanGenerateResponse> {
  const response = await fetch("/api/ai-planner/generate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    const text = await response.text();
    try {
      const parsed = JSON.parse(text) as { detail?: string };
      if (parsed.detail) throw new Error(parsed.detail);
    } catch (err) {
      if (err instanceof Error && err.message !== text && !err.message.includes("JSON")) {
        throw err;
      }
    }
    throw new Error(text || `API error: ${response.status}`);
  }
  return response.json() as Promise<AiPlanGenerateResponse>;
}
