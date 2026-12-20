// Browser fixture only: no credentials, backend calls or student data.
async (page) => {
  const origin = new URL(page.url()).origin;
  const results = [];
  for (const role of ['lecturer', 'examiner']) {
    await page.goto(`${origin}/scripts/fixtures/academic-controls.html?role=${role}`);
    await page.getByRole('heading', { name: 'Portal controls' }).waitFor();
    await page.keyboard.press('Escape');
    const opener = page.getByTestId('portal-opener');
    await opener.click();
    await page.waitForFunction(() => document.activeElement?.textContent === 'Portal controls');
    await page.keyboard.press('Tab');
    if (!await page.getByTestId('portal-input').evaluate(node => node === document.activeElement)) throw new Error(`${role}: first Tab missed the form`);
    for (let i = 0; i < 8; i++) {
      await page.keyboard.press('Tab');
      if (!await page.evaluate(() => Boolean(document.activeElement?.closest('[role="dialog"]')))) throw new Error(`${role}: focus escaped the modal`);
    }
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => document.activeElement?.getAttribute('data-testid') === 'portal-opener');
    await opener.click();
    await page.getByTestId('portal-close').click();
    await page.waitForFunction(() => document.activeElement?.getAttribute('data-testid') === 'portal-opener');
    results.push(`${role}: title focus, Tab containment, Escape and close-button return PASS`);
  }
  return results;
}
