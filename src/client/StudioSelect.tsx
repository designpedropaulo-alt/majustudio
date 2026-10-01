import { useEffect, useId, useRef, useState } from "react";
import "./studio-select.css";

type Option<T extends string> = {
  value: T;
  label: string;
};

const STUDIO_SELECT_OPEN_EVENT = "majustudio:studio-select-open";

export function StudioSelect<T extends string>({
  value,
  options,
  onChange,
  ariaLabel,
}: {
  value: T;
  options: Array<Option<T>>;
  onChange: (value: T) => void;
  ariaLabel: string;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const selectId = useId();
  const selected = options.find((option) => option.value === value) ?? options[0];

  useEffect(() => {
    function onPointerDown(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }

    function onOtherSelectOpen(event: Event) {
      const custom = event as CustomEvent<string>;
      if (custom.detail !== selectId) setOpen(false);
    }

    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    window.addEventListener(STUDIO_SELECT_OPEN_EVENT, onOtherSelectOpen as EventListener);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener(STUDIO_SELECT_OPEN_EVENT, onOtherSelectOpen as EventListener);
    };
  }, [selectId]);

  const toggleOpen = () => {
    setOpen((current) => {
      const next = !current;
      if (next) window.dispatchEvent(new CustomEvent(STUDIO_SELECT_OPEN_EVENT, { detail: selectId }));
      return next;
    });
  };

  return (
    <div className={`studioSelect ${open ? "open" : ""}`} ref={rootRef} data-label={ariaLabel}>
      <button
        className="studioSelectTrigger"
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={toggleOpen}
      >
        <span>{selected.label}</span>
        <span className="studioSelectChevron" aria-hidden="true" />
      </button>

      {open && (
        <div className="studioSelectMenu" role="listbox" aria-label={ariaLabel}>
          {options.map((option) => (
            <button
              className={`studioSelectOption ${option.value === value ? "active" : ""}`}
              type="button"
              role="option"
              aria-selected={option.value === value}
              key={option.value}
              onClick={() => {
                onChange(option.value);
                setOpen(false);
              }}
            >
              <span>{option.label}</span>
              {option.value === value && <span className="studioSelectCheck" aria-hidden="true">✓</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
