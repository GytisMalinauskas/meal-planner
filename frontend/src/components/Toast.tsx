import { useEffect } from "react";

interface ToastProps {
  message: string;
  variant?: "success" | "error";
  durationMs?: number;
  actionLabel?: string;
  onAction?: () => void;
  onDismiss: () => void;
}

export default function Toast({
  message,
  variant = "success",
  durationMs,
  actionLabel,
  onAction,
  onDismiss,
}: ToastProps) {
  const effectiveDuration = durationMs ?? (actionLabel ? 5000 : 2800);

  useEffect(() => {
    if (variant === "error") return;
    const timer = window.setTimeout(onDismiss, effectiveDuration);
    return () => window.clearTimeout(timer);
  }, [message, variant, effectiveDuration, onDismiss]);

  const styles =
    variant === "error"
      ? "border-blushed_brick-700 border-l-4 bg-white text-blushed_brick-200"
      : "border-hunter_green border-l-4 bg-white text-hunter_green-200";

  return (
    <div
      role="status"
      className={`fixed bottom-4 right-4 z-50 flex max-w-md items-center justify-between gap-3 rounded-lg border px-4 py-2.5 text-sm font-medium shadow-lg ${styles}`}
    >
      <span>{message}</span>
      <div className="flex items-center gap-2">
        {actionLabel && onAction && (
          <button
            type="button"
            onClick={() => {
              onAction();
              onDismiss();
            }}
            className="rounded bg-hunter_green px-2 py-0.5 text-xs font-bold text-vanilla_cream-900 hover:bg-hunter_green-400"
          >
            {actionLabel}
          </button>
        )}
        <button
          type="button"
          onClick={onDismiss}
          className="rounded px-1.5 py-0.5 text-xs font-bold opacity-80 hover:opacity-100"
        >
          ✕
        </button>
      </div>
    </div>
  );
}
