import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import Layout from "@/components/Layout";
import { useAuth } from "@/hooks/useAuth";
import { Page, PageHeader } from "@/components/aurelia";
import { SessionGenerator } from "@/components/admin/SessionGenerator";
import GlobalCalendar from "@/components/schedule/GlobalCalendar";
import AddSessionModal from "@/components/admin/AddSessionModal";

const Schedule = () => {
  const queryClient = useQueryClient();
  const { role } = useAuth();
  const [addSessionDate, setAddSessionDate] = useState<Date | null>(null);
  const [editSession, setEditSession] = useState<any>(null);
  // ?session=<id> opens that lesson's register once (the admin home's "register not taken" rows);
  // the calendar reads it as the signed-in person and removes the parameter when the sheet closes.
  // Aurelia C1: the calendar here also keeps its view and date in the address (?view=, ?date=) and
  // opens a clicked lesson as its own history entry (?session=, pushed), so Back from a lesson, from
  // the lesson report or from a class keeps the period, and a reload shows the same week.
  const [searchParams] = useSearchParams();
  const sessionParam = searchParams.get("session") || undefined;

  const handleAddSession = (date: Date) => {
    setAddSessionDate(date);
  };

  const handleEditSession = (session: any) => {
    setEditSession(session);
  };

  return (
    <Layout>
      <Page variant="wide" className="space-y-6 lg:space-y-6">
        <PageHeader
          title={role === "student" ? "My Classes" : role === "teacher" ? "My Schedule" : "Schedule"}
          description={
            role === "student"
              ? "View your class schedule and attendance"
              : role === "teacher"
              ? "View your teaching schedule and mark attendance"
              : "Every class's lessons, week by week. Open a lesson to see who came, change its status, edit it or cancel it."
          }
        />

        <GlobalCalendar
          role={role as "admin" | "teacher" | "student"}
          onAddSession={role === "admin" ? handleAddSession : undefined}
          onEditSession={role === "admin" ? handleEditSession : undefined}
          initialSessionId={role === "student" ? undefined : sessionParam}
          keepInAddress
        />

        {/* C2 (R5 Major S1): the monthly sync is a tool used once a month, so it sits under the calendar; above it,
            it pushed today's lessons below the first screen on a phone and at 1280 x 900. */}
        {role === "admin" && (
          <SessionGenerator onSuccess={() => queryClient.invalidateQueries({ queryKey: ["calendar-sessions"] })} />
        )}
      </Page>

      {addSessionDate && role === "admin" && (
        <AddSessionModal
          classId=""
          date={addSessionDate}
          open={!!addSessionDate}
          onClose={() => setAddSessionDate(null)}
          onSuccess={() => {
            queryClient.invalidateQueries({ queryKey: ["calendar-sessions"] });
            setAddSessionDate(null);
          }}
        />
      )}
    </Layout>
  );
};

export default Schedule;
