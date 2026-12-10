import { describe, expect, test } from "bun:test";
import { memoryFigures, memoryLogLine } from "../supabase/functions/_lib/db-memory";

const TEXT = [
  "# HELP node_memory_MemTotal_bytes Memory information field MemTotal_bytes.",
  'node_memory_MemTotal_bytes{service_type="db"} 4.25721856e+08',
  "node_memory_MemAvailable_bytes 1.15343360e+08",
  'node_memory_SwapTotal_bytes{service_type="db"} 1073737728',
  "node_memory_SwapFree_bytes 5.98736896e+08",
  'node_memory_Committed_AS_bytes{service_type="db"} 1.302e+09',
  "node_memory_CommitLimit_bytes 1.286598656e+09",
].join("\n");

describe("ops-db-memory: the figures out of Supabase's metrics", () => {
  test("the four needed figures, and what the system has promised when it is sent", () => {
    expect(memoryFigures(TEXT)).toEqual({
      memTotal: 425721856, memAvailable: 115343360, swapTotal: 1073737728, swapFree: 598736896,
      committed: 1302000000, commitLimit: 1286598656,
    });
  });
  test("without the promised figures the reading still stands", () => {
    const four = TEXT.split("\n").slice(0, 5).join("\n");
    expect(memoryFigures(four)).toMatchObject({ memTotal: 425721856, committed: null, commitLimit: null });
  });
  test("a missing needed figure gives null", () => {
    expect(memoryFigures("node_memory_MemTotal_bytes 1")).toBeNull();
    expect(memoryFigures("")).toBeNull();
  });
  test("the log line is megabytes only", () => {
    expect(memoryLogLine(memoryFigures(TEXT)!)).toBe("db-memory total=406 available=110 borrowed=453 of=1024 committed=1242 limit=1227 (MB)");
  });
});
