import { useEffect, useState } from "react";
import { fetchHealth } from "./api/client";

type ApiStatus = "checking" | "connected" | "offline";

export default function App() {
  const [apiStatus, setApiStatus] = useState<ApiStatus>("checking");

  useEffect(() => {
    fetchHealth()
      .then(() => setApiStatus("connected"))
      .catch(() => setApiStatus("offline"));
  }, []);

  return (
    <div className="min-h-screen bg-vanilla_cream-900 text-hunter_green-100">
      <header className="bg-hunter_green text-vanilla_cream-900 shadow-sm">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4">
          <div>
            <h1 className="text-xl font-bold tracking-tight">Meal Planner</h1>
            <p className="text-xs text-hunter_green-900">
              Weekly planning for eating together &amp; separately
            </p>
          </div>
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
      </header>

      <main className="mx-auto max-w-5xl px-4 py-8">
        <div className="rounded-xl border border-vanilla_cream-400 bg-vanilla_cream-800 p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-hunter_green-300">
            Initial Setup Complete
          </h2>
          <p className="mt-2 text-sm text-hunter_green-200">
            Next up: <strong>Slice 1 (Recipe CRUD)</strong>, followed by the{" "}
            <strong>n-column Weekly Calendar</strong> and{" "}
            <strong>Shopping List Generator</strong>.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <span className="rounded-md bg-hunter_green px-3 py-1 text-xs font-medium text-vanilla_cream-900">
              Hunter Green
            </span>
            <span className="rounded-md bg-sage_green px-3 py-1 text-xs font-medium text-vanilla_cream-900">
              Sage Green
            </span>
            <span className="rounded-md bg-yellow_green px-3 py-1 text-xs font-medium text-yellow_green-100">
              Yellow Green
            </span>
            <span className="rounded-md border border-vanilla_cream-400 bg-vanilla_cream px-3 py-1 text-xs font-medium text-vanilla_cream-100">
              Vanilla Cream
            </span>
            <span className="rounded-md bg-blushed_brick px-3 py-1 text-xs font-medium text-vanilla_cream-900">
              Blushed Brick
            </span>
          </div>
        </div>
      </main>
    </div>
  );
}
