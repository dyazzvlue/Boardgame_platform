import { expect, test } from '@playwright/test'

test.use({ hasTouch: true })

async function expectFitsScreen(page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1)
}

test('narrow lobby and waiting room fit a long player name', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await page.goto('/game')
  const create = page.getByRole('button', { name: '创建房间', exact: true })
  await expect(create).toBeEnabled()
  await expectFitsScreen(page)
  await page.getByPlaceholder('你的名字').first().fill('WWWWWWWWWWWWWWWW')
  await create.click()
  await expect(page.getByRole('heading', { name: /^房间:/ })).toBeVisible()
  await expectFitsScreen(page)
  await page.getByRole('button', { name: '离开房间，返回大厅' }).click()
})

for (const [game, seats] of Object.entries({ avalon: 5, guandan: 4, incan_gold: 3, manila: 3, transcard: 3 })) {
  test(`${game} opens and accepts actions on phone and desktop`, async ({ page }, testInfo) => {
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    await page.setViewportSize({ width: 320, height: 640 })
    await page.goto('/game')
    await page.locator(`.game-item[value="${game}"]`).tap()
    await page.getByPlaceholder('你的名字').first().fill('WWWWWWWWWWWWWWWW')
    await page.getByRole('button', { name: '创建房间', exact: true }).click()
    for (let count = 1; count < seats; count++) {
      await page.getByRole('button', { name: '添加AI' }).click()
      await expect(page.locator('.player-slot')).toHaveCount(count + 1)
    }
    await page.getByRole('button', { name: '开始游戏' }).click()
    const panel = page.locator('.game-area .request')
    await expect(panel).toBeVisible({ timeout: 10000 })
    for (const [width, height] of [[320, 640], [390, 844], [1366, 768]]) {
      await page.setViewportSize({ width, height })
      await expectFitsScreen(page)
      const buttons = panel.locator('button:enabled')
      expect(await buttons.count()).toBeGreaterThan(0)
      expect(await buttons.evaluateAll(items => items.every(item => item.offsetHeight >= 44))).toBe(true)
      await page.screenshot({ path: testInfo.outputPath(`${game}-${width}.png`), fullPage: true })
    }
    await page.setViewportSize({ width: 360, height: 740 })
    if (game === 'avalon') {
      await panel.getByText('我知道了').click()
      await expect(panel.getByText(/选择出征队伍|投票/)).toBeVisible()
    } else if (game === 'guandan') {
      await expect(page.locator('.my-hand button')).toHaveCount(27)
      if (await panel.getByText('提示').isEnabled()) {
        await panel.getByText('提示').click()
        await expect(page.locator('.my-hand [aria-pressed=true]').first()).toBeVisible()
        await panel.getByText(/^出牌 \(/).click()
        await expect(page.locator('.my-hand button')).not.toHaveCount(27)
      } else {
        await panel.getByText('不出').click()
        await expect(page.locator('.log-panel')).toContainText('WWWWWWWWWWWWWWWW: 过')
      }
    } else if (game === 'incan_gold') {
      await panel.getByText(/继续探险$/).click()
      await expect(page.locator('.path-card')).toHaveCount(1)
      await panel.getByText(/返回帐篷/).click()
      await expect(page.locator('.phase-bar')).toContainText('第 2 轮')
    } else if (game === 'transcard') {
      await panel.getByText('换牌').tap()
      await panel.locator('.card-tile').first().tap()
      await panel.getByText('确认 (1/1)').click()
      await expect(panel.getByText('选择1张牌放到牌库底')).toHaveCount(0)
    } else {
      await panel.getByLabel('出价').fill('30')
      await panel.getByText(/^出价 /).click()
      await panel.getByText('不买').click()
      await panel.getByRole('button', { name: /^排除/ }).first().click()
      const positions = panel.getByRole('combobox')
      await positions.first().selectOption('0')
      await expect(panel.getByText('确认')).toBeDisabled()
      await positions.nth(1).selectOption('4')
      await positions.nth(2).selectOption('5')
      await panel.getByText('确认').click()
      await expect(panel.getByText(/保险/)).toBeVisible()
    }
    await expectFitsScreen(page)
    expect(errors).toEqual([])
    await page.getByRole('button', { name: '离开房间，返回大厅' }).click()
    await expect(page).toHaveURL(/\/game$/)
  })
}

test('a waiting-room seat survives refresh and explicit departure clears recovery', async ({ page }) => {
  await page.goto('/game')
  await expect(page.getByRole('button', { name: '创建房间', exact: true })).toBeEnabled()
  await page.getByPlaceholder('你的名字').first().fill('browser-player')
  await page.getByRole('button', { name: '创建房间', exact: true }).click()
  await expect(page).toHaveURL(/\/game\/[A-Z0-9]{6}$/)
  const roomURL = page.url()
  await expect(page.getByRole('heading', { name: /^房间:/ })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('heading', { name: /^房间:/ })).toBeVisible()
  await expect(page).toHaveURL(roomURL)
  await expect(page.getByText('browser-player', { exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: '无法恢复房间' })).toHaveCount(0)
  await page.getByRole('button', { name: '离开房间，返回大厅' }).click()
  await expect(page).toHaveURL(/\/game$/)
  await page.reload()
  await expect(page).toHaveURL(/\/game$/)
  await expect(page.getByRole('heading', { name: /游戏大厅/ })).toBeVisible()
})

test('a shared room URL without credentials asks for an identity', async ({ page }) => {
  await page.goto('/game/ABC123')
  await expect(page).toHaveURL(/\/game\?room=ABC123$/)
  await expect(page.getByPlaceholder('6位房间码')).toHaveValue('ABC123')
  await expect(page.getByRole('button', { name: '加入游戏', exact: true })).toBeVisible()
})

test('a second page can take over without the old page reconnecting repeatedly', async ({ page, context }) => {
  await page.goto('/game')
  await expect(page.getByRole('button', { name: '创建房间', exact: true })).toBeEnabled()
  await page.getByPlaceholder('你的名字').first().fill('takeover-player')
  await page.getByRole('button', { name: '创建房间', exact: true }).click()
  await expect(page).toHaveURL(/\/game\/[A-Z0-9]{6}$/)
  const roomURL = page.url()
  const credential = await page.evaluate(() => sessionStorage.getItem('boardgame.resume'))
  const replacement = await context.newPage()
  await replacement.addInitScript(value => sessionStorage.setItem('boardgame.resume', value), credential)
  await replacement.goto(roomURL)
  await expect(replacement.getByRole('heading', { name: /^房间:/ })).toBeVisible()
  await expect(page.getByRole('heading', { name: '无法恢复房间' })).toBeVisible()
  await expect(page.getByText('连接已在另一页面恢复，请在该页面继续游戏', { exact: true })).toBeVisible()
  await expect(replacement.getByRole('button', { name: '添加AI', exact: true })).toBeEnabled()
  await replacement.getByRole('button', { name: '离开房间，返回大厅' }).click()
  await replacement.close()
})
