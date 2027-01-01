// A small change is a small download (owner, 1 Jan 2027: the app is "SO slow" after every update).
//
// A file's name carries a hash of what is in it, and a file that imports another holds that other's name. Left to
// itself Rollup put the code every page shares into the same file as the start-up code (src/boot.tsx), which also holds
// the names of all lazily loaded pages. So one word changed on any page renamed boot, and with it the 445 files that
// imported something from boot: about 13 MB, on every device, after every update.
//
// Here boot and App (the routes) keep a file of their own that nothing imports from. What they need is split in three:
//   start   the few modules the tiny entry (src/main.tsx) needs before the app, and Vite's preload helper
//   vendor  npm packages
//   core    our own shared code (sign-in state, the back end's client, the shell, kit parts)
// Those are exactly the modules the app loads at start anyway, and every module is still in one file only.
// A change to a module in "core" still renames most files: there is no way round that without an import map.
// Checked on the built site by scripts/pgtest/small-updates.test.mjs.
const norm = (id) => id.split("\\").join("/");

/** Modules that hold the names of the lazy pages: nobody else may live in their file. */
const ALONE = ["/src/main.tsx", "/src/boot.tsx", "/src/App.tsx"];

export function stableChunks() {
  let plan = null;
  const planOf = ({ getModuleInfo, getModuleIds }) => {
    const ids = [...getModuleIds()];
    const find = (ending) => {
      const id = ids.find((i) => norm(i).endsWith(ending));
      if (!id) throw new Error(`stable-chunks: ${ending} is not in the build`);
      return id;
    };
    /** Everything a module imports statically, itself included. */
    const closure = (root) => {
      const seen = new Set(), todo = [root];
      while (todo.length) {
        const id = todo.pop();
        if (seen.has(id)) continue;
        seen.add(id);
        todo.push(...(getModuleInfo(id)?.importedIds ?? []));
      }
      return seen;
    };
    const out = new Map();
    // "\0...": a build tool's own helper modules. They belong with the packages, or vendor and core import each other.
    for (const id of closure(find("/src/boot.tsx"))) out.set(id, id.startsWith("\0") || norm(id).includes("/node_modules/") ? "vendor" : "core");
    for (const id of closure(find("/src/main.tsx"))) out.set(id, "start");
    for (const id of ids) if (id.includes("vite/preload-helper")) out.set(id, "start");
    for (const ending of ALONE) out.delete(find(ending));
    return out;
  };
  return {
    name: "hec-stable-chunks",
    apply: "build",
    buildStart() { plan = null; },
    config: () => ({ build: { rollupOptions: { output: { manualChunks: (id, api) => (plan ??= planOf(api)).get(id) } } } }),
  };
}
