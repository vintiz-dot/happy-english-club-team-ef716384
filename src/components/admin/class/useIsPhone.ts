import { useEffect, useState } from "react";

/**
 * True below Tailwind's `sm` (640 px), where a table becomes a RowList.
 * Presentation only. Used by the class sub-screens (ADM-TEACHING) whose rows
 * hold state or dialogs and so must render once, not once per breakpoint.
 */
export function useIsPhone(): boolean {
  const [phone, setPhone] = useState<boolean>(() =>
    typeof window === "undefined" ? false : window.matchMedia("(max-width: 639px)").matches,
  );
  useEffect(() => {
    const mql = window.matchMedia("(max-width: 639px)");
    const onChange = () => setPhone(mql.matches);
    mql.addEventListener("change", onChange);
    onChange();
    return () => mql.removeEventListener("change", onChange);
  }, []);
  return phone;
}
