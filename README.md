# meal-planner

Custom meal planning app designed for personal use build with X and Y. Will need a description later. Also later add UI photos.

---
## Plan

1. **Core Problem & Users**
	- **Problem:** Living together and eating healthy takes time, planning, and frequent grocery trips—which often leads to overspending and impulse buys. Existing apps are either paid, not cross-platform, or don't fit this workflow.
	- **Intended Users:** Me and my girlfriend (2 users sharing one household plan).
	- **Goal:** Spend less time deciding what to eat and fewer trips to the shop by combining a shared recipe database, a weekly calendar, AI-assisted meal planning, and an auto-generated shopping list.

2. **Requirements**
	1. **Features — V1 (Essential MVP)**
		- Shared recipe database (add, edit, view recipes with ingredients & servings). Recipes and ingredients are **optional** for a meal—if a planned meal has no ingredients, the shopping list still generates and flags those meals as skipped/manual.
		- Weekly meal calendar with **customizable columns (`n` columns)** (e.g., **Me**, **Girlfriend**, **Together**—users can add, rename, or delete columns and set default servings per column) to plan which meals are eaten together vs. separately, with manual editing.
		- On-demand shopping list generation (via a **"Generate Shopping List"** button) from the week's planned meals, automatically scaled by each column's/meal's people count, with a note for meals missing ingredient data.
		- Shared access for 2 users across phone and computer (single backend/DB so everything stays in sync).
	2. **Features — V2+ (Nice to Have / Later)**
		- AI auto-planning from a prompt (using available ingredients/resources + recipes in the DB, an example prompt template, and **memory of previous weeks** so e.g. Sunday's dinner can carry over as Monday's leftovers).
		- Leftovers toggle/switch (option to include or exclude leftover planning, and track multi-day meals).
		- Recipe extraction from links (URL -> structured recipe).
		- Google OAuth login (sign in with Google accounts for 2-user household syncing).
		- Solo-user mode (optional single-column view without Together/Separate toggles for someone planning meals just for themselves).
		- Short display names (auto-generate a short, descriptive title for each recipe so meal cards fit cleanly inside the calendar table without truncation).
		- Design system & shared UI components (extract reusable `Button`, `Tooltip`, `WeekNavigator`, `TagBadge`, and form inputs into `frontend/src/components/ui/` for consistent styling and easier maintenance).
		- AI meal plan tuning & experimentation (refine prompts, model consistency, slot/column rules, and leftover handling so generated weekly plans are reliable across edge cases).
	3. **Core Data (Entities)**
		- `User / Household` (shared access for 2 people)
		- `PlannerColumn` (id, name e.g. `Me` / `Girlfriend` / `Together`, default_servings, sort_order)
		- `Recipe` (title, optional ingredients with quantities/units, instructions, base_servings, source_url)
		- `MealPlanEntry` (date, meal_slot, `column_id`, optional `recipe_id`, custom_meal_name, servings_override, leftover_flag)
		- `ShoppingListItem` (ingredient, total_quantity, checked_state)
	4. **Constraints & Criteria**
		- Free (or near-zero cost) to run and host.
		- Cross-platform: works on both phone and computer (responsive web app).
		- Manual control: AI suggestions should never lock out editing the calendar by hand.

3. **Stack Selection** *(see Tech Stack section below)*
	- Available libraries & AI SDKs
	- Platform compatibility (phone + desktop browser)
	- Development complexity (keep it simple enough to finish V1)

4. **Build Order (Vertical Slices)**
	- Local setup: backend + database + basic UI running on `localhost`.
	- Slice 1: Recipe CRUD (create, view, edit recipes).
	- Slice 2: Weekly calendar (assign/move/remove meals by hand).
	- Slice 3: Shopping list generation from the weekly plan.
	- Slice 4: AI meal plan generation (V2) & link extraction.

5. **Deployment**
	- Auth / simple access control for the 2 users.
	- Hosting backend, frontend, and database so it's reachable on both phone and computer.

---
## Tech Stack

| Layer | Technology | Purpose |
| :--- | :--- | :--- |
| **Backend** | Python (3.12+), FastAPI, Uvicorn, Pydantic | REST API, validation, business logic |
| **Database** | PostgreSQL (SQLite for initial local dev) + SQLAlchemy | Persistent storage for recipes, plans & shopping lists (`pgvector`-ready for V2) |
| **LLM** | Google GenAI SDK (`google-genai`) | AI meal plan generation & recipe extraction (V2) |
| **Frontend** | React + TypeScript + Vite | Cross-platform responsive web UI |
| **Styling** | Tailwind CSS *(+ optional shadcn/ui)* | Utility-first styling & clean UI components |

---  
## Project Structure

*(Example best-practice layout — not created yet; includes workspace AI rules/skills for consistency)*

```text
meal-planner/
├── .agents/                     # Project-level AI rules & skills (e.g., SKILL.md)
├── AGENTS.md                    # Repo-wide instructions & conventions for AI coding assistants
├── backend/
│   ├── app/
│   │   ├── main.py              # FastAPI app entrypoint & router wiring
│   │   ├── config.py            # Settings & env vars (Pydantic Settings)
│   │   ├── database.py          # SQLAlchemy engine & DB session setup
│   │   ├── models/              # ORM models (e.g., recipe.py, meal_plan.py)
│   │   ├── schemas/             # Pydantic schemas (e.g., recipe.py, meal_plan.py)
│   │   ├── routers/             # API endpoints (e.g., recipes.py, meal_plans.py, shopping_list.py)
│   │   └── services/            # Business logic & AI (e.g., shopping_list.py, ai_planner.py)
│   ├── tests/                   # Backend tests (e.g., test_recipes.py)
│   ├── pyproject.toml           # Python dependencies & project config
│   └── .env.example             # Template for local env vars (DB URL, Gemini API key)
├── frontend/
│   ├── src/
│   │   ├── main.tsx             # React entrypoint
│   │   ├── App.tsx              # App shell & page routing
│   │   ├── api/                 # API client calls (e.g., client.ts, recipes.ts)
│   │   ├── types/               # TypeScript types (e.g., recipe.ts, mealPlan.ts)
│   │   ├── components/          # Reusable UI (e.g., WeeklyCalendar.tsx, RecipeCard.tsx)
│   │   └── pages/               # Screen views (e.g., PlannerPage.tsx, RecipesPage.tsx, ShoppingListPage.tsx)
│   ├── package.json
│   └── tsconfig.json
├── .gitignore
└── README.md
```