import { Badge } from "@/components/ui/badge";
import { AlertCircle, AlertTriangle, CheckCircle2, Circle, PlusCircle, type LucideIcon } from "lucide-react";

export type PaymentStatus = 'overpaid' | 'settled' | 'underpaid' | 'unpaid' | 'open' | 'settled_later';

export interface TuitionStatusInput {
  carryOutDebt: number;
  carryOutCredit: number;
  totalAmount: number;
  monthPayments: number;
  settledInMonth?: string | null;
}

/**
 * Determine payment status based on carry-out balances
 * Single source of truth for both Admin and Student views
 */
export function getPaymentStatus(data: TuitionStatusInput): PaymentStatus {
  const { carryOutDebt, carryOutCredit, totalAmount, monthPayments, settledInMonth } = data;

  if (carryOutCredit > 0) return 'overpaid';
  if (carryOutDebt === 0 && carryOutCredit === 0 && totalAmount > 0) return 'settled';
  if (carryOutDebt > 0 && settledInMonth) return 'settled_later';
  if (monthPayments > 0 && carryOutDebt > 0) return 'underpaid';
  if (carryOutDebt > 0) return 'unpaid';
  return 'open';
}

/**
 * Render status badge for tuition - shared across Admin and Student views.
 * C4 (R7 Minor 9, R6 Minor 11): the raw palette fills (`bg-blue-500`, `green-*`, `amber-*`,
 * `dark:`) are gone. It draws the same words as before through the Badge's own variants,
 * which carry both themes, with an icon beside each word (never colour alone): the Ivory
 * map below. Unpaid stays the warning (R2 Minor 1): red is for overdue, which nothing in
 * the data says.
 */
export function getTuitionStatusBadge(status: PaymentStatus, settledInMonth?: string | null) {
  return getIvoryTuitionStatusBadge(status, settledInMonth);
}

/**
 * Ivory (A4.6) look for the same statuses, beside the old map (admin screens keep
 * getTuitionStatusBadge until the staff area flips). Same words as the old badges;
 * each state carries an icon and a word, never colour alone (DESIGN_SYSTEM s.14).
 * Credit (overpaid) and open are not alarms: neutral.
 */
export const ivoryTuitionStatus: Record<PaymentStatus, { variant: "success" | "warning" | "destructive" | "secondary"; Icon: LucideIcon }> = {
  overpaid: { variant: "secondary", Icon: PlusCircle },
  settled: { variant: "success", Icon: CheckCircle2 },
  settled_later: { variant: "success", Icon: CheckCircle2 },
  underpaid: { variant: "warning", Icon: AlertTriangle },
  unpaid: { variant: "warning", Icon: AlertCircle },
  open: { variant: "secondary", Icon: Circle },
};

export function getIvoryTuitionStatusBadge(status: PaymentStatus, settledInMonth?: string | null) {
  const { variant, Icon } = ivoryTuitionStatus[status] ?? ivoryTuitionStatus.open;
  const label =
    status === 'overpaid' ? 'Overpaid'
    : status === 'settled' ? 'Settled'
    : status === 'settled_later' ? (settledInMonth ? `Settled in ${settledInMonth}` : 'Settled Later')
    : status === 'underpaid' ? 'Underpaid'
    : status === 'unpaid' ? 'Unpaid'
    : 'Open';
  return (
    <Badge variant={variant} className="whitespace-nowrap">
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden />
      {label}
    </Badge>
  );
}
