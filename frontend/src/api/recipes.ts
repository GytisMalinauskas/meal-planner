import type { Recipe, RecipeBulkPayload, RecipePayload } from "../types/recipe";

async function handleResponse<T>(response: Response): Promise<T> {
  if (!response.ok) {
    const text = await response.text();
    throw new Error(text || `API error: ${response.status}`);
  }
  return response.json() as Promise<T>;
}

export async function fetchRecipes(search?: string, tags?: string[]): Promise<Recipe[]> {
  const params = new URLSearchParams();
  if (search?.trim()) params.set("search", search.trim());
  if (tags && tags.length > 0) {
    tags.forEach((t) => {
      if (t.trim()) params.append("tags", t.trim());
    });
  }
  const query = params.toString();
  const response = await fetch(`/api/recipes${query ? `?${query}` : ""}`);
  return handleResponse<Recipe[]>(response);
}

export async function createRecipe(payload: RecipePayload): Promise<Recipe> {
  const response = await fetch("/api/recipes", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return handleResponse<Recipe>(response);
}

export async function bulkCreateRecipes(payload: RecipeBulkPayload): Promise<Recipe[]> {
  const response = await fetch("/api/recipes/bulk", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return handleResponse<Recipe[]>(response);
}

export async function updateRecipe(id: number, payload: RecipePayload): Promise<Recipe> {
  const response = await fetch(`/api/recipes/${id}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return handleResponse<Recipe>(response);
}

export async function deleteRecipe(id: number): Promise<void> {
  const response = await fetch(`/api/recipes/${id}`, { method: "DELETE" });
  if (!response.ok) {
    throw new Error(`API error: ${response.status}`);
  }
}

export async function bulkDeleteRecipes(ids: number[]): Promise<{ deleted: number }> {
  const response = await fetch("/api/recipes/bulk-delete", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ids }),
  });
  return handleResponse<{ deleted: number }>(response);
}

export async function bulkTagRecipes(ids: number[], tags: string[]): Promise<Recipe[]> {
  const response = await fetch("/api/recipes/bulk-tag", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ids, tags }),
  });
  return handleResponse<Recipe[]>(response);
}
