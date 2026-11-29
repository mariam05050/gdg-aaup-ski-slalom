// Vite browser tests use a same-origin API fixture. The Worker suite runs
// the same journey through a real local D1 database.
export async function mockSharedBoard(page) {
  const entries = [];
  await page.route('**/api/runs', async route => {
    entries.push({...route.request().postDataJSON(),rank:1});
    await route.fulfill({json:{ok:true,improved:true}});
  });
  await page.route('**/api/leaderboard?*',route=>route.fulfill({json:{entries,total:entries.length}}));
  return entries;
}
