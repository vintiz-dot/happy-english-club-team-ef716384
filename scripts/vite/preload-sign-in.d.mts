import type { Plugin } from "vite";

export function signInPreloads(bundle: unknown, page?: string): string[];
export function signInPreloadScript(files: string[], base?: string): string;
export function preloadSignIn(options?: { page?: string }): Plugin;
