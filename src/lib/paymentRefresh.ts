/**
 * After ANY payment is recorded, edited or deleted, the admin home's "Balances to check" and the
 * Finance overview are read again (Project Aurelia C5, R8-ADMIN H7). The two family payment dialogs
 * did since C4 (PendingFamilyPayments `invalidateAfterFamilyPayment`); the single-payment paths
 * (Finance > Recorded, Record payment, Quick pay, the student Batch dialog, the family payment
 * dialog) did not, so a child's balance on the home could stay stale after a payment.
 *
 * A read only: nothing here writes or prices. Each caller keeps its own list refreshes beside it.
 */
import type { QueryClient } from "@tanstack/react-query";

/** AdminAlerts `useBalancesToCheck` (["admin-balances-to-check", day]) and useFinanceOverview (["finance-overview", month]). */
export const ADMIN_HOME_PAYMENT_KEYS = ["admin-balances-to-check", "finance-overview"] as const;

/** Read the admin home's balances and the Finance overview again, for every day and month cached. */
export function invalidateAdminHomeAfterPayment(queryClient: QueryClient): void {
  for (const key of ADMIN_HOME_PAYMENT_KEYS) void queryClient.invalidateQueries({ queryKey: [key] });
}
