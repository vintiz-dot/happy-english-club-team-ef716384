// Project Aurelia kit (Thread 02): every primitive of src/components/aurelia on made-up school
// content. No data is read; every name, amount and date here is invented.
import { useMemo, useState, type ReactNode } from "react";
import { Bar, BarChart, CartesianGrid, Tooltip, XAxis, YAxis } from "recharts";
import { Download, Plus } from "lucide-react";
import {
  ChartFrame,
  EmptyState,
  ErrorState,
  FilterBar,
  Money,
  Page,
  PageHeader,
  RowActions,
  RowItem,
  RowList,
  Section,
  SkeletonCard,
  SkeletonRows,
  SkeletonText,
  Split,
  Stat,
  StatRow,
  StatusBadge,
  Surface,
  SurfaceLink,
  Table,
  Tbody,
  Td,
  TdNum,
  TextLink,
  Th,
  Thead,
  Timeline,
  TimelineItem,
  Tr,
  UnderlineTabs,
  UnderlineTabsContent,
  chartTheme,
  type SortDirection,
  type Tone,
} from "@/components/aurelia";
import { BUTTON, BUTTON_SECONDARY, BUTTON_QUIET } from "@/components/student/nova/ivory";
import { cn } from "@/lib/utils";

const BUTTON_PRIMARY = `${BUTTON} bg-hec-action text-hec-on-action hover:bg-hec-action/90 active:bg-hec-action/80`;

type BillState = "paid" | "part" | "due" | "overdue";

interface Bill {
  id: string;
  name: string;
  className: string;
  billed: number;
  paid: number;
  state: BillState;
}

const BILLS: Bill[] = [
  { id: "b1", name: "Nguyễn Hoàng Phương Thảo Nguyên", className: "Flyers A (Tue/Thu)", billed: 1400000, paid: 1400000, state: "paid" },
  { id: "b2", name: "Trần Minh Khôi", className: "Starters Stars (Mon/Wed)", billed: 1250000, paid: 0, state: "overdue" },
  { id: "b3", name: "Lê Ngọc Bảo Anh", className: "Movers B", billed: 1120000, paid: 600000, state: "part" },
  { id: "b4", name: "Phạm Đức Huy", className: "Sun Class, Year 1", billed: 2100000, paid: 0, state: "due" },
  { id: "b5", name: "Vũ Thị Mai Phương", className: "Jupiter (Reach Higher 3)", billed: 1650000, paid: 1650000, state: "paid" },
];

const STATE: Record<BillState, { tone: Tone; word: string }> = {
  paid: { tone: "success", word: "Paid" },
  part: { tone: "neutral", word: "Part paid" },
  due: { tone: "warn", word: "Due 5 Dec" },
  overdue: { tone: "danger", word: "Overdue" },
};

const WEEKS = [
  { week: "8 Sep", present: 112, excused: 6 },
  { week: "15 Sep", present: 118, excused: 4 },
  { week: "22 Sep", present: 109, excused: 9 },
  { week: "29 Sep", present: 121, excused: 3 },
  { week: "6 Oct", present: 117, excused: 5 },
  { week: "13 Oct", present: 124, excused: 2 },
];

function Kicker({ children }: { children: ReactNode }) {
  return <p className="text-hec-caption font-medium uppercase tracking-wider text-hec-ink-faint">{children}</p>;
}

