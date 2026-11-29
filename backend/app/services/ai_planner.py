import json
from datetime import date as dt_date, timedelta
from typing import Any

from fastapi import HTTPException
from google import genai
from google.genai import errors as genai_errors
from google.genai import types
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.config import settings
from app.models.meal_plan import MealPlanEntry, PlannerColumn, SlotPlanMode
from app.models.recipe import Recipe
from app.schemas.ai_planner import (
    AiPlanGenerateRequest,
    AiPlanGenerateResponse,
    AiPlanSuggestionItem,
)


class _LlmSuggestion(BaseModel):
    date: str
    meal_slot: str
    column_id: int
    recipe_id: int | None = None
    custom_meal_name: str | None = None
    leftover_flag: bool = False
    reason: str = ""


class _LlmPlanOutput(BaseModel):
    summary: str = ""
    suggestions: list[_LlmSuggestion] = []


def _build_target_slots(
    start_date: dt_date,
    end_date: dt_date,
    meal_slots: list[str],
    columns: list[PlannerColumn],
    explicit_modes: dict[tuple[dt_date, str], str],
    existing_entries: list[MealPlanEntry],
    only_empty_slots: bool,
    default_slot_mode: str,
) -> list[dict[str, Any]]:
    """Return active (date, meal_slot, column) targets eligible for AI suggestions."""
    occupied = {(e.date, e.meal_slot, e.column_id) for e in existing_entries}
    col_is_together = {c.id: c.is_together for c in columns}
    inferred_from_entries = {
        (e.date, e.meal_slot): ("together" if col_is_together.get(e.column_id) else "separate")
        for e in existing_entries
    }
    fallback_mode = "together" if default_slot_mode == "together" else "separate"

    targets: list[dict[str, Any]] = []
    cur = start_date
    while cur <= end_date:
        for raw_slot in meal_slots:
            slot = raw_slot.strip().lower()
            if not slot:
                continue
            mode = (
                explicit_modes.get((cur, slot))
                or inferred_from_entries.get((cur, slot))
                or fallback_mode
            )
            for col in columns:
                is_active = (mode == "together" and col.is_together) or (
                    mode == "separate" and not col.is_together
                )
                if not is_active:
                    continue
                if only_empty_slots and (cur, slot, col.id) in occupied:
                    continue
                targets.append(
                    {
                        "date": cur.isoformat(),
                        "meal_slot": slot,
                        "column_id": col.id,
                        "column_name": col.name,
                        "servings": col.default_servings,
                    }
                )
        cur += timedelta(days=1)
    return targets


def _build_prompt(
    payload: AiPlanGenerateRequest,
    targets: list[dict[str, Any]],
    recipes: list[Recipe],
    prev_entries: list[MealPlanEntry],
    col_names: dict[int, str],
) -> str:
    """Assemble structured planning instructions with user filters, recipes, and history."""
    recipe_catalog = [
        {
            "id": r.id,
            "title": r.title,
            "tags": r.tags or [],
            **({"prep_min": r.prep_minutes} if r.prep_minutes else {}),
            **({"ingredients": [ing.name for ing in r.ingredients[:8]]} if r.ingredients else {}),
        }
        for r in recipes
    ]
    previous_week = [
        {
            "date": e.date.isoformat(),
            "meal_slot": e.meal_slot,
            "column": col_names.get(e.column_id, str(e.column_id)),
            "meal": e.recipe.title if e.recipe else e.custom_meal_name,
        }
        for e in prev_entries
        if (e.recipe or e.custom_meal_name)
    ]

    budget_desc = {
        "budget": "Budget-friendly: prioritize inexpensive staples, batch cooking, minimal waste.",
        "moderate": "Moderate: balanced everyday groceries.",
        "flexible": "Flexible: cost is not a primary constraint.",
    }[payload.budget]

    health_desc = {
        "extra_healthy": "Extra healthy: whole foods, lean proteins, vegetables, minimal sugar/fried foods.",
        "balanced": "Balanced: mostly nutritious meals with occasional comforting or treat meals.",
        "flexible": "Flexible: variety of healthy and indulgent meals.",
    }[payload.eating_style]

    leftovers_desc = {
        "use_leftovers": (
            "Use leftovers actively: carry over hearty dinners (including from previous week's "
            "end if listed) into next-day lunches or dinners and set leftover_flag=true."
        ),
        "cook_fresh": "Cook fresh: avoid leftovers; set leftover_flag=false.",
        "auto": "Auto: include leftovers naturally when a dinner makes sense for next-day lunch.",
    }[payload.leftovers_mode]

    context = {
        "target_slots": targets,
        "available_recipes": recipe_catalog,
        "previous_week_meals": previous_week,
        "fridge_ingredients": payload.fridge_ingredients,
        "preferences": {
            "budget": budget_desc,
            "eating_style": health_desc,
            "leftovers": leftovers_desc,
            "user_notes": payload.prompt.strip(),
        },
    }

    return (
        "You are a practical household meal planner. Fill the requested target_slots.\n"
        "Rules:\n"
        "1. Only output suggestions for (date, meal_slot, column_id) pairs present in target_slots.\n"
        "2. ONLY pick recipes from available_recipes by setting recipe_id to an existing id and "
        "custom_meal_name to null. Do NOT invent new meals or custom_meal_name values.\n"
        "3. Prioritize using fridge_ingredients when choosing recipes.\n"
        "4. Respect budget, eating_style, leftovers (repeat a recipe with leftover_flag=true when "
        "appropriate), and user_notes.\n"
        "5. Keep reason concise (under 10 words).\n\n"
        f"Context JSON:\n{json.dumps(context, ensure_ascii=False)}"
    )


