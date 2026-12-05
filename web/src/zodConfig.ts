import { z } from 'zod';

// Spec §9, #64: the page's Content-Security-Policy has no `unsafe-eval`. zod's object parsers
// compile themselves with `new Function`, probing for it once at startup; the throw is caught, but a
// strict policy still reports the probe as a violation. Switching the compiler off skips the probe
// and parses with the plain interpreter. It is read when a schema is built, so `main.tsx` imports
// this module before any module that builds one.
z.config({ jitless: true });
