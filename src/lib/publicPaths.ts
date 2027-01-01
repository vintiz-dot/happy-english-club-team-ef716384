/**
 * Pages anyone can open without signing in. When a session ends (sign-out in another tab, an expired token)
 * the app sends the person to sign-in, EXCEPT on these: each says for itself what to do, and a visitor's
 * half-typed feedback or a family part-way through claiming an access card must not be thrown away
 * (R9-LI-AUTH Minor 11; the reset page was the first, R7/R8). Pure, so `public-paths.test.mjs` holds it
 * against the routes in src/App.tsx.
 */
export const PUBLIC_PATHS = ["/auth", "/auth/reset-password", "/claim", "/feedback", "/watch/:token", "/r/:token", "/cal/:token", "/z/:key", "/diagnostic/:token", "/board-preview/:style"];

/** Is this address one of the public pages (a `:param` segment matches any one segment)? */
export function isPublicPath(pathname: string): boolean {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  return PUBLIC_PATHS.some((pattern) => {
    const want = pattern.split("/");
    const got = path.split("/");
    return want.length === got.length && want.every((seg, i) => seg.startsWith(":") ? got[i].length > 0 : seg === got[i]);
  });
}