def _call_gemini(prompt: str) -> _LlmPlanOutput:
    """Invoke Gemini structured output for weekly meal suggestions with model fallback."""
    if not settings.gemini_api_key:
        raise HTTPException(
            status_code=400,
            detail="GEMINI_API_KEY is not configured. Add it to backend/.env to use AI planning.",
        )
    client = genai.Client(
        api_key=settings.gemini_api_key,
        http_options=types.HttpOptions(timeout=25000),
    )
    models_to_try = list(
        dict.fromkeys(
            [
                settings.gemini_model,
                "gemini-3.1-flash-lite",
                "gemini-2.5-flash-lite",
                "gemini-3.8-flash",
            ]
        )
    )
    last_error: str = "Unknown Gemini error"

    for model_name in models_to_try:
        try:
            response = client.models.generate_content(
                model=model_name,
                contents=prompt,
                config=types.GenerateContentConfig(
                    response_mime_type="application/json",
                    response_schema=_LlmPlanOutput,
                    temperature=0.7,
                ),
            )
            if response.parsed is not None and isinstance(response.parsed, _LlmPlanOutput):
                return response.parsed
            raw_text = response.text or "{}"
            return _LlmPlanOutput.model_validate_json(raw_text)
        except genai_errors.APIError as exc:
            last_error = exc.message or str(exc)
            if exc.code in (404, 429, 503, 504):
                continue
            raise HTTPException(
                status_code=502,
                detail=f"Gemini API error: {last_error}",
            ) from exc
        except Exception as exc:
            raise HTTPException(
                status_code=504,
                detail=f"AI request timed out or failed: {exc}",
            ) from exc

    raise HTTPException(
        status_code=502,
        detail=f"Gemini API error: {last_error}",
    )


def generate_plan_preview(
    db: Session,
    payload: AiPlanGenerateRequest,
) -> AiPlanGenerateResponse:
    """Generate a preview of AI-suggested meals for empty active slots in a date range."""
    if payload.end_date < payload.start_date:
        raise HTTPException(status_code=400, detail="end_date must be on or after start_date.")

    columns = list(
        db.scalars(
            select(PlannerColumn).order_by(PlannerColumn.sort_order.asc(), PlannerColumn.id.asc())
        ).all()
    )
    if not columns:
        return AiPlanGenerateResponse(suggestions=[], summary="No planner columns configured.")

    modes = list(
        db.scalars(
            select(SlotPlanMode).where(
                SlotPlanMode.date >= payload.start_date,
                SlotPlanMode.date <= payload.end_date,
            )
        ).all()
    )
    explicit_modes = {(m.date, m.meal_slot): m.mode for m in modes}

    existing_entries = list(
        db.scalars(
            select(MealPlanEntry).where(
                MealPlanEntry.date >= payload.start_date,
                MealPlanEntry.date <= payload.end_date,
            )
        ).all()
    )
    prev_start = payload.start_date - timedelta(days=7)
    prev_end = payload.start_date - timedelta(days=1)
    prev_entries = list(
        db.scalars(
            select(MealPlanEntry)
            .options(selectinload(MealPlanEntry.recipe))
            .where(MealPlanEntry.date >= prev_start, MealPlanEntry.date <= prev_end)
        ).all()
    )

    recipes = list(
        db.scalars(select(Recipe).options(selectinload(Recipe.ingredients))).all()
    )
    if not recipes:
        return AiPlanGenerateResponse(
            suggestions=[],
            summary="No saved recipes found. Add recipes first so AI can build your plan.",
        )
    recipes_by_id = {r.id: r for r in recipes}
    cols_by_id = {c.id: c for c in columns}

    targets = _build_target_slots(
        start_date=payload.start_date,
        end_date=payload.end_date,
        meal_slots=payload.meal_slots,
        columns=columns,
        explicit_modes=explicit_modes,
        existing_entries=existing_entries,
        only_empty_slots=payload.only_empty_slots,
        default_slot_mode=payload.default_slot_mode,
    )
    if not targets:
        return AiPlanGenerateResponse(
            suggestions=[],
            summary="All selected slots are already filled for this week.",
        )

    valid_targets = {
        (t["date"], t["meal_slot"], t["column_id"]) for t in targets
    }
    prompt = _build_prompt(
        payload=payload,
        targets=targets,
        recipes=recipes,
        prev_entries=prev_entries,
        col_names={c.id: c.name for c in columns},
    )

    llm_output = _call_gemini(prompt)

    seen: set[tuple[str, str, int]] = set()
    suggestions: list[AiPlanSuggestionItem] = []
    for item in llm_output.suggestions:
        slot = item.meal_slot.strip().lower()
        key = (item.date, slot, item.column_id)
        if key not in valid_targets or key in seen:
            continue

        col = cols_by_id.get(item.column_id)
        if col is None:
            continue

        recipe = recipes_by_id.get(item.recipe_id) if item.recipe_id is not None else None
        if recipe is None:
            continue
        title = recipe.title
        recipe_id = recipe.id
        custom_name = None

        seen.add(key)
        suggestions.append(
            AiPlanSuggestionItem(
                date=dt_date.fromisoformat(item.date),
                meal_slot=slot,
                column_id=col.id,
                column_name=col.name,
                recipe_id=recipe_id,
                custom_meal_name=custom_name,
                title=title,
                leftover_flag=bool(item.leftover_flag),
                reason=item.reason.strip(),
            )
        )

    return AiPlanGenerateResponse(
        suggestions=suggestions,
        summary=llm_output.summary.strip(),
    )
