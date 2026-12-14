// Run against the app built from a clean checkout without the private image cache.
const {chromium} = require('playwright')
const assert = require('node:assert/strict')
const {pathToFileURL} = require('node:url')
const path = require('node:path')

async function run() {
  const dir = process.argv[2] || '我的日历.app/Contents/Resources/web'
  const browser = await chromium.launch({channel: 'chrome', headless: true})
  try {
    const page = await browser.newPage({timezoneId: 'Asia/Shanghai', reducedMotion: 'reduce'})
    const errors = []
    page.on('pageerror', e => errors.push(e.message))
    page.setDefaultTimeout(4500)
    await page.clock.setFixedTime(new Date('2026-12-14T06:00:00Z'))
    let connected = false
    const images = new Set()
    await page.route('https://**/*', route => {
      const url = new URL(route.request().url())
      if (url.hostname !== 'cn.bing.com' || url.pathname !== '/th') return route.abort()
      images.add(url.searchParams.get('id'))
      if (!connected) return route.abort('internetdisconnected')
      return route.fulfill({contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="30"/>'})
    })
    const find = s => page.locator(s)
    const picture = s => page.waitForFunction(selector => document.querySelector(selector)?.naturalWidth > 0, s)
    const snapshot = () => page.evaluate(() => JSON.parse(window.localSnapshot()))
    await page.goto(pathToFileURL(path.join(dir, 'index.html')).href)
    await find('.photo-retry').waitFor()
    assert.equal(await find('.cell.today .num').innerText(), '14')
    assert.equal(images.size, 2)
    assert.deepEqual(await snapshot(), {version: 1, events: [], favorites: []})
    await find('.thought-button').click()
    await find('.thought-sheet textarea').fill('离线随手记')
    await find('.thought-sheet .primary').click()
    await page.keyboard.press('Escape')
    await find('[title="添加日程"]').click()
    await find('.title-in').fill('离线日程')
    await find('.modal-foot .primary').click()
    await page.reload()
    await find('.photo-retry').waitFor()
    assert.equal((await snapshot()).thoughts['2026-12-14'][0].text, '离线随手记')
    assert.equal(await find('.pe b').innerText(), '离线日程')
    connected = true
    await find('.photo-retry').click()
    await picture('.page-photo.loaded img')
    await page.evaluate(() => window.dispatchEvent(new Event('online')))
    await picture('.head .stamp-paper img')
    const src = await find('.head .stamp-paper img').getAttribute('src')
    await find('[aria-label="下一页"]').click()
    await picture('.head .stamp-paper img')
    assert.notEqual(await find('.head .stamp-paper img').getAttribute('src'), src)
    await find('.thought-button').click()
    await picture('.thought-sheet .stamp-paper img')
    assert.equal(await find('.thought-sheet .stamp-paper img').getAttribute('src'), await find('.page-photo img').getAttribute('src'))
    assert.deepEqual(errors, [])
    console.log('PASS clean first run, offline calendar, local event and thought, retry, reconnection, monthly and daily stamps')
  } finally {
    await browser.close()
  }
}
run().catch(e => {console.error(e); process.exitCode = 1})
