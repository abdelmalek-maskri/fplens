import { useRef, useCallback } from "react";

export default function TabBar({
  tabs,
  active,
  onChange,
  id = "tabs",
  variant = "underline",
  className = "",
}) {
  const listRef = useRef(null);

  const handleKeyDown = useCallback(
    (e) => {
      const ids = tabs.map((t) => t.id);
      const idx = ids.indexOf(active);
      let next;

      if (e.key === "ArrowRight") next = ids[(idx + 1) % ids.length];
      else if (e.key === "ArrowLeft") next = ids[(idx - 1 + ids.length) % ids.length];
      else if (e.key === "Home") next = ids[0];
      else if (e.key === "End") next = ids[ids.length - 1];

      if (next !== undefined) {
        e.preventDefault();
        onChange(next);
        listRef.current?.querySelector(`[data-tab="${next}"]`)?.focus();
      }
    },
    [tabs, active, onChange]
  );

  const isBorder = variant === "border";
  // The bar scrolls sideways on a phone, and a scroll box clips anything past
  // its edge, so the grey rule is drawn inside it for the active tab's
  // underline to cover, rather than as a border the tab overlaps by 1px.

  return (
    <div
      ref={listRef}
      role="tablist"
      className={`flex max-w-full items-center gap-0 overflow-x-auto [scrollbar-width:none] ${isBorder ? "shadow-[inset_0_-1px_0_rgb(var(--surface-300))]" : "border-b border-surface-200"} ${className}`}
    >
      {tabs.map((tab) => {
        const isActive = active === tab.id;
        return (
          <button
            key={tab.id}
            data-tab={tab.id}
            role="tab"
            aria-selected={isActive}
            aria-controls={`${id}-panel-${tab.id}`}
            id={`${id}-tab-${tab.id}`}
            tabIndex={isActive ? 0 : -1}
            onClick={() => onChange(tab.id)}
            onKeyDown={handleKeyDown}
            className={
              isBorder
                ? `shrink-0 whitespace-nowrap px-4 py-2 text-sm font-medium transition-colors border-b-2 ${
                    isActive
                      ? `${tab.borderColor || "border-brand-700"} ${tab.activeColor || "text-brand-700"}`
                      : "border-transparent text-surface-500 hover:text-surface-700"
                  }`
                : `shrink-0 whitespace-nowrap px-3 py-2 text-sm font-medium transition-colors relative ${
                    isActive ? "text-surface-900" : "text-surface-500 hover:text-surface-700"
                  }`
            }
          >
            {tab.label}
            {!isBorder && isActive && (
              <span
                className={`absolute bottom-0 left-3 right-3 h-[2px] rounded-full ${tab.color || "bg-brand-600"}`}
              />
            )}
          </button>
        );
      })}
    </div>
  );
}
