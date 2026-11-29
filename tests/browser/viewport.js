import { expect } from '@playwright/test';

// Check the actual controls and text as well as the document: simply hiding
// overflow on a fixed-height shell must not make this check pass.
export async function expectViewportFit(page) {
  const problems = await page.evaluate(() => {
    const issues = [];
    const root = document.documentElement;
    if (root.scrollWidth > innerWidth || root.scrollHeight > innerHeight) issues.push('page overflow');
    for (const el of document.querySelectorAll('.site-header *, .screen-content *')) {
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      if (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1) {
        issues.push(`${el.tagName}#${el.id} outside viewport`);
      }
      if (el.matches('section, nav, .actions, #leaderboard-content') &&
        (el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1)) {
        issues.push(`${el.className || el.id} overflows`);
      }
    }
    return issues;
  });
  expect(problems).toEqual([]);
}
