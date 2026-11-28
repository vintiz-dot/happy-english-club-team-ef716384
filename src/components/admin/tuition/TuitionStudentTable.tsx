import { Link, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { CreditCard, Eye, Award, Percent } from "lucide-react";
import { getPaymentStatus, getIvoryTuitionStatusBadge } from "@/lib/tuitionStatus";
import { getAvatarUrl } from "@/lib/avatars";
import { formatVND } from "@/lib/money";
import { Table, Thead, Tbody, Th, Tr, Td, TdNum, RowActions, RowList, RowItem, FOCUS, NAME } from "@/components/aurelia";
import { cn } from "@/lib/utils";
import { dayjs } from "@/lib/date";

interface TuitionStudentTableProps {
  items: any[];
  month: string;
  onRecordPay: (item: any) => void;
  selectionMode?: boolean;
  selectedIds: Set<string>;
  onToggleSelect: (studentId: string) => void;
  onToggleAll: () => void;
}

/** The balance cell's text, exactly as this table printed it before (debt plain, credit with its word). */
function balanceText(balance: number) {
  return balance > 0 ? formatVND(balance) : balance < 0 ? `Credit +${formatVND(Math.abs(balance))}` : "—";
}

/**
 * Dense table view of the tuition list — optimised for desktop power
 * admins who want to scan dozens of students at once. Mirrors the same
 * status flags as TuitionStudentCard but trades padding for density.
 * Below `xl` (where eight columns would not fit without cutting an amount)
 * the same rows are a RowList: name, state, balance, then the actions.
 */
export function TuitionStudentTable({
  items,
  month,
  onRecordPay,
  selectionMode = false,
  selectedIds,
  onToggleSelect,
  onToggleAll,
}: TuitionStudentTableProps) {
  const navigate = useNavigate();

  const allSelected = items.length > 0 && selectedIds.size === items.length;

  const rows = items.map((item) => {
    const status = getPaymentStatus({
      carryOutDebt: item.carry_out_debt ?? 0,
      carryOutCredit: item.carry_out_credit ?? 0,
      totalAmount: item.total_amount ?? 0,
      monthPayments: item.recorded_payment ?? 0,
      settledInMonth: item.settled_in_month,
    });
    const studentName = (item.students as any)?.full_name ?? "—";
    const classNames = (item as any).classes?.map((c: any) => c.name).join(", ") || "No class";
    const balance = item.balance ?? 0;
    const isSelected = selectedIds.has(item.student_id);
    return { item, status, studentName, classNames, balance, isSelected };
  });

  const carriedIn = (item: any) =>
    (item.carry_in_debt ?? 0) > 0
      ? <>{formatVND(item.carry_in_debt)}<span className="block text-hec-caption text-hec-ink-soft">unpaid</span></>
      : (item.carry_in_credit ?? 0) > 0
        ? <>−{formatVND(item.carry_in_credit)}<span className="block text-hec-caption text-hec-ink-soft">credit</span></>
        : <span className="text-hec-ink-soft">—</span>;

  const flags = (item: any) => (
    <>
      {(item.students as any)?.is_active === false && (
        <Badge
          variant="secondary"
          title="No longer enrolled — shown because they were active during this month"
        >
          Inactive
        </Badge>
      )}
      {item.hasDiscount && (
        <Badge variant="secondary" className="gap-1 px-2">
          <Percent className="h-3.5 w-3.5" aria-hidden />
          Discount
        </Badge>
      )}
      {item.hasSiblings && (
        <Badge variant="secondary" className="gap-1 px-2">
          <Award className="h-3.5 w-3.5" aria-hidden />
          Sibling
        </Badge>
      )}
    </>
  );

  const actions = (item: any, studentName: string) => (
    <>
      <Button
        size="icon"
        variant="ghost"
        className="min-h-hec-target min-w-hec-target"
        onClick={() => onRecordPay(item)}
        title="Record payment"
        aria-label={`Record a payment for ${studentName}`}
      >
        <CreditCard className="h-5 w-5" aria-hidden />
      </Button>
      <Button
        size="icon"
        variant="ghost"
        className="min-h-hec-target min-w-hec-target"
        onClick={() => navigate(`/students/${item.student_id}`)}
        title="View student"
        aria-label={`Open ${studentName}'s page`}
      >
        <Eye className="h-5 w-5" aria-hidden />
      </Button>
    </>
  );

  return (
    <>
      <div className="hidden xl:block">
        <Table caption={`Tuition bills, ${dayjs(`${month}-01`).format("MMMM YYYY")}`}>
          {/* Not sticky: the app's own top bar is sticky at the top, and the
              header slid under it. */}
          <Thead sticky={false}>
            <tr>
              {selectionMode && (
                <Th className="w-10">
                  <Checkbox checked={allSelected} onCheckedChange={onToggleAll} aria-label="Select all" />
                </Th>
              )}
              <Th>Student</Th>
              <Th>Class</Th>
              <Th>Status</Th>
              <Th numeric>Carried in</Th>
              <Th numeric>Payable</Th>
              <Th numeric>Paid</Th>
              <Th numeric>Balance</Th>
              <Th numeric>Actions</Th>
            </tr>
          </Thead>
          <Tbody>
            {rows.map(({ item, status, studentName, classNames, balance, isSelected }) => (
              <Tr key={item.id} selected={isSelected} data-status={status} className={isSelected ? undefined : "hover:bg-hec-sunken/60"}>
                {selectionMode && (
                  <Td>
                    <Checkbox
                      checked={isSelected}
                      onCheckedChange={() => onToggleSelect(item.student_id)}
                      aria-label={`Select ${studentName}`}
                    />
                  </Td>
                )}
                <Td>
                  <div className="flex min-w-0 items-start gap-3">
                    <Avatar className="h-8 w-8 shrink-0">
                      <AvatarImage
                        src={getAvatarUrl((item.students as any)?.avatar_url) || undefined}
                        alt=""
                        className="object-cover"
                      />
                      <AvatarFallback className="bg-hec-sunken text-hec-caption font-medium text-hec-ink-soft">
                        {studentName.split(" ").map((n: string) => n[0]).join("").slice(0, 2).toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                    <div className="min-w-0 space-y-1">
                      {/* The name is the row's link (DS s.13: never cut). */}
                      <Link
                        to={`/students/${item.student_id}`}
                        className={cn(NAME, "block rounded-hec-sm font-medium text-hec-ink underline-offset-4 hover:underline", FOCUS)}
                      >
                        {studentName}
                      </Link>
                      <div className="flex flex-wrap items-center gap-2">{flags(item)}</div>
                    </div>
                  </div>
                </Td>
                <Td className="max-w-[200px] text-hec-small text-hec-ink-soft">{classNames}</Td>
                <Td>{getIvoryTuitionStatusBadge(status, item.settled_in_month)}</Td>
                <TdNum className="font-sans text-hec-small text-hec-ink">{carriedIn(item)}</TdNum>
                <TdNum className="font-sans font-medium text-hec-ink">{formatVND(item.finalPayable)}</TdNum>
                <TdNum className="font-sans text-hec-ink">{formatVND(item.recorded_payment ?? 0)}</TdNum>
                <TdNum className={`font-sans font-semibold ${balance === 0 ? "text-hec-ink-soft" : "text-hec-ink"}`}>
                  {balanceText(balance)}
                </TdNum>
                <Td>
                  <RowActions>{actions(item, studentName)}</RowActions>
                </Td>
              </Tr>
            ))}
          </Tbody>
        </Table>
      </div>

      <RowList className="xl:hidden" aria-label={`Tuition bills, ${dayjs(`${month}-01`).format("MMMM YYYY")}`}>
        {rows.map(({ item, status, studentName, classNames, balance, isSelected }) => (
          <RowItem
            key={item.id}
            selected={isSelected}
            // In selection mode the row is not a link, so the checkbox can be pressed.
            to={selectionMode ? undefined : `/students/${item.student_id}`}
            title={studentName}
            description={classNames}
            leading={
              selectionMode ? (
                <Checkbox
                  checked={isSelected}
                  onCheckedChange={() => onToggleSelect(item.student_id)}
                  aria-label={`Select ${studentName}`}
                  className="mt-1"
                />
              ) : undefined
            }
            trailing={<span className="whitespace-nowrap text-hec-body font-semibold tabular-nums text-hec-ink">{balanceText(balance)}</span>}
            fields={[
              { label: "Status", value: getIvoryTuitionStatusBadge(status, item.settled_in_month) },
              { label: "Payable", value: formatVND(item.finalPayable), numeric: true },
              { label: "Paid", value: formatVND(item.recorded_payment ?? 0), numeric: true },
              { label: "Carried in", value: carriedIn(item), numeric: true },
            ]}
            actions={
              <>
                <div className="flex flex-wrap items-center gap-2">{flags(item)}</div>
                <Button
                  variant="outline"
                  className="min-h-hec-target gap-2"
                  onClick={() => onRecordPay(item)}
                >
                  <CreditCard className="h-4 w-4" aria-hidden />
                  Record payment
                </Button>
              </>
            }
          />
        ))}
      </RowList>
    </>
  );
}
