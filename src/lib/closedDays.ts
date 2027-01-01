// Closed days (20270102060000_closed_days.sql): the days the school is shut, on every calendar. One row per day; the
// screens show a run of days under one name as one line. src/lib/receptionHolidays only decorates the TV.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { ClosedDay, ClosedRun } from "@/lib/closedDayRules";

export * from "@/lib/closedDayRules";

const db = supabase as any;

/** The days closed now between two dates, oldest first. A day opened again is not in it. */
export async function readClosedDays(from: string, to: string): Promise<ClosedDay[]> {
  const { data, error } = await db.from("closed_days").select("date, name_vi, name_en").is("opened_at", null)
    .gte("date", from).lte("date", to).order("date");
  if (error) throw error;
  return (data ?? []) as ClosedDay[];
}

export const CLOSED_DAYS_KEY = "calendar-closed-days";

/** For the calendars: an unread list is no closed day, never an error over the lessons. */
export function useClosedDays(from: string, to: string): ClosedDay[] {
  const { data } = useQuery({
    queryKey: [CLOSED_DAYS_KEY, from, to],
    queryFn: () => readClosedDays(from, to),
    staleTime: 5 * 60_000,
    retry: 1,
  });
  return data ?? NONE;
}
const NONE: ClosedDay[] = [];

export async function closeDays(run: Pick<ClosedRun, "from" | "to" | "name_vi" | "name_en">): Promise<void> {
  const { error } = await db.rpc("closed_days_set", { p_from: run.from, p_to: run.to, p_name_vi: run.name_vi, p_name_en: run.name_en });
  if (error) throw error;
}

/** `lessonsAgain`: may the timetable make the lessons it never made? Cancelled lessons stay cancelled either way. */
export async function openDays(from: string, to: string, lessonsAgain: boolean): Promise<void> {
  const { error } = await db.rpc("closed_days_open", { p_from: from, p_to: to, p_lessons_again: lessonsAgain });
  if (error) throw error;
}
