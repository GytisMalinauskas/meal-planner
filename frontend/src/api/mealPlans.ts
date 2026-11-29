import type {
  MealPlanEntry,
  MealPlanEntryPayload,
  PlannerColumn,
  PlannerColumnPayload,
  SlotMode,
  SlotPlanMode,
} from "../types/mealPlan";

async function handleResponse<T>(response: Response): Promise<T> {
  if (!response.ok) {
    const text = await response.text();
    throw new Error(text || `API error: ${response.status}`);
  }
  return response.json() as Promise<T>;
}

export async function fetchColumns(): Promise<PlannerColumn[]> {
  const response = await fetch("/api/planner/columns");
  return handleResponse<PlannerColumn[]>(response);
}

export async function createColumn(payload: PlannerColumnPayload): Promise<PlannerColumn> {
  const response = await fetch("/api/planner/columns", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return handleResponse<PlannerColumn>(response);
}

export async function updateColumn(
  id: number,
  payload: Partial<PlannerColumnPayload>
): Promise<PlannerColumn> {
  const response = await fetch(`/api/planner/columns/${id}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return handleResponse<PlannerColumn>(response);
}

export async function deleteColumn(id: number): Promise<void> {
  const response = await fetch(`/api/planner/columns/${id}`, { method: "DELETE" });
  if (!response.ok) throw new Error(`API error: ${response.status}`);
}

export async function reorderColumns(columnIds: number[]): Promise<PlannerColumn[]> {
  const response = await fetch("/api/planner/columns/reorder", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ column_ids: columnIds }),
  });
  return handleResponse<PlannerColumn[]>(response);
}

export async function fetchEntries(
  startDate: string,
  endDate: string
): Promise<MealPlanEntry[]> {
  const params = new URLSearchParams({ start_date: startDate, end_date: endDate });
  const response = await fetch(`/api/planner/entries?${params.toString()}`);
  return handleResponse<MealPlanEntry[]>(response);
}

export async function createEntry(payload: MealPlanEntryPayload): Promise<MealPlanEntry> {
  const response = await fetch("/api/planner/entries", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return handleResponse<MealPlanEntry>(response);
}

export async function updateEntry(
  id: number,
  payload: Partial<MealPlanEntryPayload>
): Promise<MealPlanEntry> {
  const response = await fetch(`/api/planner/entries/${id}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return handleResponse<MealPlanEntry>(response);
}

export async function deleteEntry(id: number): Promise<void> {
  const response = await fetch(`/api/planner/entries/${id}`, { method: "DELETE" });
  if (!response.ok) throw new Error(`API error: ${response.status}`);
}

export async function clearEntries(
  startDate: string,
  endDate: string,
  columnId?: number
): Promise<{ deleted: number }> {
  const response = await fetch("/api/planner/entries/clear", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      start_date: startDate,
      end_date: endDate,
      column_id: columnId ?? null,
    }),
  });
  return handleResponse<{ deleted: number }>(response);
}

export async function restoreEntries(
  payloads: MealPlanEntryPayload[]
): Promise<MealPlanEntry[]> {
  const response = await fetch("/api/planner/entries/restore", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payloads),
  });
  return handleResponse<MealPlanEntry[]>(response);
}

export async function fetchSlotModes(
  startDate: string,
  endDate: string
): Promise<SlotPlanMode[]> {
  const params = new URLSearchParams({ start_date: startDate, end_date: endDate });
  const response = await fetch(`/api/planner/slot-modes?${params.toString()}`);
  return handleResponse<SlotPlanMode[]>(response);
}

export async function setSlotMode(
  date: string,
  mealSlot: string,
  mode: SlotMode
): Promise<SlotPlanMode> {
  const response = await fetch(
    `/api/planner/days/${date}/slots/${encodeURIComponent(mealSlot)}/mode`,
    {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mode }),
    }
  );
  return handleResponse<SlotPlanMode>(response);
}
