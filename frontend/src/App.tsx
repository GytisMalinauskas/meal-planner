import { useEffect, useState } from "react";
import { fetchHealth } from "./api/client";
import PlaceholderPage from "./pages/PlaceholderPage";
import RecipesPage from "./pages/RecipesPage";

type ApiStatus = "checking" | "connected" | "offline";
type Tab = "recipes" | "planner" | "shopping";

export default function App() {
  const [apiStatus, setApiStatus] = useState<ApiStatus>("checking");
  const [activeTab, setActiveTab] = useState<Tab>("recipes");

  useEffect(() => {
    fetchHealth()
      .then(() => setApiStatus("connected"))
      .catch(() => setApiStatus("offline"));
  }, []);

  const tabs: { id: Tab; label: string }[] = [
    { id: "planner", label: "Weekly Planner" },
    { id: "recipes", label: "Recipes" },
    { id: "shopping", label: "Shopping List" },
  ];

  return (
    <div className="min-h-screen bg-vanilla_cream-900 text-hunter_green-100">
      <header className="bg-hunter_green text-vanilla_cream-900 shadow-sm">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4 px-4 py-4">
          <div>
            <h1 className="text-xl font-bold tracking-tight">Meal Planner</h1>
            <p className="text-xs text-hunter_green-900">
              Weekly planning for eating together &amp; separately
            </p>
          </div>

          <div className="flex items-center gap-3">
            <nav className="flex rounded-lg bg-hunter_green-400 p-1">
              {tabs.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                    activeTab === tab.id
                      ? "bg-vanilla_cream-900 text-hunter_green-200 shadow-sm"
                      : "text-vanilla_cream-900 hover:bg-hunter_green-300"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </nav>

            <span
              className={`rounded-full px-3 py-1 text-xs font-medium ${
                apiStatus === "connected"
                  ? "bg-yellow_green text-yellow_green-100"
                  : apiStatus === "offline"
                    ? "bg-blushed_brick text-vanilla_cream-900"
                    : "bg-sage_green-300 text-vanilla_cream-900"
              }`}
            >
              {apiStatus === "connected"
                ? "API Connected"
                : apiStatus === "offline"
                  ? "API Offline"
                  : "Checking API..."}
            </span>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-8">
        {activeTab === "recipes" && <RecipesPage />}
        {activeTab === "planner" && (
          <PlaceholderPage
            sliceLabel="Coming Next — Slice 2"
            title="Weekly Meal Calendar"
            description="Customizable columns (e.g., Me, Girlfriend, Together) to plan meals for each day and adjust by hand."
          />
        )}
        {activeTab === "shopping" && (
          <PlaceholderPage
            sliceLabel="Coming Next — Slice 3"
            title="Shopping List"
            description="Auto-generated shopping list from your weekly plan, scaled by servings and flagging meals without ingredients."
          />
        )}
      </main>
    </div>
  );
}
