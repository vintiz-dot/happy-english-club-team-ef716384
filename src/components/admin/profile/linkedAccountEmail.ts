/**
 * The e-mail of the sign-in account linked to a record (a child, a family, a teacher), for the profile's header.
 *
 * C6 (R9-ADMIN carried, Performance): each profile asked `manage-admin-users` for EVERY account ("listUsers") each time
 * it opened, to find one e-mail. It is the same call, now held for a minute and shared by the student, family and
 * teacher profiles, so going through a family's children asks once. An account that is not in the list held is read
 * again at once (it may have been made a moment ago), so a fresh link never reads as "not linked". `failed` when the
 * call did not answer, as before, so the header can say the address could not be loaded.
 *
 * Needs backend for the real fix: a one-account lookup (a `getUser` action in manage-admin-users, or an rpc). Nothing
 * here changes what is read or who may read it.
 */
import type { QueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

/**
 * The list of sign-in accounts, as manage-admin-users answers "listUsers". Under Data > Sign-in accounts' own key
 * (UsersManager, ["admin-users"]), so its every change (a new account, an e-mail changed, a link, a block) marks this
 * copy stale too.
 */
export const SIGN_IN_ACCOUNTS_KEY = ["admin-users", "linked-account-email"] as const;
/** How long a list read for one profile serves the next (ms). */
const HELD_FOR = 60_000;
/** A list younger than this is not read again for a missing account (a link to a removed account would read twice). */
const JUST_READ = 5_000;

type Account = { id: string; email?: string | null };

async function readAccounts(): Promise<Account[]> {
  const response = await supabase.functions.invoke("manage-admin-users", { body: { action: "listUsers" } });
  if (response.error || !Array.isArray(response.data?.users)) {
    throw response.error ?? new Error("The sign-in accounts did not arrive");
  }
  return response.data.users as Account[];
}

export async function linkedAccountEmail(
  queryClient: QueryClient,
  userId: string,
): Promise<{ email: string | null; failed: boolean }> {
  try {
    // One call, as before: no retry (the app's default would retry once, and the header would wait for it).
    let accounts = await queryClient.fetchQuery({
      queryKey: SIGN_IN_ACCOUNTS_KEY,
      queryFn: readAccounts,
      staleTime: HELD_FOR,
      retry: false,
    });
    let found = accounts.find((account) => account.id === userId);
    const age = Date.now() - (queryClient.getQueryState(SIGN_IN_ACCOUNTS_KEY)?.dataUpdatedAt ?? 0);
    if (!found && age > JUST_READ) {
      accounts = await queryClient.fetchQuery({ queryKey: SIGN_IN_ACCOUNTS_KEY, queryFn: readAccounts, staleTime: 0, retry: false });
      found = accounts.find((account) => account.id === userId);
    }
    return { email: found?.email ?? null, failed: false };
  } catch (e) {
    console.warn("Could not resolve the linked account's e-mail", e);
    return { email: null, failed: true };
  }
}
