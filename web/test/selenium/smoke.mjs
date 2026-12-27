import assert from 'node:assert/strict';
import { Builder, By, until } from 'selenium-webdriver';

const BASE_URL = (process.env.WEB_URL || 'http://localhost:3000').replace(/\/$/, '');

async function run() {
  const driver = await new Builder().forBrowser('chrome').build();
  try {
    // 1. Trang chủ
    await driver.get(BASE_URL);
    await driver.wait(until.elementLocated(By.css('body')), 10000);
    const title = await driver.getTitle();
    assert.ok(title.length > 0, 'Trang chủ phải có title');
    console.log('[PASS] Home:', title);

    // 2. Trang Khám phá (/explore) + tìm kiếm
    await driver.get(`${BASE_URL}/explore`);
    const searchInput = await driver.wait(
      until.elementLocated(By.css('input[type="text"], input[type="search"]')),
      15000,
    );
    await searchInput.sendKeys('Mỹ Khê');
    await driver.sleep(800);
    console.log('[PASS] Explore search input works');

    // 3. Trang Ẩm thực (/dining)
    await driver.get(`${BASE_URL}/dining`);
    await driver.wait(until.elementLocated(By.css('h1, h2')), 15000);
    console.log('[PASS] Dining page loaded');

    // 4. Trang Lưu trú (/lodging)
    await driver.get(`${BASE_URL}/lodging`);
    await driver.wait(until.elementLocated(By.css('h1, h2')), 15000);
    console.log('[PASS] Lodging page loaded');

    console.log('\nALL SELENIUM CHECKS PASSED');
  } finally {
    await driver.quit();
  }
}

run().catch((err) => {
  console.error('[FAIL]', err);
  process.exit(1);
});
