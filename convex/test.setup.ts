/// <reference types="vite/client" />
// The function modules convex-test loads: every file in convex/ with a single extension.
export const modules = import.meta.glob(['./**/*.{ts,js}', '!./**/*.test.ts', '!./**/*.d.ts'])