export default function AureliaKitPage() {
  const [query, setQuery] = useState("");
  const [onlyUnpaid, setOnlyUnpaid] = useState(false);
  const [sortKey, setSortKey] = useState<"name" | "billed">("name");
  const [sortDir, setSortDir] = useState<Exclude<SortDirection, "none">>("ascending");
  const [tab, setTab] = useState("bills");
  const [retrying, setRetrying] = useState(false);
  const t = chartTheme();

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = BILLS.filter(
      (b) =>
        (!q || b.name.toLowerCase().includes(q) || b.className.toLowerCase().includes(q)) &&
        (!onlyUnpaid || b.state !== "paid"),
    );
    const sorted = [...filtered].sort((a, b) =>
      sortKey === "name" ? a.name.localeCompare(b.name, "vi") : a.billed - b.billed,
    );
    return sortDir === "ascending" ? sorted : sorted.reverse();
  }, [query, onlyUnpaid, sortKey, sortDir]);

  const sortBy = (key: "name" | "billed") => {
    if (sortKey === key) setSortDir(sortDir === "ascending" ? "descending" : "ascending");
    else {
      setSortKey(key);
      setSortDir("ascending");
    }
  };
  const sortOf = (key: "name" | "billed"): SortDirection => (sortKey === key ? sortDir : "none");

  return (
    <div data-hec-theme="ivory" className="min-h-screen bg-hec-paper text-hec-ink">
      <Page variant="wide">
        <PageHeader
          breadcrumb={[{ label: "Finance", to: "/admin?tab=finance" }, { label: "Tuition", to: "/admin?tab=tuition" }, { label: "November 2026" }]}
          eyebrow="Finance"
          title="Tuition, November 2026"
          description={
            <>
              <p>Every bill for the month, as calculate-tuition saved it.</p>
              <p lang="vi" className="text-hec-small">Học phí tháng 11 năm 2026, theo hoá đơn đã lưu.</p>
            </>
          }
          meta={
            <>
              <span>128 children</span>
              <span>Updated 09:40</span>
              <StatusBadge tone="warn">2 bills to check</StatusBadge>
            </>
          }
          actions={
            <>
              <button type="button" className={BUTTON_PRIMARY}>
                <Plus aria-hidden="true" className="h-5 w-5" />
                Record a payment
              </button>
              <button type="button" className={BUTTON_SECONDARY}>
                <Download aria-hidden="true" className="h-5 w-5" />
                Export the month
              </button>
            </>
          }
        />

        <StatRow phoneColumns={1}>
          <Stat
            label="Billed"
            value={<Money amount={182450000} />}
            period="November"
            comparison="Up 3.200.000 ₫ on October"
            direction="up"
          />
          <Stat
            label="Collected"
            value={<Money amount={151300000} />}
            period="1 to 28 November"
            hint="Receipts only; opening balances are not cash."
          />
          <Stat
            label="Still to pay"
            value={<Money amount={31150000} />}
            period="Across 23 families"
            action={{ label: "See unpaid bills", onClick: () => setTab("unpaid") }}
          />
          <Stat label="Children billed" value="128" unit="children" comparison="Same as October" direction="same" />
        </StatRow>

        <Split
          phoneOrder="main-first"
          asideLabel="This family"
          stickyAside
          main={
            <Section
              divided={false}
              title="Bills"
              description="Search by a child's name or a class. The list filters as you type."
              action={<TextLink to="/admin?tab=tuition" arrow>Open Tuition</TextLink>}
            >
              <UnderlineTabs
                label="Bill views"
                value={tab}
                onValueChange={setTab}
                items={[
                  { value: "bills", label: "All bills", count: BILLS.length },
                  { value: "unpaid", label: "Unpaid", count: BILLS.filter((b) => b.state !== "paid").length },
                  { value: "states", label: "States" },
                ]}
              >
                <UnderlineTabsContent value="bills">
                  <div className="space-y-4">
                    <FilterBar
                      query={query}
                      onQueryChange={setQuery}
                      placeholder="Name or class"
                      resultCount={rows.length}
                      onReset={query || onlyUnpaid ? () => { setQuery(""); setOnlyUnpaid(false); } : undefined}
                    >
                      <label className="inline-flex min-h-hec-target items-center gap-2 text-hec-small text-hec-ink">
                        <input
                          type="checkbox"
                          checked={onlyUnpaid}
                          onChange={(e) => setOnlyUnpaid(e.target.checked)}
                          className="h-5 w-5 rounded-hec-sm border-hec-line-strong accent-hec-ink"
                        />
                        Only unpaid
                      </label>
                    </FilterBar>

                    {rows.length === 0 ? (
                      <EmptyState
                        kind="filtered"
                        title="No bill matches"
                        action={
                          <button type="button" className={BUTTON_SECONDARY} onClick={() => { setQuery(""); setOnlyUnpaid(false); }}>
                            Clear the search
                          </button>
                        }
                      />
                    ) : (
                      <>
                        <div className="hidden sm:block">
                          <Table caption="Bills for November 2026">
                            <Thead>
                              <tr>
                                <Th sortable sort={sortOf("name")} onSort={() => sortBy("name")}>Child</Th>
                                <Th>State</Th>
                                <Th numeric sortable sort={sortOf("billed")} onSort={() => sortBy("billed")}>Billed</Th>
                                <Th numeric>Paid</Th>
                                <Th>
                                  <span className="sr-only">Actions</span>
                                </Th>
                              </tr>
                            </Thead>
                            <Tbody>
                              {rows.map((b) => (
                                <Tr key={b.id} selected={b.id === "b3"}>
                                  <Td>
                                    <p className="whitespace-normal break-words font-medium text-hec-ink [hyphens:none]">{b.name}</p>
                                    <p className="text-hec-ink-soft">{b.className}</p>
                                  </Td>
                                  <Td>
                                    <StatusBadge tone={STATE[b.state].tone}>{STATE[b.state].word}</StatusBadge>
                                  </Td>
                                  <TdNum>
                                    <Money amount={b.billed} />
                                  </TdNum>
                                  <TdNum>
                                    <Money amount={b.paid} />
                                  </TdNum>
                                  <Td>
                                    <RowActions>
                                      <button type="button" className={cn(BUTTON_QUIET, "px-3 text-hec-small")}>
                                        Open bill
                                      </button>
                                    </RowActions>
                                  </Td>
                                </Tr>
                              ))}
                            </Tbody>
                          </Table>
                        </div>
                        <RowList className="sm:hidden" aria-label="Bills for November 2026">
                          {rows.map((b) => (
                            <RowItem
                              key={b.id}
                              to={`/admin?tab=tuition&bill=${b.id}`}
                              title={b.name}
                              description={b.className}
                              trailing={<StatusBadge tone={STATE[b.state].tone}>{STATE[b.state].word}</StatusBadge>}
                              fields={[
                                { label: "Billed", value: <Money amount={b.billed} />, numeric: true },
                                { label: "Paid", value: <Money amount={b.paid} />, numeric: true },
                              ]}
                            />
                          ))}
                        </RowList>
                      </>
                    )}
                  </div>
                </UnderlineTabsContent>

                <UnderlineTabsContent value="unpaid">
                  <RowList aria-label="Unpaid bills">
                    {BILLS.filter((b) => b.state !== "paid").map((b) => (
                      <RowItem
                        key={b.id}
                        title={b.name}
                        description={b.className}
                        trailing={<Money amount={b.billed - b.paid} tone={b.state === "overdue" ? "owed" : undefined} />}
                        actions={
                          <button type="button" className={cn(BUTTON_SECONDARY, "px-4 text-hec-small")}>
                            Record a payment
                          </button>
                        }
                      />
                    ))}
                  </RowList>
                </UnderlineTabsContent>

                <UnderlineTabsContent value="states">
                  <div className="grid gap-6 md:grid-cols-2">
                    <Surface tone="quiet">
                      <EmptyState kind="none" title="No homework this week" body="Bài tập tuần này chưa có." compact />
                    </Surface>
                    <Surface tone="quiet">
                      <EmptyState kind="processing" title="The lesson report is being written" compact />
                    </Surface>
                    <Surface tone="quiet">
                      <EmptyState kind="forbidden" compact />
                    </Surface>
                    <Surface tone="quiet">
                      <EmptyState kind="failed" compact />
                    </Surface>
                  </div>
                </UnderlineTabsContent>
              </UnderlineTabs>
            </Section>
          }
          aside={
            <>
              <Surface tone="raised" as="section" aria-labelledby="kit-family-total">
                <Kicker>Family of Trần Minh Khôi</Kicker>
                <h2 id="kit-family-total" className="mt-2 font-display text-hec-h2 font-medium text-hec-ink">
                  November bill
                </h2>
                <dl className="mt-4 space-y-2 text-hec-body text-hec-ink">
                  <div className="flex items-baseline justify-between gap-4">
                    <dt className="min-w-0 text-hec-ink-soft">Tuition, 10 lessons</dt>
                    <dd className="shrink-0"><Money amount={1400000} /></dd>
                  </div>
                  <div className="flex items-baseline justify-between gap-4">
                    <dt className="min-w-0 text-hec-ink-soft">Sibling discount</dt>
                    <dd className="shrink-0"><Money amount={-150000} /></dd>
                  </div>
                  <div className="flex items-baseline justify-between gap-4 border-t-2 border-hec-ink pt-3">
                    <dt className="min-w-0 font-semibold">Total due</dt>
                    <dd className="shrink-0 text-hec-h1 font-semibold">
                      <Money amount={1250000} />
                    </dd>
                  </div>
                </dl>
                <p className="mt-2">
                  <Money amount={1250000} tone="owed" toneLabel="Overdue since 5 November" className="text-hec-small" />
                </p>
              </Surface>

              <Section title="Recent activity" size="md" as="h2">
                <Timeline>
                  <TimelineItem
                    date="Thu 26 Nov, 17:42"
                    dateTime="2026-11-26T17:42"
                    title="Reminder sent on Zalo"
                    body="Sent to the parent's number on file."
                  />
                  <TimelineItem
                    date="Tue 17 Nov"
                    dateTime="2026-11-17"
                    title="Lesson cancelled: Starters Stars"
                    body="Not charged. Buổi học đã huỷ, không tính phí."
                    tone="danger"
                    toneLabel="Cancelled"
                  />
                  <TimelineItem
                    date="Sun 1 Nov"
                    dateTime="2026-11-01"
                    title="Bill created"
                    tone="brass"
                    action={{ label: "Open the bill", to: "/admin?tab=tuition&bill=b2" }}
                  />
                </Timeline>
              </Section>
            </>
          }
        />

        <Section
          title="Attendance this term"
          description="Weekly totals across every class. Số buổi có mặt theo tuần."
          action={<TextLink to="/admin?tab=reports" arrow>Open reports</TextLink>}
        >
          <div className="grid gap-8 lg:grid-cols-2 lg:gap-12">
            <ChartFrame
              title="Present and excused, by week"
              unit="children"
              period="8 September to 13 October 2026"
              summary="Present children rose from 112 in the week of 8 September to 124 in the week of 13 October; excused absences fell from 6 to 2."
              legend={[
                { label: "Present", series: 1 },
                { label: "Excused", series: 4 },
              ]}
            >
              <BarChart data={WEEKS} barGap={4} margin={{ top: 8, right: 0, bottom: 0, left: -16 }}>
                <CartesianGrid {...t.gridProps} />
                <XAxis dataKey="week" {...t.axisProps} />
                <YAxis {...t.axisProps} />
                <Tooltip {...t.tooltipProps} />
                <Bar dataKey="present" name="Present" fill={t.series[0]} radius={[4, 4, 0, 0]} {...t.animationProps} />
                <Bar dataKey="excused" name="Excused" fill={t.series[3]} radius={[4, 4, 0, 0]} {...t.animationProps} />
              </BarChart>
            </ChartFrame>
            <ChartFrame
              title="Homework handed in, by week"
              unit="pieces of work"
              period="December 2026"
              summary="December has no homework set yet, so there is nothing to chart."
              empty
              emptyTitle="No homework set this month"
            >
              <BarChart data={[]} />
            </ChartFrame>
          </div>
        </Section>

        <Section title="Surfaces and states" description="The one card recipe in its five tones, and the state labels.">
          <div className="space-y-8">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
              {(["plain", "raised", "sunken", "honey", "quiet"] as const).map((tone) => (
                <Surface key={tone} tone={tone}>
                  <Kicker>{tone}</Kicker>
                  <p className="mt-2 font-display text-hec-h2 font-medium text-hec-ink">Flyers A</p>
                  <p className="text-hec-small text-hec-ink-soft">Tue and Thu, 17:30</p>
                </Surface>
              ))}
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <SurfaceLink to="/student/homework" className="space-y-1">
                <Kicker>The next thing</Kicker>
                <p className="font-display text-hec-h2 font-medium text-hec-ink">Unit 5 reading log</p>
                <p className="text-hec-small text-hec-ink-soft">Due Thu 3 Dec · Hạn nộp thứ Năm 3/12</p>
              </SurfaceLink>
              <Surface as="button" interactive onClick={() => undefined}>
                <Kicker>Surface as a button</Kicker>
                <p className="mt-1 font-display text-hec-h2 font-medium text-hec-ink">Choose this class</p>
                <p className="text-hec-small text-hec-ink-soft">Hover lifts by fading a shadow, never by scaling.</p>
              </Surface>
            </div>
            <div className="flex flex-wrap gap-3">
              <StatusBadge tone="neutral">Draft</StatusBadge>
              <StatusBadge tone="success">Present</StatusBadge>
              <StatusBadge tone="warn">Due soon</StatusBadge>
              <StatusBadge tone="danger">Overdue</StatusBadge>
              <StatusBadge tone="brass">Level 4</StatusBadge>
              <Money amount={1650000} tone="paid" />
            </div>
          </div>
        </Section>

        <Section title="Loading and failure" description="Shaped like the content; a failed read says so and offers a retry.">
          <div className="grid gap-6 lg:grid-cols-3">
            <SkeletonCard figure label="Loading the month's totals" />
            <Surface>
              <SkeletonText heading lines={4} label="Loading the lesson report" />
            </Surface>
            <Surface padding="sm">
              <SkeletonRows rows={4} avatar label="Loading the register" />
            </Surface>
          </div>
          <ErrorState
            className="mt-6"
            title="The register could not be loaded"
            body="Nothing was changed. Check the connection and try again. Không tải được danh sách điểm danh."
            onRetry={() => {
              setRetrying(true);
              window.setTimeout(() => setRetrying(false), 1500);
            }}
            retrying={retrying}
          />
        </Section>

        <Section title="Type" description="Newsreader for the few headings; the system sans for everything read or counted.">
          <div className="space-y-6">
            <p className="font-display text-hec-hero font-medium text-hec-ink">Chào mừng, Nguyễn Hoàng Phương Thảo Nguyên</p>
            <p className="font-display text-hec-display font-medium text-hec-ink">Good evening, Trần Minh Khôi</p>
            <p className="font-display text-hec-h1 font-medium italic text-hec-ink">A term of steady reading</p>
            <p className="font-display text-hec-h2 font-medium text-hec-ink">Starters Stars (Mon/Wed)</p>
            <p className="text-hec-figure font-semibold tabular-nums text-hec-ink">
              <Money amount={182450000} />
            </p>
            <p className="max-w-prose text-hec-body text-hec-ink">
              Body text stays in the system sans, at 16 px with a generous line height, so stacked marks such as ễ, ậ
              and Ễ never touch the line above. Chữ thân bài giữ phông hệ thống.
            </p>
          </div>
        </Section>

        <Section divided={false} aria-label="Page header at hero size">
          <Surface tone="sunken" padding="lg">
            <PageHeader
              as="h2"
              size="hero"
              eyebrow="Family"
              title="Thảo Nguyên's term so far"
              description="Seven units read, three talks recorded, every lesson attended since October."
            />
          </Surface>
        </Section>
      </Page>
    </div>
  );
}
