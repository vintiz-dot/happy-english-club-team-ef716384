/**
 * The first home of a REAL child who is not in a class yet (Aurelia STU-HOME). It used to show a made-up class
 * table with ranks and medals, made-up challenges and a made-up timetable behind a small "Demo Mode" badge; a child
 * cannot tell those from their own, and ranks are not what this school rewards (brief E4, E7, I4).
 * Now it says plainly what the child will find once enrolled, with no figure that is not theirs, and offers the one
 * real action: the class catalogue, where a request to join is sent.
 * Composition: the header (eyebrow, "Welcome, {name}", one sentence); from lg the catalogue as the main column and
 * "What you will find here" beside it; on a phone the short list first, then the catalogue.
 */
import { BookOpen, Award, GraduationCap, Sparkles, Video, type LucideIcon } from "lucide-react";
import { Page, PageHeader, Section, Split } from "@/components/aurelia";
import { Bi } from "@/components/student/band/Bi";
import { givenName } from "@/lib/givenName";
import { useCopy } from "@/lib/copy/useCopy";
import type { StudentCopyKey } from "@/lib/copy/student";
import { ClassCatalog } from "./ClassCatalog";
import { WelcomeTour } from "./WelcomeTour";

interface DemoDashboardProps {
  student: {
    id: string;
    full_name: string;
    avatar_url: string | null;
  } | null;
  studentId: string;
}

const FIND: { icon: LucideIcon; copy: StudentCopyKey }[] = [
  { icon: BookOpen, copy: "demo.find.homework" },
  { icon: GraduationCap, copy: "demo.find.lessons" },
  { icon: Sparkles, copy: "demo.find.points" },
  { icon: Award, copy: "demo.find.badges" },
  { icon: Video, copy: "demo.find.videos" },
];

export function DemoDashboard({ student, studentId }: DemoDashboardProps) {
  const { en } = useCopy();
  const firstName = givenName(student?.full_name || "Student") || "Student";

  return (
    <div data-hec-theme="ivory">
      <WelcomeTour />
      <Page variant="workspace" className="px-0 pt-0 sm:px-0 lg:px-0 lg:pt-2">
        <div id="demo-hero">
          <PageHeader
            eyebrow={<Bi k="demo.eyebrow" viClassName="hidden" />}
            title={<Bi k="demo.title" vars={{ name: firstName }} />}
            description={<Bi k="demo.body" />}
          />
        </div>

        <Split
          phoneOrder="aside-first"
          ratio="7-5"
          asideLabel={en("demo.findTitle")}
          main={
            <div id="demo-enroll">
              <Section title={<Bi k="demo.joinTitle" />} description={<Bi k="demo.joinBody" />}>
                <ClassCatalog studentId={studentId} />
              </Section>
            </div>
          }
          aside={
            <div id="demo-find">
              <Section title={<Bi k="demo.findTitle" />} size="md">
                <ul className="space-y-4">
                  {FIND.map(({ icon: Icon, copy }) => (
                    <li key={copy} className="flex items-start gap-3">
                      <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-hec-line bg-hec-surface text-hec-ink">
                        <Icon className="h-5 w-5" />
                      </span>
                      <span className="min-w-0 pt-2 text-hec-body text-hec-ink">
                        <Bi k={copy} />
                      </span>
                    </li>
                  ))}
                </ul>
              </Section>
            </div>
          }
        />
      </Page>
    </div>
  );
}
