import { useEffect, useState } from "react";
import { fetchHealth } from "./api/client";
import PlannerPage from "./pages/PlannerPage";
import RecipesPage from "./pages/RecipesPage";
import ShoppingListPage from "./pages/ShoppingListPage";

type ApiStatus = "checking" | "connected" | "offline";
type Tab = "recipes" | "planner" | "shopping";

export default function App() {
  const [apiStatus, setApiStatus] = useState<ApiStatus>("checking");
  const [activeTab, setActiveTab] = useState<Tab>("planner");
  const [menuOpen, setMenuOpen] = useState(false);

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

  const menuButton = (
    <button
      type="button"
      onClick={() => setMenuOpen(true)}
      aria-label="Open navigation menu"
      title="Navigation"
      className="relative rounded-lg border border-vanilla_cream-400 bg-white px-2.5 py-1.5 text-base font-bold leading-none text-hunter_green-200 shadow-sm transition hover:bg-vanilla_cream"
    >
      ☰
      {apiStatus === "offline" && (
        <span
          title="API Offline"
          className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-blushed_brick"
        />
      )}
    </button>
  );

  return (
    <div className="flex min-h-screen flex-col bg-vanilla_cream-900 text-hunter_green-100">
      {menuOpen && (
        <div className="fixed inset-0 z-50 flex">
          <aside className="flex h-full w-64 flex-col justify-between border-r border-vanilla_cream-400 bg-white p-5 text-hunter_green-100 shadow-2xl">
            <div>
              <div className="flex items-center justify-between border-b border-vanilla_cream-400 pb-3">
                <span className="text-sm font-bold uppercase tracking-wide text-hunter_green-300">
                  Meal Planner
                </span>
                <button
                  type="button"
                  onClick={() => setMenuOpen(false)}
                  className="rounded px-2 py-1 text-sm font-bold text-hunter_green-300 hover:bg-vanilla_cream"
                >
                  ✕
                </button>
              </div>

              <nav className="mt-4 flex flex-col gap-1.5">
                {tabs.map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(tab.id);
                      setMenuOpen(false);
                    }}
                    className={`rounded-lg px-3.5 py-2.5 text-left text-sm font-semibold transition ${
                      activeTab === tab.id
                        ? "border border-vanilla_cream-400 bg-vanilla_cream-800 text-hunter_green-200 shadow-sm"
                        : "text-hunter_green-300 hover:bg-vanilla_cream-900"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </nav>
            </div>

            <div className="border-t border-vanilla_cream-400 pt-3">
              <span
                className={`inline-block rounded-full px-3 py-1 text-xs font-medium ${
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
          </aside>
          <div
            className="flex-1 bg-hunter_green-100/40"
            onClick={() => setMenuOpen(false)}
          />
        </div>
      )}

      <main className="mx-auto flex w-full flex-1 flex-col px-6 py-4">
        {activeTab === "recipes" && <RecipesPage menuButton={menuButton} />}
        {activeTab === "planner" && <PlannerPage menuButton={menuButton} />}
        {activeTab === "shopping" && <ShoppingListPage menuButton={menuButton} />}
      </main>
    </div>
  );
}
