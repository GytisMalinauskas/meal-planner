from collections.abc import Generator
from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.database import Base, get_db
from app.main import app
from app.services import ai_planner as ai_planner_service

TEST_ENGINE = create_engine(
    "sqlite://",
    connect_args={"check_same_thread": False},
    poolclass=StaticPool,
)
TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=TEST_ENGINE)


@pytest.fixture()
def client() -> Generator[TestClient, None, None]:
    Base.metadata.create_all(bind=TEST_ENGINE)

    def override_get_db() -> Generator[Session, None, None]:
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()
    Base.metadata.drop_all(bind=TEST_ENGINE)


def test_ai_plan_requires_api_key(client: TestClient) -> None:
    col = client.post(
        "/api/planner/columns",
        json={"name": "Me", "default_servings": 1, "is_together": False},
    ).json()
    assert col["id"] is not None
    client.post("/api/recipes", json={"title": "Pasta", "tags": ["dinner"]})

    with patch.object(ai_planner_service.settings, "gemini_api_key", None):
        res = client.post(
            "/api/ai-planner/generate",
            json={
                "start_date": "2026-12-07",
                "end_date": "2026-12-07",
                "meal_slots": ["dinner"],
            },
        )
    assert res.status_code == 400
    assert "GEMINI_API_KEY" in res.json()["detail"]


def test_ai_plan_generate_preview_filters_and_context(client: TestClient) -> None:
    me_col = client.post(
        "/api/planner/columns",
        json={"name": "Me", "default_servings": 1, "is_together": False},
    ).json()
    together_col = client.post(
        "/api/planner/columns",
        json={"name": "Together", "default_servings": 2, "is_together": True},
    ).json()

    recipe = client.post(
        "/api/recipes",
        json={
            "title": "Lemon Chicken Bowl",
            "tags": ["dinner", "healthy"],
            "ingredients": [{"name": "chicken", "quantity": 500, "unit": "g"}],
        },
    ).json()

    # Existing previous-week dinner for leftovers context
    client.post(
        "/api/planner/entries",
        json={
            "date": "2026-12-06",
            "meal_slot": "dinner",
            "column_id": together_col["id"],
            "custom_meal_name": "Roast Beef",
        },
    )
    # Existing breakfast in target week (should be skipped when only_empty_slots=True)
    client.post(
        "/api/planner/entries",
        json={
            "date": "2026-12-07",
            "meal_slot": "breakfast",
            "column_id": me_col["id"],
            "custom_meal_name": "Oatmeal",
        },
    )
    # Set dinner on 2026-12-07 to 'together'
    client.put(
        "/api/planner/days/2026-12-07/slots/dinner/mode",
        json={"mode": "together"},
    )

    captured_prompts: list[str] = []

    def fake_call_gemini(prompt: str) -> ai_planner_service._LlmPlanOutput:
        captured_prompts.append(prompt)
        return ai_planner_service._LlmPlanOutput(
            summary="Balanced week using your fridge chicken and Sunday leftovers.",
            suggestions=[
                # Should be ignored because breakfast on Me is already occupied
                ai_planner_service._LlmSuggestion(
                    date="2026-12-07",
                    meal_slot="breakfast",
                    column_id=me_col["id"],
                    custom_meal_name="Eggs",
                    reason="Should be skipped",
                ),
                # Valid leftover lunch using saved recipe
                ai_planner_service._LlmSuggestion(
                    date="2026-12-07",
                    meal_slot="lunch",
                    column_id=me_col["id"],
                    recipe_id=recipe["id"],
                    leftover_flag=True,
                    reason="Uses Sunday dinner leftovers",
                ),
                # Valid recipe dinner on Together column
                ai_planner_service._LlmSuggestion(
                    date="2026-12-07",
                    meal_slot="dinner",
                    column_id=together_col["id"],
                    recipe_id=recipe["id"],
                    leftover_flag=False,
                    reason="Uses fridge chicken",
                ),
            ],
        )

    with patch.object(ai_planner_service, "_call_gemini", side_effect=fake_call_gemini):
        res = client.post(
            "/api/ai-planner/generate",
            json={
                "start_date": "2026-12-07",
                "end_date": "2026-12-07",
                "budget": "budget",
                "eating_style": "extra_healthy",
                "leftovers_mode": "use_leftovers",
                "fridge_ingredients": ["chicken", "spinach"],
                "meal_slots": ["breakfast", "lunch", "dinner"],
                "prompt": "Keep dinners quick",
                "only_empty_slots": True,
            },
        )

    assert res.status_code == 200
    body = res.json()
    assert len(body["suggestions"]) == 2
    assert body["suggestions"][0]["recipe_id"] == recipe["id"]
    assert body["suggestions"][0]["title"] == "Lemon Chicken Bowl"
    assert body["suggestions"][0]["leftover_flag"] is True
    assert body["suggestions"][1]["recipe_id"] == recipe["id"]
    assert body["suggestions"][1]["title"] == "Lemon Chicken Bowl"
    assert body["suggestions"][1]["column_name"] == "Together"

    assert len(captured_prompts) == 1
    sent_prompt = captured_prompts[0]
    assert "Budget-friendly" in sent_prompt
    assert "Extra healthy" in sent_prompt
    assert "Use leftovers actively" in sent_prompt
    assert "chicken" in sent_prompt
    assert "Roast Beef" in sent_prompt
    assert "Keep dinners quick" in sent_prompt


def test_ai_plan_respects_default_slot_mode_together(client: TestClient) -> None:
    me_col = client.post(
        "/api/planner/columns",
        json={"name": "Me", "default_servings": 1, "is_together": False},
    ).json()
    together_col = client.post(
        "/api/planner/columns",
        json={"name": "Together", "default_servings": 2, "is_together": True},
    ).json()
    recipe = client.post(
        "/api/recipes",
        json={"title": "Pasta", "tags": ["dinner"]},
    ).json()

    def fake_call_gemini(_prompt: str) -> ai_planner_service._LlmPlanOutput:
        return ai_planner_service._LlmPlanOutput(
            summary="Together plan",
            suggestions=[
                # Separate column should be rejected when default_slot_mode='together'
                ai_planner_service._LlmSuggestion(
                    date="2026-12-08",
                    meal_slot="dinner",
                    column_id=me_col["id"],
                    recipe_id=recipe["id"],
                ),
                # Together column should be accepted
                ai_planner_service._LlmSuggestion(
                    date="2026-12-08",
                    meal_slot="dinner",
                    column_id=together_col["id"],
                    recipe_id=recipe["id"],
                ),
            ],
        )

    with patch.object(ai_planner_service, "_call_gemini", side_effect=fake_call_gemini):
        res = client.post(
            "/api/ai-planner/generate",
            json={
                "start_date": "2026-12-08",
                "end_date": "2026-12-08",
                "meal_slots": ["dinner"],
                "default_slot_mode": "together",
            },
        )

    assert res.status_code == 200
    items = res.json()["suggestions"]
    assert len(items) == 1
    assert items[0]["column_id"] == together_col["id"]
