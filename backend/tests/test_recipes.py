from collections.abc import Generator

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.database import Base, get_db
from app.main import app

# Isolated in-memory SQLite database so tests never touch meal_planner.db.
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


def test_create_and_get_full_recipe(client: TestClient) -> None:
    payload = {
        "title": "Chicken Soup",
        "base_servings": 4,
        "prep_minutes": 45,
        "tags": ["Dinner", "Soup", "Chicken", "soup"],
        "instructions": "Simmer chicken and vegetables.",
        "ingredients": [
            {"name": "Chicken breast", "quantity": 500, "unit": "g"},
            {"name": "Carrots", "quantity": 2, "unit": "pcs"},
        ],
    }
    res = client.post("/api/recipes", json=payload)
    assert res.status_code == 201
    data = res.json()
    assert data["title"] == "Chicken Soup"
    assert data["tags"] == ["dinner", "soup", "chicken"]
    assert len(data["ingredients"]) == 2

    get_res = client.get(f"/api/recipes/{data['id']}")
    assert get_res.status_code == 200
    assert get_res.json()["prep_minutes"] == 45


def test_create_recipe_without_ingredients(client: TestClient) -> None:
    res = client.post("/api/recipes", json={"title": "Sweet Pancakes", "tags": ["breakfast", "sweet"]})
    assert res.status_code == 201
    data = res.json()
    assert data["ingredients"] == []
    assert data["base_servings"] == 2


def test_bulk_create_and_filter_recipes(client: TestClient) -> None:
    res = client.post(
        "/api/recipes/bulk",
        json={"titles": ["Tiramisu", "   ", "Cheesecake"], "tags": ["Dessert", "Sweet"]},
    )
    assert res.status_code == 201
    created = res.json()
    assert [r["title"] for r in created] == ["Tiramisu", "Cheesecake"]

    client.post("/api/recipes", json={"title": "Beef Stew", "tags": ["dinner", "beef"]})

    dessert_res = client.get("/api/recipes", params={"tag": "dessert"})
    assert dessert_res.status_code == 200
    assert len(dessert_res.json()) == 2

    multi_tag_res = client.get("/api/recipes", params=[("tags", "dessert"), ("tags", "sweet")])
    assert multi_tag_res.status_code == 200
    assert len(multi_tag_res.json()) == 2

    search_res = client.get("/api/recipes", params={"search": "stew"})
    assert search_res.status_code == 200
    assert [r["title"] for r in search_res.json()] == ["Beef Stew"]


def test_update_and_delete_recipe(client: TestClient) -> None:
    create_res = client.post(
        "/api/recipes",
        json={
            "title": "Oatmeal",
            "tags": ["breakfast"],
            "ingredients": [{"name": "Oats", "quantity": 80, "unit": "g"}],
        },
    )
    recipe_id = create_res.json()["id"]

    update_res = client.put(
        f"/api/recipes/{recipe_id}",
        json={
            "title": "Savory Oatmeal",
            "prep_minutes": 10,
            "tags": ["breakfast", "savory"],
            "ingredients": [
                {"name": "Oats", "quantity": 80, "unit": "g"},
                {"name": "Egg", "quantity": 1, "unit": "pcs"},
            ],
        },
    )
    assert update_res.status_code == 200
    updated = update_res.json()
    assert updated["title"] == "Savory Oatmeal"
    assert updated["prep_minutes"] == 10
    assert len(updated["ingredients"]) == 2

    del_res = client.delete(f"/api/recipes/{recipe_id}")
    assert del_res.status_code == 204
    assert client.get(f"/api/recipes/{recipe_id}").status_code == 404


def test_bulk_tag_and_bulk_delete_recipes(client: TestClient) -> None:
    created = client.post(
        "/api/recipes/bulk",
        json={"titles": ["Recipe A", "Recipe B", "Recipe C"]},
    ).json()
    ids = [r["id"] for r in created]

    tag_res = client.post(
        "/api/recipes/bulk-tag",
        json={"ids": ids[:2], "tags": ["Quick", "Dinner"]},
    )
    assert tag_res.status_code == 200
    assert all("quick" in r["tags"] and "dinner" in r["tags"] for r in tag_res.json())

    del_res = client.post("/api/recipes/bulk-delete", json={"ids": ids[:2]})
    assert del_res.status_code == 200
    assert del_res.json() == {"deleted": 2}
    assert len(client.get("/api/recipes").json()) == 1
