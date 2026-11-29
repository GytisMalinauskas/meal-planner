from collections.abc import Generator
from datetime import date, timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.database import Base, get_db
from app.main import app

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


def test_generate_shopping_list_scales_merges_skips_and_ignores_past_days(
    client: TestClient,
) -> None:
    cols = client.get("/api/planner/columns").json()
    together_id = cols[0]["id"]  # default 2 servings
    p1_id = cols[1]["id"]        # default 1 serving

    today = date.today()
    yesterday = (today - timedelta(days=1)).isoformat()
    today_iso = today.isoformat()
    tomorrow_iso = (today + timedelta(days=1)).isoformat()
    week_end_iso = (today + timedelta(days=6)).isoformat()

    # Recipe with 4 base servings: 400g Oats -> 200g for Together(2), 100g for P1(1)
    r1 = client.post(
        "/api/recipes",
        json={
            "title": "Oatmeal",
            "base_servings": 4,
            "ingredients": [
                {"name": "Rolled Oats", "quantity": 400, "unit": "g"},
                {"name": "Milk", "quantity": 800, "unit": "ml"},
            ],
        },
    ).json()

    # Recipe without ingredients
    r2 = client.post("/api/recipes", json={"title": "Quick Salad"}).json()

    # Past day (yesterday) should be ignored by shopping list generation
    client.post(
        "/api/planner/entries",
        json={"date": yesterday, "meal_slot": "breakfast", "column_id": p1_id, "recipe_id": r1["id"]},
    )

    # Add P1 breakfast (Oatmeal -> 100g oats) and Together dinner (Oatmeal -> 200g oats)
    client.post(
        "/api/planner/entries",
        json={"date": today_iso, "meal_slot": "breakfast", "column_id": p1_id, "recipe_id": r1["id"]},
    )
    client.post(
        "/api/planner/entries",
        json={"date": today_iso, "meal_slot": "dinner", "column_id": together_id, "recipe_id": r1["id"]},
    )
    client.post(
        "/api/planner/entries",
        json={"date": today_iso, "meal_slot": "lunch", "column_id": p1_id, "recipe_id": r2["id"]},
    )
    client.post(
        "/api/planner/entries",
        json={"date": tomorrow_iso, "meal_slot": "lunch", "column_id": p1_id, "custom_meal_name": "Eating out"},
    )

    # Add a manual item (must survive regeneration)
    manual = client.post(
        "/api/shopping-list/items",
        json={"week_start": yesterday, "ingredient_name": "Paper towels", "total_quantity": 2, "unit": "pcs"},
    ).json()

    gen = client.post(
        "/api/shopping-list/generate",
        json={"start_date": yesterday, "end_date": week_end_iso},
    )
    assert gen.status_code == 200
    data = gen.json()

    by_name = {item["ingredient_name"]: item for item in data["items"]}
    # Only today's meals count (100g + 200g = 300g), yesterday's 100g is excluded
    assert by_name["Rolled Oats"]["total_quantity"] == 300.0
    assert by_name["Milk"]["total_quantity"] == 600.0
    assert "Paper towels" in by_name

    assert len(data["skipped_meals"]) == 3
    reasons = {m["meal_name"]: m["reason"] for m in data["skipped_meals"]}
    assert reasons["Oatmeal"] == "Past day"
    assert reasons["Quick Salad"] == "Recipe has no ingredients"
    assert reasons["Eating out"] == "No recipe linked"

    # Regenerating with include_past_days=True includes yesterday's 100g oats and marks has_past_days
    gen_past = client.post(
        "/api/shopping-list/generate",
        json={"start_date": yesterday, "end_date": week_end_iso, "include_past_days": True},
    )
    assert gen_past.status_code == 200
    past_items = {item["ingredient_name"]: item for item in gen_past.json()["items"]}
    assert past_items["Rolled Oats"]["total_quantity"] == 400.0
    assert past_items["Rolled Oats"]["has_past_days"] is True

    # Toggle checked & clear checked
    toggle_res = client.patch(f"/api/shopping-list/items/{manual['id']}", json={"checked": True})
    assert toggle_res.status_code == 200
    assert toggle_res.json()["checked"] is True

    clear_res = client.post("/api/shopping-list/clear-checked", params={"week_start": yesterday})
    assert clear_res.status_code == 200
    assert clear_res.json() == {"deleted": 1}
