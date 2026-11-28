/**
 * Admin home: the school's day (Hanoi), as state that changes only when the
 * day itself changes.
 *
 * A home left open overnight on the front-desk PC must move to the new day at
 * Hanoi midnight: today's lessons, the date and the greeting. The clock is read
 * once a minute (and again when the tab becomes visible, because background
 * timers are throttled), but React state is set ONLY when the value differs,
 * so a reader re-renders once a day (the greeting: at its three boundaries),
 * never every minute.
 */
import { useEffect, useState } from "react";
import { nowBangkok } from "@/lib/date";

export type PartOfDay = "morning" | "afternoon" | "evening";

/** Today in Hanoi, "YYYY-MM-DD" (the same value as `todayKey()`). */
const readDayKey = (): string => nowBangkok().format("YYYY-MM-DD");

/** The part of the Hanoi day, for the greeting. */
const readPartOfDay = (): PartOfDay => {
  const h = nowBangkok().hour();
  return h < 12 ? "morning" : h < 18 ? "afternoon" : "evening";
};

/** A value read from the Hanoi clock, held as state that changes only when the value does. */
function useHanoiValue<T extends string>(read: () => T): T {
  const [value, setValue] = useState<T>(read);
  useEffect(() => {
    // Setting the same string again is a no-op for React: no re-render.
    const check = () => setValue(read());
    const id = window.setInterval(check, 60_000);
    const onVisible = () => {
      if (document.visibilityState === "visible") check();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [read]);
  return value;
}

/** Today's date in Hanoi; changes at Hanoi midnight and at no other time. */
export function useHanoiDayKey(): string {
  return useHanoiValue(readDayKey);
}

/** Morning / afternoon / evening in Hanoi; changes at 12:00, 18:00 and midnight. */
export function useHanoiPartOfDay(): PartOfDay {
  return useHanoiValue(readPartOfDay);
}
