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
    assert [c["name"] for c in cols] == ["Person 1", "Person 2", "Together"]
    assert [c["default_servings"] for c in cols] == [1, 1, 2]

    # Reorder columns (move Together first)
    reordered = client.put(
        "/api/planner/columns/reorder",
        json={"column_ids": [cols[2]["id"], cols[0]["id"], cols[1]["id"]]},
    )
    assert reordered.status_code == 200
    assert [c["name"] for c in reordered.json()] == ["Together", "Person 1", "Person 2"]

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


def test_meal_plan_entries_with_recipe_and_custom_text(client: TestClient) -> None:
    cols = client.get("/api/planner/columns").json()
    me_id = cols[0]["id"]
    together_id = cols[2]["id"]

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
            "column_id": me_id,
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
