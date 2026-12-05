import { afterEach, expect, test } from 'vitest';

// Spec §9, #64: the strict CSP has no `unsafe-eval`, and zod's startup probe (`new Function('')`)
// is reported as a violation even though it is caught. Importing the web entry's zod setup first
// turns the compiler off, so nothing reaches `Function` while schemas are built and used. The
// browser itself (no violation in the console on load) is the owner's check.
const RealFunction = globalThis.Function;
afterEach(() => {
  globalThis.Function = RealFunction;
});

test('with the entry setup imported first, building and parsing a schema never calls the Function constructor', async () => {
  const constructed: unknown[][] = [];
  globalThis.Function = new Proxy(RealFunction, {
    construct(target, args, newTarget) {
      constructed.push(args);
      return Reflect.construct(target, args, newTarget);
    },
  });
  await import('./zodConfig.ts');
  const { z } = await import('zod');
  expect(z.config().jitless).toBe(true);
  // Schemas built after the setup, as the engine contract's are, and parsed with the interpreter.
  const { decisionRequestSchema } = await import('../../engine/contract/decision.ts');
  expect(decisionRequestSchema.safeParse({}).success).toBe(false);
  const schema = z.object({ name: z.string(), seat: z.int() });
  expect(schema.parse({ name: 'a', seat: 1 })).toEqual({ name: 'a', seat: 1 });
  expect(schema.safeParse({ name: 'a' }).success).toBe(false);
  expect(constructed).toEqual([]);
});

test('the web entry imports the setup before anything else that could build a schema', async () => {
  const { default: entry } = await import('./main.tsx?raw');
  const firstImport = /^import\s.*$/m.exec(entry.replace(/^\/\/.*$/gm, ''))?.[0];
  expect(firstImport).toBe("import './zodConfig.ts';");
});
