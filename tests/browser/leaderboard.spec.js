import {test,expect} from '@playwright/test';

test('unavailable board retries shared rankings without reading old browser scores',async({page})=>{
  await page.addInitScript(()=>localStorage.setItem('gdg-aaup:ski-slalom:leaderboard:v1','old scores'));
  let offline=true;
  await page.route('**/api/leaderboard?*',route=>{
    if(offline) return route.fulfill({status:503,body:''});
    const second=route.request().url().endsWith('page=1');
    const entries=(second?['Echo']:['Alpha','Beta','Gamma','Delta']).map((name,i)=>({
      name,score:10,activeMs:10000-(second?3:Math.max(0,i-1)),rank:second?4:Math.max(1,i),
    }));
    return route.fulfill({json:{entries,total:5}});
  });
  await page.goto('./');
  await page.getByRole('button',{name:'Leaderboard',exact:true}).click();
  await expect(page.locator('#leaderboard-status')).toHaveText('Shared scores unavailable.');
  await expect(page.locator('tbody')).toHaveCount(0);
  offline=false;
  await page.getByRole('button',{name:'Retry leaderboard'}).click();
  await expect(page.locator('tbody tr')).toHaveCount(4);
  await expect(page.locator('tbody th')).toHaveText(['1st','1st','2nd','3rd']);
  await page.getByRole('button',{name:'Next'}).click();
  await expect(page.locator('tbody')).toContainText('Echo');
  await expect(page.locator('tbody th')).toHaveText('4th');
});
