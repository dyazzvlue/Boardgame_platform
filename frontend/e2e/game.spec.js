import { expect, test } from '@playwright/test'

test.use({ hasTouch: true })

async function expectFitsScreen(page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1)
}

async function boardFixture(page) {
  let socket, context
  await page.addInitScript(() => {
    window.motion = []
    document.addEventListener('animationstart', event => {
      if (!event.target.closest('.game-area')) return
      window.motion.push(event.animationName)
      if (event.animationName.startsWith('lift')) {
        window.flips = document.querySelector('.my-hand').getAnimations({ subtree: true })
          .filter(animation => animation.effect.target.matches('.paper')).length
      }
    })
  })
  await page.routeWebSocket('**/*', client => {
    const server = client.connectToServer()
    server.onMessage(raw => {
      const message = JSON.parse(raw)
      if (message.type === 'state') {
        socket = client
        context = message.context
      }
      client.send(raw)
    })
  })
  return (changes, result) => {
    const patch = typeof changes === 'function' ? changes(context) : changes
    socket.send(JSON.stringify({ type: 'state', context: { ...context, ...patch } }))
    if (result) socket.send(JSON.stringify({ type: 'game_over', result }))
  }
}

async function expectMotion(page, name, count = 1) {
  await expect.poll(() => page.evaluate(prefix => window.motion.filter(item => item.startsWith(prefix)).length, name)).toBeGreaterThanOrEqual(count)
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

for (const [game, seats] of Object.entries({ avalon: 5, guandan: 4, incan_gold: 3, manila: 3, transcard: 3, camel_rally: 2, word_mahjong: 4 })) {
  test(`${game} opens and accepts actions on phone and desktop`, async ({ page }, testInfo) => {
    const errors = []
    const showBoard = await boardFixture(page)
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
      if (game === 'manila') {
        const scale = page.locator('.harbor .scale span')
        await expect(scale).toHaveCount(14)
        expect(await scale.evaluateAll(ticks => ticks.every(tick => tick.offsetHeight <= tick.parentElement.offsetHeight))).toBe(true)
      }
      const buttons = panel.locator('button:enabled')
      expect(await buttons.count()).toBeGreaterThan(0)
      expect(await buttons.evaluateAll(items => items.every(item => item.offsetHeight >= 44))).toBe(true)
      await page.screenshot({ path: testInfo.outputPath(`${game}-${width}.png`), fullPage: true })
    }
    await page.setViewportSize({ width: 360, height: 740 })
    if (game === 'camel_rally') {
      await expect(page.locator('.runner')).toHaveCount(4)
      for (let stage = 1; stage <= 4; stage++) {
        const wind = panel.getByRole('checkbox')
        if (stage === 1) await wind.check()
        else await expect(wind).toBeDisabled()
        await panel.getByRole('button', { name: '赤霞' }).tap()
        await panel.getByText('确认预测').tap()
        await expect(page.locator('.scores > .mine span')).toHaveCount(stage)
      }
      await expect(page.locator('.winner')).toBeVisible()
      await expect(page.locator('.game-over .runner')).toHaveCount(4)
    } else if (game === 'word_mahjong') {
      const skip = panel.getByRole('button', { name: /^(放弃碰词|不同意)$/ })
      for (let attempt = 0; attempt < 24 && await skip.isVisible(); attempt++) {
        const old = await skip.elementHandle()
        await skip.tap()
        await page.waitForFunction(button => !button.isConnected, old)
        await expect(panel).toBeVisible()
      }
      await expect(panel.getByText('弃牌')).toBeDisabled()
      showBoard({ turn: 1, discard: null })
      await expect(page.locator('.center .stamp')).toBeVisible()
      showBoard({ turn: 1, discard: { seat: 3, char: '细' } })
      await expect(page.locator('.center .thrown')).toHaveText('细')
      showBoard({})
      await expect(page.locator('.center .stamp')).toBeVisible()
      await page.getByRole('button', { name: '理牌' }).tap()
      const tiles = page.locator('.rack button')
      const letters = () => tiles.evaluateAll(items => items.map(item => item.getAttribute('aria-label')))
      const initial = await letters()
      await tiles.first().tap()
      await tiles.nth(1).tap()
      await expect(page.locator('.rack [aria-pressed=true]')).toHaveCount(2)
      await page.locator('.rack').scrollIntoViewIfNeeded()
      const touch = await page.context().newCDPSession(page)
      for (const [type, slot] of [['touchStart', 0], ['touchMove', 8], ['touchEnd', null]]) {
        const box = slot === null ? null : await tiles.nth(slot).boundingBox()
        const touchPoints = box ? [{ x: box.x + box.width / 2, y: box.y + box.height / 2 }] : []
        await touch.send('Input.dispatchTouchEvent', { type, touchPoints })
      }
      const arranged = [...initial.slice(1, 9), initial[0], ...initial.slice(9)]
      await expect.poll(letters).toEqual(arranged)
      await expect(tiles.nth(8)).toHaveAttribute('aria-pressed', 'true')
      await expect(page.locator('.rack [aria-pressed=true]')).toHaveCount(2)
      await page.setViewportSize({ width: 1366, height: 768 })
      await page.getByRole('button', { name: '理牌' }).click()
      await expect(page.locator('.rack-title > button')).toHaveAttribute('aria-pressed', 'true')
      await page.getByRole('button', { name: '手动顺序' }).click()
      expect(await letters()).toEqual(arranged)
      await tiles.first().dragTo(tiles.nth(3))
      await expect(tiles.nth(3)).toHaveAttribute('aria-pressed', 'true')
      await expect(panel.locator('.compose strong')).toHaveText(initial.slice(0, 2).join(''))
      await tiles.nth(3).press('Alt+ArrowLeft')
      await expect(tiles.nth(2)).toHaveAttribute('aria-pressed', 'true')
      await page.setViewportSize({ width: 360, height: 740 })
      await panel.getByText('清空').tap()
      await tiles.first().tap()
      await panel.getByText('弃牌').tap()
      await expect(page.locator('.log-panel')).toContainText(`WWWWWWWWWWWWWWWW 打出「${arranged[1]}」`)
    } else if (game === 'avalon') {
      await panel.getByText('我知道了').click()
      await expect(panel.getByText(/选择出征队伍|投票/)).toBeVisible()
      showBoard({ mission_results: [true] })
      await expectMotion(page, 'stamp')
    } else if (game === 'guandan') {
      await expect(page.locator('.my-hand button')).toHaveCount(27)
      const play = { last_player_idx: 1, last_play: { hand_type: 'single', cards: [{ uid: 9999, rank: 7, suit: '♥', display: '红桃7' }] } }
      showBoard(play)
      const played = page.locator('.played.from-east')
      await expect(played).toContainText('7')
      await expectMotion(page, 'play-hand')
      const original = await played.elementHandle()
      showBoard({ ...play, last_player_idx: 2 })
      await expect(page.locator('.played.from-north')).toBeVisible()
      expect(await original.evaluate(element => element.isConnected)).toBe(true)
      showBoard({})
      await expect(page.locator('.played [aria-label="红桃7"]')).toHaveCount(0)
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
      await expect(page.locator('.camp .party')).toBeVisible()
      await panel.getByText(/继续探险$/).click()
      await expect(page.locator('.path-card')).toHaveCount(1)
      await expect(page.locator('.path-card .party')).toBeVisible()
      await expectMotion(page, 'advance')
      await panel.getByText(/返回帐篷/).click()
      await expect(page.locator('.phase-bar')).toContainText('第 2 轮')
      await expect(page.locator('.path-card')).toHaveCount(0)
      await expect(panel.getByText(/继续探险$/)).toBeVisible()
      const cards = [3, 5, 7, 9].map(value => ({ kind: 'treasure', value }))
      showBoard({ revealed_cards: cards })
      await expect(page.locator('.path-card')).toHaveCount(4)
      await expectMotion(page, 'advance', 2)
      showBoard({ revealed_cards: [...cards, { kind: 'hazard', label: '落石' }] })
      await expectMotion(page, 'alarm')
      await expectMotion(page, 'advance', 3)
      showBoard({
        revealed_cards: [
          { kind: 'artifact', value: 5 }, { kind: 'hazard', label: '落石' },
          ...[3, 5, 7, 9, 11, 13, 14, 15].map(value => ({ kind: 'treasure', value })),
          { kind: 'artifact', value: 5 },
        ],
        artifacts_on_path: [5], hazards_seen_labels: ['落石'], table_gems: 4,
      })
      await expect(page.locator('.path-card')).toHaveCount(11)
      await expect(page.locator('.artifact.taken')).toHaveCount(1)
      await expect(page.locator('.path-card').last().locator('.party')).toBeVisible()
      const nodes = await page.locator('.trail .node').evaluateAll(items => items.map(item => [item.offsetLeft, item.offsetTop]))
      for (const bend of [5, 10]) {
        expect(nodes[bend][0]).toBe(nodes[bend - 1][0])
        expect(nodes[bend][1]).toBeGreaterThan(nodes[bend - 1][1])
      }
      await page.screenshot({ path: testInfo.outputPath('trail.png'), fullPage: true, animations: 'disabled' })
    } else if (game === 'transcard') {
      const newCard = { uid: 9999, rank: 7, suit: 'hearts', name: '红桃7' }
      const draw = state => ({
        deck_remaining: state.deck_remaining - 1,
        players: state.players.map(player => player.hand ? { ...player, hand: [...player.hand, newCard] } : player),
      })
      showBoard(draw)
      await expectMotion(page, 'lift')
      const drawn = page.locator('.my-hand .card-tile').last()
      await expect(drawn).toHaveAttribute('aria-label', newCard.name)
      expect(await page.evaluate(() => window.flips)).toBe(1)
      showBoard({})
      await expect(drawn).not.toHaveAttribute('aria-label', newCard.name)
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
      const lanes = page.locator('.harbor .lane')
      await expect(lanes).toHaveCount(3)
      expect(await lanes.evaluateAll(items => items.map(item => item.dataset.position))).toEqual(['0', '4', '5'])
      await expect.poll(() => lanes.evaluateAll(items => items.every(lane => {
        const boat = lane.querySelector('.boat').getBoundingClientRect()
        const tick = lane.querySelectorAll('.course i')[lane.dataset.position].getBoundingClientRect()
        return Math.abs(boat.x + boat.width / 2 - tick.x - tick.width / 2) < 1
      }))).toBe(true)
      await page.screenshot({ path: testInfo.outputPath('placements.png'), fullPage: true })
      await panel.getByText('确认').click()
      await expect(panel.getByText(/保险/)).toBeVisible()
      const dice = await lanes.evaluateAll(items => Object.fromEntries(items.map((lane, index) => [lane.dataset.good, [6, 3, 1][index]])))
      const shake = step => showBoard({ last_roll: { round: 1, step, dice } })
      shake(1)
      await expectMotion(page, 'tumble', 3)
      await expect(page.locator('.die').first().locator('.pip')).toHaveCount(6)
      await page.screenshot({ path: testInfo.outputPath('dice.png'), fullPage: true, animations: 'disabled' })
      shake(2)
      shake(3)
      showBoard({ round_num: 2, last_roll: null })
      await expect(page.locator('.harbor .title')).toContainText('回放')
      await expectMotion(page, 'tumble', 9)
      await expect(page.locator('.harbor .title')).toContainText('第 2 轮')
      await expect(page.locator('.dice')).toHaveCount(0)
      await page.emulateMedia({ reducedMotion: 'reduce' })
      shake(3)
      await expect(page.locator('.dice')).toContainText('第 3 掷')
      expect(await page.locator('.harbor').evaluate(board => board.getAnimations({ subtree: true }).length)).toBe(0)
      showBoard({
        active_goods: ['jade', 'silk', 'nutmeg'],
        last_voyage: {
          jade: { position: 13, docked_at: 'PORT', hijacked: false },
          silk: { position: 0, docked_at: 'SHIPYARD', hijacked: true },
          nutmeg: { position: 9, docked_at: 'SHIPYARD', hijacked: false },
        },
      }, { ranking: [] })
      await expect(lanes.first()).toHaveAttribute('data-dock', 'PORT')
      await expect(lanes.nth(1)).toHaveAttribute('data-dock', 'SHIPYARD')
      await expect(lanes.last()).toHaveAttribute('data-position', '9')
      await expect(page.locator('.voyage')).toContainText('丝绸 → 造船厂')
      expect(await lanes.evaluateAll(items => items.every(lane => {
        const boat = lane.querySelector('.boat').getBoundingClientRect()
        const pier = lane.querySelector('.pier').getBoundingClientRect()
        return boat.x + boat.width / 2 > pier.left && boat.x + boat.width / 2 < pier.right
      }))).toBe(true)
      await page.screenshot({ path: testInfo.outputPath('arrivals.png'), fullPage: true, animations: 'disabled' })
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
