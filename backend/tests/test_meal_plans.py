from collections.abc import Generator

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


def test_default_columns_and_column_crud(client: TestClient) -> None:
    cols_res = client.get("/api/planner/columns")
    assert cols_res.status_code == 200
    cols = cols_res.json()
    assert [c["name"] for c in cols] == ["Together", "Person 1", "Person 2"]
    assert [c["default_servings"] for c in cols] == [2, 1, 1]

    # Reorder columns (move Person 1 first) and verify persistence via GET
    reordered = client.put(
        "/api/planner/columns/reorder",
        json={"column_ids": [cols[1]["id"], cols[0]["id"], cols[2]["id"]]},
    )
    assert reordered.status_code == 200
    assert [c["name"] for c in reordered.json()] == ["Person 1", "Together", "Person 2"]

    after_reload = client.get("/api/planner/columns")
    assert after_reload.status_code == 200
    assert [c["name"] for c in after_reload.json()] == ["Person 1", "Together", "Person 2"]

    create_res = client.post(
        "/api/planner/columns",
        json={"name": "Guests", "default_servings": 4, "sort_order": 3},
    )
    assert create_res.status_code == 201
    guest_id = create_res.json()["id"]

    upd_res = client.put(f"/api/planner/columns/{guest_id}", json={"name": "Party", "default_servings": 5})
    assert upd_res.status_code == 200
    assert upd_res.json()["name"] == "Party"

    del_res = client.delete(f"/api/planner/columns/{guest_id}")
    assert del_res.status_code == 204


def test_delete_column_with_entries(client: TestClient) -> None:
    col = client.post(
        "/api/planner/columns",
        json={"name": "Temp", "default_servings": 1, "sort_order": 5},
    ).json()
    client.post(
        "/api/planner/entries",
        json={
            "date": "2026-11-29",
            "meal_slot": "lunch",
            "column_id": col["id"],
            "custom_meal_name": "Temp meal",
        },
    )
    del_res = client.delete(f"/api/planner/columns/{col['id']}")
    assert del_res.status_code == 204


def test_meal_plan_entries_with_recipe_and_custom_text(client: TestClient) -> None:
    cols = client.get("/api/planner/columns").json()
    together_id = cols[0]["id"]
    p1_id = cols[1]["id"]

    recipe = client.post(
        "/api/recipes",
        json={
            "title": "Pasta Bolognese",
            "ingredients": [{"name": "Pasta", "quantity": 250, "unit": "g"}],
        },
    ).json()

    entry1 = client.post(
        "/api/planner/entries",
        json={
            "date": "2026-11-26",
            "meal_slot": "dinner",
            "column_id": together_id,
            "recipe_id": recipe["id"],
            "leftover_flag": True,
        },
    )
    assert entry1.status_code == 201
    e1_data = entry1.json()
    assert e1_data["recipe_title"] == "Pasta Bolognese"
    assert e1_data["has_ingredients"] is True
    assert e1_data["leftover_flag"] is True

    entry2 = client.post(
        "/api/planner/entries",
        json={
            "date": "2026-11-27",
            "meal_slot": "lunch",
            "column_id": p1_id,
            "custom_meal_name": "Eating out",
        },
    )
    assert entry2.status_code == 201
    assert entry2.json()["custom_meal_name"] == "Eating out"
    assert entry2.json()["has_ingredients"] is False

    range_res = client.get(
        "/api/planner/entries",
        params={"start_date": "2026-11-26", "end_date": "2026-11-26"},
    )
    assert range_res.status_code == 200
    assert len(range_res.json()) == 1

    del_res = client.delete(f"/api/planner/entries/{e1_data['id']}")
    assert del_res.status_code == 204


def test_together_vs_separate_mutual_exclusion(client: TestClient) -> None:
    cols = client.get("/api/planner/columns").json()
    together_id = cols[0]["id"]
    p1_id = cols[1]["id"]

    # Mark lunch on 2026-11-28 as Separate
    mode_res = client.put(
        "/api/planner/days/2026-11-28/slots/lunch/mode",
        json={"mode": "separate"},
    )
    assert mode_res.status_code == 200
    assert mode_res.json()["mode"] == "separate"

    # Dropping a lunch onto Together automatically switches lunch on 2026-11-28 to Together
    dropped_together = client.post(
        "/api/planner/entries",
        json={
            "date": "2026-11-28",
            "meal_slot": "lunch",
            "column_id": together_id,
            "custom_meal_name": "Shared lunch",
        },
    )
    assert dropped_together.status_code == 201
    modes = client.get(
        "/api/planner/slot-modes",
        params={"start_date": "2026-11-28", "end_date": "2026-11-28"},
    ).json()
    assert any(m["meal_slot"] == "lunch" and m["mode"] == "together" for m in modes)

    # Adding lunch to Person 1 switches lunch back to Separate, AND dinner in Together stays independent
    ok_lunch = client.post(
        "/api/planner/entries",
        json={
            "date": "2026-11-28",
            "meal_slot": "lunch",
            "column_id": p1_id,
            "custom_meal_name": "Solo lunch",
        },
    )
    assert ok_lunch.status_code == 201

    ok_dinner = client.post(
        "/api/planner/entries",
        json={
            "date": "2026-11-28",
            "meal_slot": "dinner",
            "column_id": together_id,
            "custom_meal_name": "Shared dinner",
        },
    )
    assert ok_dinner.status_code == 201

    # Switching lunch to Together preserves existing separate lunch without deleting it
    ok_switch = client.put(
        "/api/planner/days/2026-11-28/slots/lunch/mode",
        json={"mode": "together"},
    )
    assert ok_switch.status_code == 200
    assert ok_switch.json()["mode"] == "together"
    assert len(client.get("/api/planner/entries", params={"start_date": "2026-11-28", "end_date": "2026-11-28"}).json()) == 3

    # Dragging/moving the separate lunch directly to Together switches the slot to Together
    lunch_id = ok_lunch.json()["id"]
    moved = client.put(f"/api/planner/entries/{lunch_id}", json={"column_id": together_id})
    assert moved.status_code == 200
    assert moved.json()["column_id"] == together_id


def test_clear_and_restore_entries(client: TestClient) -> None:
    cols = client.get("/api/planner/columns").json()
    together_id = cols[0]["id"]

    client.post(
        "/api/planner/entries",
        json={
            "date": "2026-11-30",
            "meal_slot": "dinner",
            "column_id": together_id,
            "custom_meal_name": "Tacos",
        },
    )
    clear_res = client.post(
        "/api/planner/entries/clear",
        json={"start_date": "2026-11-30", "end_date": "2026-11-30"},
    )
    assert clear_res.status_code == 200
    assert clear_res.json() == {"deleted": 1}

    restore_res = client.post(
        "/api/planner/entries/restore",
        json=[
            {
                "date": "2026-11-30",
                "meal_slot": "dinner",
                "column_id": together_id,
                "custom_meal_name": "Tacos",
            }
        ],
    )
    assert restore_res.status_code == 200
    assert len(restore_res.json()) == 1
