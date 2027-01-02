/**
 * Where the app runs. THE one setting: the page (Admin > Control center, Fix it) and the functions ops-control,
 * db-nightly-restart and rebuild-kit all read it from here.
 *
 *   own-server  our own machine, since 1 Jan 2027 (docs/OWN_SERVER_SWITCH.md). Nothing here may ask, restart or link
 *               to the hosted project we left: a press would act on the wrong database.
 *   hosted      the old behaviour, unchanged, kept as the way back. To go back, change this one word.
 */
export type AppHost = "own-server" | "hosted";

export const APP_HOST: AppHost = "own-server";

export const onOwnServer = (host: AppHost = APP_HOST): boolean => host === "own-server";

/** What a function that only makes sense on the hosted project answers on our own server (status 409). */
export const NOT_ON_THIS_SERVER = { ok: false, reason: "not_here", error: "not on this server" } as const;
