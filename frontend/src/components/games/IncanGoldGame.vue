<script setup>
import { computed } from 'vue'
import { useGameStore } from '../../stores/game.js'

const store = useGameStore()
const state = computed(() => store.gameState || {})
const req = computed(() => store.isMyTurn ? store.request : null)
const trail = computed(() => {
  const cards = state.value.revealed_cards || []
  const nodes = [{ kind: 'camp' }, ...cards]
  let remaining = state.value.artifacts_on_path?.length || 0
  for (let index = cards.length; index > 0; index--) {
    if (nodes[index].kind === 'artifact' && remaining-- <= 0) {
      nodes[index] = { ...nodes[index], taken: true }
    }
  }
  if (state.value.explorer_count && state.value.deck_remaining && !store.gameOver) {
    const spaces = Math.min(state.value.deck_remaining, 4 - cards.length % 5)
    for (let step = 0; step < spaces; step++) nodes.push({ kind: 'unknown' })
  }
  return nodes.map((node, index) => ({
    ...node, index, current: index === cards.length,
    column: Math.floor(index / 5) % 2 ? 5 - index % 5 : index % 5 + 1,
    row: Math.floor(index / 5) + 1,
  }))
})

function respond(value) {
  store.respond(store.request.kind, value)
}
</script>

<template>
  <div class="incangold">
    <section class="jungle" aria-label="印加宝藏探险地图">
      <div class="ridge">
        <svg viewBox="0 0 900 190" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
          <defs>
            <linearGradient id="canopy" x2="0" y2="1"><stop stop-color="#36938e"/><stop offset=".6" stop-color="#fbdb93"/></linearGradient>
            <pattern id="stone" width="34" height="16" patternUnits="userSpaceOnUse">
              <path fill="#aa7847" d="M0 0h34v16H0z"/><path stroke="#785637" fill="none" d="M0 0h34M0 8h34M8 0v8m17 0v8"/>
            </pattern>
            <g id="frond" fill="#092c28">
              <path d="M0 0q27 8 65 64L38 42l9 18-18-14 9 19Q10 48 0 0M0 0q0 41-4 82l-6-21-2 13q-13-25 12-74M0 0q38-5 92 15l-26 2 10 7-32-7 10 7Q19 21 0 0"/>
            </g>
          </defs>
          <path fill="url(#canopy)" d="M0 0h900v190H0z"/>
          <circle cx="541" cy="71" r="43" fill="#fff2ba"/>
          <path fill="#6c9a7e" d="M0 100 115 32l62 49 67-26 46 21 79-52 60 61 46-29 70 53 123-78 60 47 33-18 139 53v77H0z"/>
          <path fill="#267066" d="M0 72l76-29 85 75 54-42 52 19 41-7 97 56 89-32 86-21 36-19 67 39 113-71 104 55v95H0z"/>
          <path fill="url(#stone)" stroke="#714f34" stroke-width="3" d="M304 171v-22h23v-22h23v-22h23V83h23V61h21V33h66v28h21v22h23v22h23v22h23v22h23v22z"/>
          <path fill="#f1bd6a" d="M410 28h80v9h-80zM389 57h122v7H389zm-23 22h168v7H366zm-23 22h214v7H343zm-23 22h260v7H320zm-23 22h306v7H297z"/>
          <path fill="#302b23" d="M439 40h22v21h-22z"/>
          <path fill="#d79d50" stroke="#ffdb8a" stroke-width="5" d="M436 63h28l28 108h-84z"/>
          <path stroke="#754930" stroke-width="4" d="M436 70h28m-31 10h34m-37 10h40m-42 10h44m-47 10h50m-52 10h54m-57 10h60m-63 10h66m-69 10h72m-75 10h78"/>
          <path fill="#104238" d="M0 70q73 2 105 67 62-53 122-11 35-19 66 16 60-9 75 19l83 15 74-14q37-35 72-20 50-46 88-10 73-48 112-23 51-81 103-49v130H0z"/>
          <use href="#frond" transform="translate(198 -12) scale(1.9)"/><use href="#frond" transform="translate(677 -16) scale(-1.6 1.6)"/>
          <use href="#frond" transform="translate(270 195) rotate(-82)"/><use href="#frond" transform="translate(645 195) rotate(182)"/>
          <use href="#frond" transform="translate(54 36) scale(2)"/><use href="#frond" transform="translate(856 32) scale(-2 2)"/>
        </svg>
      </div>
      <div class="phase-bar">
        <strong>印加宝藏</strong><span>第 {{ state.round_num }} 轮</span>
        <span>牌库 {{ state.deck_remaining }}</span><span>{{ store.gameOver ? '已结束' : `探险 ${state.explorer_count} 人` }}</span>
      </div>
      <div class="trail" :key="state.round_num">
        <div v-for="node in trail" :key="node.index" class="node"
             :class="[node.kind, { 'path-card': node.index && node.kind !== 'unknown', taken: node.taken, reverse: node.row % 2 === 0, bend: node.index % 5 === 0 }]"
             :aria-current="node.current ? 'step' : null" :style="{ gridColumn: node.column, gridRow: node.row }">
           <span v-if="node.kind === 'unknown'" class="fog" aria-hidden="true">?</span>
           <template v-else>
          <svg class="token" viewBox="0 0 60 60" aria-hidden="true">
            <ellipse cx="30" cy="51" rx="26" ry="6" fill="#071f1c"/>
            <g v-if="node.kind === 'camp'">
              <path fill="#faad51" d="M3 48 19 12h25l14 36z"/><path fill="#e37a37" d="M3 48 19 12l17 36z"/>
              <path fill="#492726" d="M11 48 19 21l10 27z"/><path stroke="#ffe6ae" stroke-width="2" d="M0 50 22 6M39 50 16 6"/>
            </g>
            <g v-else-if="node.kind === 'treasure'">
              <path fill="#36d1c0" stroke="#b4ffe4" stroke-width="2" d="M5 23 16 10h28l11 13-25 29z"/>
              <path fill="#137479" d="M5 23h50L30 52z"/><path fill="#69fbd8" d="m19 23 11-13 11 13-11 29z"/>
            </g>
            <g v-else-if="node.kind === 'artifact'">
              <path fill="#ffd064" stroke="#a66024" stroke-width="3" d="M7 9h46v25L40 51H20L7 34z"/>
              <path fill="#733721" d="M11 20l14 3v7H15zm38 0-14 3v7h10zM21 39h18v5H21z"/>
              <path fill="#e97532" d="M30 10l5 9-5 16-5-16z"/>
            </g>
            <g v-else>
              <path fill="#ae372a" stroke="#ffae7f" stroke-width="3" d="M30 5 56 50H4z"/>
              <path stroke="#fff3cc" stroke-width="5" d="M30 20v14m0 4v5"/>
            </g>
          </svg>
          <span>{{ node.label || (node.kind === 'camp' ? '营地' : node.kind === 'artifact' ? '神器' : '宝藏') }}{{ node.value ?? '' }}</span>
          <small v-if="node.taken">已取走</small>
          </template>
          <span v-if="node.current && state.explorer_count" class="party" :aria-label="`${state.explorer_count} 人在此`">
            <svg viewBox="0 0 20 24" aria-hidden="true"><circle cx="10" cy="6" r="5"/><path d="M6 10h8l4 13H2z"/></svg>{{ state.explorer_count }}
          </span>
        </div>
      </div>
      <div class="loot"><span>沿途宝石 {{ state.table_gems || 0 }}</span><span>神器 {{ state.artifacts_on_path?.length || 0 }}</span></div>
      <div v-if="state.hazards_seen_labels?.length" class="hazards">已遇险 · {{ state.hazards_seen_labels.join('、') }}</div>
    </section>

    <div v-if="store.gameOver?.rankings" class="rankings">
      <h3>最终排名</h3>
      <p v-for="(player, index) in store.gameOver.rankings" :key="index">
        {{ index + 1 }}. {{ player.name }} · {{ player.total_score }} 分（神器 {{ player.artifact_score }}）
      </p>
    </div>

    <!-- 玩家状态 -->
    <div v-if="state.players" class="players">
      <div v-for="(p, i) in state.players" :key="i" class="player" :class="{ me: i === store.myIdx, fled: !p.exploring }">
        <strong>{{ p.name }}</strong>
        <div class="player-stats">
          <span>本轮: {{ p.round_gems || 0 }}</span>
          <span>帐篷: {{ p.tent_gems || 0 }}</span>
          <span v-if="p.artifact_score" class="artifact-score">神器: {{ p.artifact_score }}</span>
          <span class="status-badge" :class="p.exploring ? 'exploring' : 'fled'">
            {{ p.exploring ? '探险中' : '已回营' }}
          </span>
        </div>
      </div>
    </div>

    <!-- 操作请求 -->
    <div v-if="req" class="request">
      <div v-if="req.kind === 'explore_or_return'" class="action-panel">
        <p>随身宝石 <strong>{{ req.data?.my_round_gems || 0 }}</strong></p>
        <div class="options">
          <button class="opt-btn explore-btn" @click="respond(true)">继续探险</button>
          <button class="opt-btn flee-btn" @click="respond(false)">返回帐篷</button>
        </div>
      </div>
      <div v-else class="action-panel">
        <h4>{{ req.kind }}</h4>
        <div v-if="req.data?.options" class="options">
          <button v-for="(opt, i) in req.data.options" :key="i" class="opt-btn" @click="respond(opt.value ?? opt)">
            {{ opt.label || opt }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.incangold { display: flex; flex-direction: column; gap: 1rem; }
.jungle { background: linear-gradient(#104238 45%,#092a28); color: #fff1c6; text-align: center; padding-bottom: .75rem; }
.ridge { aspect-ratio: 900 / 190; min-height: 144px; }
.ridge svg { width: 100%; height: 100%; }
.phase-bar, .loot { display: flex; flex-wrap: wrap; gap: .35rem 1rem; justify-content: center; align-items: center; font-size: .9rem; }
.phase-bar strong { font: bold 1.25rem 'Noto Serif CJK SC',serif; color: #ffd078; }
.trail { display: grid; grid-template-columns: repeat(5, minmax(0,1fr)); max-width: 780px; margin: .5rem auto; isolation: isolate; }
.node { position: relative; display: grid; align-content: start; justify-items: center; height: 112px; padding-top: 22px; font-size: .85rem; }
.node:not(.camp)::before { content: ''; position: absolute; top: 49px; right: 50%; width: 100%; border-top: 4px dashed #e2bb72; z-index: -1; }
.node.unknown::before { border-top: 2px dotted #8dbaa1; }
.fog { margin-top: 11px; width: 32px; height: 32px; border: 1px dashed #8dbaa1; border-radius: 50%; font: italic 22px/30px Georgia,serif; color: #b5d2ba; }
.reverse::before { left: 50%; }
.bend.path-card::before { left: 50%; top: auto; bottom: calc(100% - 49px); height: 100%; width: 0; border: 0; border-left: 4px dashed #e2bb72; z-index: -2; }
.token { width: 54px; height: 54px; background: #123e34; border-radius: 50%; }
.node > span:first-of-type { background: #103d33; padding-inline: 2px; }
.node[aria-current] .token { outline: 2px solid #ffcc6f; }
.party { display: flex; align-items: center; justify-content: center; position: absolute; inset: 0 0 auto; color: #ffdb92; font-weight: bold; z-index: 1; text-shadow: 0 1px 3px #092a28; }
.party svg { width: 17px; fill: currentColor; }
.taken .token { filter: grayscale(1); }
.hazard, .hazards { color: #ffb69d; }
.hazards { margin-top: .4rem; font-size: .85rem; }
.players { order: 1; }
.player { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: .25rem; padding-block: .55rem; border-top: 1px solid #284645; }
.player.me { color: #ffce73; }
.player.fled { opacity: 0.65; }
.player-stats { display: flex; flex-wrap: wrap; gap: 0.4rem; font-size: 0.8rem; margin-top: 0.3rem; }
.artifact-score { color: #ffcf79; }
.status-badge { padding: 0.1rem 0.3rem; border-radius: 3px; font-size: 0.7rem; }
.status-badge.exploring { background: rgba(39,174,96,0.2); color: #2ecc71; }
.status-badge.fled { background: rgba(150,150,150,0.2); color: var(--text-muted); }
.request { text-align: center; }
.action-panel h4 { margin-bottom: 0.5rem; }
.action-panel p { font-size: 0.85rem; color: var(--text-muted); margin-bottom: 0.5rem; }
.options { display: flex; flex-wrap: wrap; justify-content: center; gap: 0.5rem; }
.opt-btn { flex: 1 1 7rem; max-width: 220px; padding: 0.5rem 1rem; border: none; border-radius: 6px; cursor: pointer; font-size: 1rem; font-weight: bold; }
.explore-btn { background: #6ee0b0; color: #0a2e28; }
.flee-btn { background: #ffce73; color: #402609; }
.opt-btn:hover { opacity: 0.85; }
@media (max-width: 640px) {
  .jungle { margin-inline: -.75rem; }
  .ridge { aspect-ratio: auto; height: 124px; min-height: 0; }
  .phase-bar { font-size: .8rem; gap: .55rem; }
  .phase-bar strong { font-size: 1rem; }
  .node { font-size: .75rem; }
  .token { width: 48px; height: 48px; margin: 3px 0; }
}
@media (prefers-reduced-motion: no-preference) {
  .path-card { --origin: translateX(-100%); }
  .path-card.reverse { --origin: translateX(100%); }
  .path-card.bend { --origin: translateY(-112px); }
  .path-card .party { animation: advance .44s ease-in-out; }
  .path-card[aria-current] .token { animation: reveal .42s ease-out; }
  .hazard[aria-current] .token { animation: alarm .46s ease-out; }
  .artifact .token { transition: filter .3s; }
  @keyframes advance {
    from { transform: var(--origin); }
    78% { transform: translateY(-5px); }
  }
  @keyframes reveal {
    from { transform: rotateY(90deg); }
    65% { transform: scale(1.1); filter: drop-shadow(0 0 7px #fcd966); }
  }
  @keyframes alarm {
    from { transform: scale(.65); }
    30%, 70% { transform: rotate(-9deg); }
    50% { transform: rotate(9deg); filter: drop-shadow(0 0 8px #fd583e); }
  }
}
</style>
