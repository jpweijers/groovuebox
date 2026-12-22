---
id: 42
title: Catch misspelled props and events in Vue templates with strictTemplates
status: open
created: 2026-12-22
updated: 2026-12-22
---
A misspelled prop or event on a component in a template isn't reported: with `colour="red"` and `@tpyo="…"` added to `HardwareLCD` in `Global.vue`, `pnpm type-check` passes. The button or display then silently does nothing. Agents make this kind of mistake, and it's hard to spot in review.

**Fix:** in `tsconfig.app.json`, next to `compilerOptions`:

```json
"vueCompilerOptions": {
  "strictTemplates": true,
  "fallthroughAttributes": true
}
```

**Why both options (tried on 2026-12-22 at `21f4e91`, app config only):**
- `strictTemplates` alone gives 15 errors on valid code. All are native events or attributes on `HardwareButton`, such as `@click`, `@pointerdown` and `aria-label`, which the component passes on to its `<button>` without declaring them.
- With `fallthroughAttributes`, Vue's type checker works out which attributes a component passes on to its root element. That gives 0 errors, so no component has to change.
- With both on, four planted typos were all reported: `colour` and `@tpyo` on `HardwareLCD`, `actve` and `@clik` on `HardwareButton`.

**Check while building:**
- `tsconfig.vitest.json` extends the app config and also type-checks the components that the specs import. Check that it gets the options too, and that specs which mount components with `attrs` still pass.
- Compare how long `pnpm type-check` takes before and after, from a clean state (`vue-tsc --build --force`): it runs on every commit.

**Test:**
- `pnpm check` passes without changes to the components.
- By hand: plant a misspelled prop and a misspelled event on `HardwareButton`, and `pnpm type-check` fails on both. Remove them again.

**Not in this ticket:**
- Declaring the native events on `HardwareButton` with `defineEmits`. That would stop them from being passed on to the `<button>`.
- Other TypeScript options: those were done in `c7a7ff8`.
