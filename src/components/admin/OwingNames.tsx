import { Fragment } from "react";

/**
 * "Owing: A, B." with each child's full name kept together (C4, R7-ADMIN Minor: "Trần / Nguyễn Bảo An" and
 * "Nguyễn Hoàng / Phương Thảo Nguyên" split a child's name over two lines). `names` is the server's own list
 * (admin_balances_to_check's child names, joined with ", "). Each name, with the comma or full stop after it, is
 * an inline block: the sentence wraps between names, and only a name wider than the whole line wraps, at its own
 * spaces (never cut, never hyphenated). Words only: nothing is priced or matched here. Give the parent
 * `text-balance` so the last line is not one name alone.
 */
export function OwingNames({ names, end = "" }: { names: string; end?: string }) {
  const list = names
    .split(", ")
    .map((name) => name.trim())
    .filter(Boolean);
  return (
    <>
      Owing:{" "}
      {list.map((name, i) => {
        const last = i === list.length - 1;
        return (
          <Fragment key={`${i}-${name}`}>
            <span className="inline-block max-w-full whitespace-normal break-words align-top [hyphens:none]">
              {name}
              {last ? end : ","}
            </span>
            {last ? null : " "}
          </Fragment>
        );
      })}
    </>
  );
}
