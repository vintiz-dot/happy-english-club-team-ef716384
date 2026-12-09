// What one phone alert says (owner, 9 Dec 2026: lesson reports reach parents as free phone alerts).
// The parent page's service worker (public/service-worker.js, "push") shows title and body and opens url on a tap;
// tag makes a second alert for the same report replace the first instead of stacking.

export interface AlertJob {
  studentName: string;
  className: string;
  lessonDate: string; // YYYY-MM-DD
  token: string; // the child's secret page, /r/<token>
  reportId: string;
}

export interface AlertPayload { title: string; body: string; url: string; tag: string }

export function pushPayload(j: AlertJob): AlertPayload {
  const name = j.studentName.trim().slice(0, 60) || "con";
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(j.lessonDate);
  const day = m ? `${m[3]}/${m[2]}` : "";
  const where = [j.className.trim().slice(0, 40), day].filter(Boolean).join(", ");
  return {
    title: `Báo cáo buổi học mới · ${name}`,
    body: `${where ? where + ". " : ""}Bấm để xem lớp đã học gì và con học thế nào.`,
    url: `/r/${j.token}`,
    tag: `report-${j.reportId}`,
  };
}
