// Run against a local Vite server:
// npx --package @playwright/cli playwright-cli -s=controls open http://localhost:5173
// npx --package @playwright/cli playwright-cli -s=controls run-code --filename scripts/verify-academic-controls.js
async (page) => {
  const origin = new URL(page.url()).origin;
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const results = [];
  const measure = () => page.evaluate(() => Object.fromEntries(
    Array.from(document.querySelectorAll('[data-testid]')).map(element => {
      const style = getComputedStyle(element);
      return [element.getAttribute('data-testid'), { height: element.getBoundingClientRect().height, width: element.getBoundingClientRect().width, font: style.fontSize }];
    }),
  ));
  const check = (condition, message) => { if (!condition) throw new Error(message); };
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 1000 });
    for (const role of ['lecturer', 'examiner', 'staff', 'admin', 'student']) {
      await page.goto(`${origin}/scripts/fixtures/academic-controls.html?role=${role}`);
      await page.getByTestId('portal-button').waitFor();
      await page.evaluate(() => Promise.all(document.getAnimations().map(animation => animation.finished.catch(() => {}))));
      // Strip just this contract to obtain the real primitive/theme baseline,
      // even though production theme imports already loaded the stylesheet.
      await page.evaluate(() => {
        for (const sheet of document.styleSheets) {
          for (let index = sheet.cssRules.length - 1; index >= 0; index--) {
            const text = sheet.cssRules[index].cssText;
            if (text.startsWith('@scope') && text.includes('--academic-control-height')) sheet.deleteRule(index);
          }
        }
      });
      const before = await measure();
      // The new role stylesheet must have absolutely no effect on other roles.
      await page.addStyleTag({ url: `${origin}/src/features/shared/academic-controls.css` });
      await page.evaluate(() => Promise.all(document.getAnimations().map(animation => animation.finished.catch(() => {}))));
      const after = await measure();
      if (role === 'lecturer' || role === 'examiner') {
        for (const name of ['default', 'compact', 'exam', 'xl', 'icon', 'link', 'native-button', 'input', 'exam-input', 'select', 'native-input', 'native-select', 'portal-input', 'portal-button', 'portal-close']) {
          check(after[name].height === 44, `${role}/${width}/${name}: expected 44px, got ${after[name].height}`);
          check(after[name].font === '14px', `${role}/${name}: expected 14px text, got ${after[name].font}`);
        }
        check(after.icon.width === 44, `${role}: icon width must be 44px`);
        for (const name of ['seat', 'tile', 'checkbox', 'textarea']) {
          check(JSON.stringify(before[name]) === JSON.stringify(after[name]), `${role}: changed ${name}`);
        }
        await page.evaluate(() => document.documentElement.style.setProperty('--text-scale', '2'));
        await page.waitForFunction(() => document.querySelector('[data-testid="exam"]').getBoundingClientRect().height === 88);
        const enlarged = await measure();
        check(enlarged.exam.height === 88 && enlarged.input.height === 88 && enlarged.exam.font === '28px', `${role}: text scaling broken`);
      } else {
        check(JSON.stringify(before) === JSON.stringify(after), `${role}/${width}: another role was resized`);
      }
      results.push(`${role} @ ${width}px: PASS`);
    }
  }
  return results;
}
