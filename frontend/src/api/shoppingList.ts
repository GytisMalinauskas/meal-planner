import type {
  ManualItemPayload,
  ShoppingListItem,
  ShoppingListResponse,
} from "../types/shoppingList";

async function handleResponse<T>(response: Response): Promise<T> {
  if (!response.ok) {
    const text = await response.text();
    throw new Error(text || `API error: ${response.status}`);
  }
  return response.json() as Promise<T>;
}

export async function fetchShoppingList(weekStart: string): Promise<ShoppingListResponse> {
  const params = new URLSearchParams({ week_start: weekStart });
  const response = await fetch(`/api/shopping-list?${params.toString()}`);
  return handleResponse<ShoppingListResponse>(response);
}

export async function generateShoppingList(
  startDate: string,
  endDate: string,
  includePastDays = false
): Promise<ShoppingListResponse> {
  const response = await fetch("/api/shopping-list/generate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      start_date: startDate,
      end_date: endDate,
      include_past_days: includePastDays,
    }),
  });
  return handleResponse<ShoppingListResponse>(response);
}

export async function addManualItem(payload: ManualItemPayload): Promise<ShoppingListItem> {
  const response = await fetch("/api/shopping-list/items", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return handleResponse<ShoppingListItem>(response);
}

export async function toggleShoppingItem(
  itemId: number,
  checked: boolean
): Promise<ShoppingListItem> {
  const response = await fetch(`/api/shopping-list/items/${itemId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ checked }),
  });
  return handleResponse<ShoppingListItem>(response);
}

export async function deleteShoppingItem(itemId: number): Promise<void> {
  const response = await fetch(`/api/shopping-list/items/${itemId}`, { method: "DELETE" });
  if (!response.ok) throw new Error(`API error: ${response.status}`);
}

export async function clearCheckedItems(weekStart: string): Promise<{ deleted: number }> {
  const params = new URLSearchParams({ week_start: weekStart });
  const response = await fetch(`/api/shopping-list/clear-checked?${params.toString()}`, {
    method: "POST",
  });
  return handleResponse<{ deleted: number }>(response);
}
