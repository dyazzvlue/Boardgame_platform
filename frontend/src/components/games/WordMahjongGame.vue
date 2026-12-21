<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import { useGameStore } from '../../stores/game.js'
import { reconcileRack } from './wordRack.js'

const store = useGameStore()
const state = computed(() => store.gameState || {})
const req = computed(() => store.isMyTurn ? store.request : null)
const claim = computed(() => req.value?.kind === 'word_claim')
const turn = computed(() => req.value?.kind === 'word_turn')
const me = computed(() => state.value.players?.[store.myIdx])
const hand = computed(() => me.value?.hand || [])
const others = computed(() => (state.value.players || []).filter(player => player.idx !== store.myIdx))
const selected = ref([])
const sorted = ref(false)
const manualOrder = ref(null)
const drag = ref(null)
let press = null
let submitted = []
let suppressClick = false
const showOptions = ref(false)
const tiles = computed(() => {
  const list = hand.value.map((char, index) => ({ char, index }))
  if (sorted.value) return list.sort((left, right) => left.char.localeCompare(right.char, 'zh-CN'))
  return manualOrder.value?.map(index => list[index]) ?? list
})
const word = computed(() => selected.value.map(index => index === -1 ? state.value.discard?.char : hand.value[index]).join(''))
const known = computed(() => req.value?.data.options?.includes(word.value))
const denied = computed(() => state.value.rejected?.includes(word.value))
const valid = computed(() => selected.value.length >= 2 && (!claim.value || selected.value.includes(-1)) && !denied.value)
const captions = { word_turn: '组词 / 弃牌', word_claim: '碰词', word_vote: '表决' }
watch(() => req.value?.request_id, () => {
  selected.value = []
  showOptions.value = false
})
watch(hand, (current, previous) => {
  if (current.join('') === previous.join('')) return
  cancelDrag()
  if (manualOrder.value) manualOrder.value = reconcileRack(manualOrder.value, previous, current, submitted)
  submitted = []
})
function moveTile(from, to) {
  if (from === to || to < 0 || to >= tiles.value.length) return
  const order = tiles.value.map(tile => tile.index)
  const [moved] = order.splice(from, 1)
  order.splice(to, 0, moved)
  manualOrder.value = order
  sorted.value = false
}
function startDrag(event, from) {
  if (!event.isPrimary || event.button !== 0) return
  suppressClick = false
  press = { pointer: event.pointerId, from, left: event.clientX, top: event.clientY }
  event.currentTarget.setPointerCapture(event.pointerId)
}
function trackDrag(event) {
  if (event.pointerId !== press?.pointer) return
  const dx = event.clientX - press.left
  const dy = event.clientY - press.top
  if (!drag.value && Math.hypot(dx, dy) < 8) return
  suppressClick = true
  const rack = event.currentTarget.parentElement
  const target = document.elementsFromPoint(event.clientX, event.clientY)
    .find(element => element.parentElement === rack && element !== event.currentTarget)
  drag.value = { from: press.from, to: Array.from(rack.children).indexOf(target), dx, dy }
}
function cancelDrag() {
  press = null
  drag.value = null
}
function endDrag(event) {
  if (event.pointerId !== press?.pointer) return
  trackDrag(event)
  if (drag.value) moveTile(drag.value.from, drag.value.to)
  cancelDrag()
}
function nudge(event, from, step) {
  const tile = event.currentTarget
  moveTile(from, from + step)
  nextTick(() => tile.focus())
}
function position(seat) {
  return ['south', 'east', 'north', 'west'][(seat - Math.max(store.myIdx, 0) + 4) % 4]
}
function pick(index) {
  if (!turn.value && !claim.value) return
  const found = selected.value.indexOf(index)
  if (found >= 0) selected.value.splice(found, 1)
  else if (selected.value.length < 8) selected.value.push(index)
}
function choose(option) {
  const letters = [...option]
  const values = []
  const claimed = claim.value ? letters.indexOf(state.value.discard.char) : -1
  letters.forEach((char, offset) => {
    values.push(offset === claimed ? -1 : hand.value.findIndex((tile, index) => tile === char && !values.includes(index)))
  })
  selected.value = values
  showOptions.value = false
}
function send(value) {
  if (!req.value) return
  if (claim.value) submitted = value.filter(index => index !== -1)
  if (turn.value) submitted = value.action === 'discard' ? [value.index] : value.indices ?? []
  store.respond(req.value.kind, value)
}
</script>

<template>
  <section v-if="state.players" class="word-table">
    <div class="match"><strong>文字麻将</strong><span>第 {{ state.turn }} 手</span><span>余牌 {{ state.remaining }}</span></div>
    <div class="felt">
      <div v-for="player in others" :key="player.idx" class="seat" :class="[position(player.idx), { active: state.current_idx === player.idx }]">
        <strong :title="player.name">{{ player.name }}</strong>
        <div class="backs" aria-hidden="true"><i v-for="back in Math.min(player.count, 5)" :key="back"></i></div>
        <small>{{ player.rank ? `胡 · 第 ${player.rank} 名` : `${player.count} 张散牌` }}</small>
        <div class="melds"><span v-for="(group, index) in player.groups" :key="index" :class="{ locked: group.locked }">{{ group.word }}</span></div>
      </div>
      <div class="center">
        <svg viewBox="0 0 150 150" aria-hidden="true" class="seal">
          <g fill="none" stroke="currentColor">
            <circle cx="75" cy="75" r="68" stroke-width="2"/><circle cx="75" cy="75" r="63" stroke-dasharray="2 5" stroke-width="4"/>
            <path v-for="angle in [0,90,180,270]" :key="angle" :transform="`rotate(${angle} 75 75)`" d="M25 75Q25 25 75 25M30 73Q30 30 73 30L65 39H54V50H44L34 62M60 46l-7 6 5 5 6-6z"/>
          </g>
        </svg>
        <component v-if="state.discard" :is="claim ? 'button' : 'span'" class="tile thrown" :key="`discard-${state.turn}`"
          :aria-label="`弃字 ${state.discard.char}`" :aria-pressed="claim ? selected.includes(-1) : undefined" @click="pick(-1)">
          {{ state.discard.char }}<sup v-if="selected.includes(-1)">{{ selected.indexOf(-1) + 1 }}</sup>
        </component>
        <span v-else class="stamp">字</span>
        <small>{{ state.discard ? `${state.players[state.discard.seat].name} 弃` : state.phase === 'finished' ? '终局' : '牌墙' }}</small>
      </div>
    </div>
    <div v-if="!store.gameOver" class="status" aria-live="polite">
      <b>{{ req ? '你' : state.players[state.current_idx]?.name }} · {{ captions[state.phase] }}</b>
      <span>{{ state.notice }}</span>
    </div>
    <div v-if="me" class="rack-title">
      <strong>{{ me.rank ? `已胡 · 第 ${me.rank} 名` : `我的散牌 · ${hand.length}` }}</strong>
      <div class="melds">
        <template v-for="(group, index) in me.groups" :key="index">
          <button v-if="turn && !group.locked" @click="send({ action: 'split', index })">拆 · {{ group.word }}</button>
          <span v-else :class="{ locked: group.locked }">{{ group.locked ? '碰 · ' : '' }}{{ group.word }}</span>
        </template>
      </div>
      <button v-if="hand.length" :aria-pressed="sorted" @click="sorted = !sorted">{{ sorted ? (manualOrder ? '手动顺序' : '原序') : '理牌' }}</button>
    </div>
    <div v-if="hand.length" class="rack" aria-label="我的字牌">
      <button v-for="(tile, slot) in tiles" :key="tile.index" class="tile"
        :class="{ drawn: req?.data.drawn && tile.index === hand.length - 1, dragging: drag?.from === slot, destination: drag?.to === slot }"
        :style="drag?.from === slot ? { translate: `${drag.dx}px ${drag.dy}px` } : null"
        :aria-label="tile.char" :aria-pressed="selected.includes(tile.index)" aria-keyshortcuts="Alt+ArrowLeft Alt+ArrowRight"
        @keydown.alt.left.prevent="nudge($event, slot, -1)" @keydown.alt.right.prevent="nudge($event, slot, 1)"
        @pointerdown="startDrag($event, slot)" @pointermove="trackDrag" @pointerup="endDrag"
        @pointercancel="cancelDrag" @lostpointercapture="cancelDrag"
        @click="!suppressClick || !$event.detail ? pick(tile.index) : null">
        {{ tile.char }}<sup v-if="selected.includes(tile.index)">{{ selected.indexOf(tile.index) + 1 }}</sup>
      </button>
    </div>
    <div v-if="req" :key="req.request_id" class="request">
      <template v-if="req.kind === 'word_vote'">
        <p>{{ state.players[req.data.proposer].name }} 提议 · <strong>{{ req.data.word }}</strong></p>
        <div class="actions"><button @click="send(false)">不同意</button><button class="primary" @click="send(true)">同意</button></div>
      </template>
      <template v-else>
        <div class="compose">
          <strong>{{ word || (claim ? '可碰弃字' : '待组词') }}</strong>
          <span v-if="denied">已否决</span>
          <button v-if="selected.length" @click="selected = []">清空</button>
          <button :disabled="!req.data.options.length" :aria-expanded="showOptions" @click="showOptions = !showOptions">候选 {{ req.data.options.length }}</button>
        </div>
        <div class="options" v-if="showOptions"><button v-for="option in req.data.options" :key="option" @click="choose(option)">{{ option }}</button></div>
        <div class="actions">
          <button v-if="claim" @click="send([])">放弃碰词</button>
          <button v-else :disabled="selected.length !== 1" @click="send({ action: 'discard', index: selected[0] })">弃牌</button>
          <button class="primary" :disabled="!valid" @click="send(claim ? selected : { action: 'group', indices: selected })">
            {{ valid && !known ? '发起共识' : claim ? '碰词' : '组词' }}
          </button>
        </div>
      </template>
    </div>
    <div v-if="store.gameOver" class="finish"><p v-for="(name, index) in store.gameOver.rankings" :key="index">第 {{ index + 1 }} 名 · {{ name }}</p></div>
    <details class="record">
      <summary>牌河与共识</summary>
      <p v-for="player in state.players" :key="player.idx">{{ player.name }} · {{ player.discards.join(' ') || '无弃字' }}</p>
      <p>通过 · {{ state.accepted.join('、') || '无' }}</p><p>否决 · {{ state.rejected.join('、') || '无' }}</p>
    </details>
  </section>
</template>

<style scoped>
.word-table { --gold: #ffd690; --ink: #123831; --face: #fffae8; color: #f2f9e9; background: #0e3433; border-top: 3px double #d5ba74; padding-bottom: .6rem; }
.match, .rack-title, .status, .compose, .actions, .options, .melds { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: .3rem .8rem; }
.match { font-size: .9rem; padding: .6rem; background: #0a2a2a; }
.match strong, .stamp, .tile, .compose strong { font-family: 'Kaiti SC', KaiTi, 'Noto Serif CJK SC', serif; font-weight: bold; }
.match strong { color: var(--gold); font-size: 1.24rem; }
.felt { position: relative; isolation: isolate; padding: .9rem .5rem; display: grid; grid-template-columns: minmax(0,1fr) minmax(120px,1fr) minmax(0,1fr); grid-template-areas: '. north .' 'west center east' '. south .'; align-items: center; background: repeating-linear-gradient(45deg,#ffffff03 0 1px,transparent 1px 4px), radial-gradient(ellipse at center,#21685a,#10463d 70%,#093832); border-block: 2px solid #b39a61; }
.felt::before { content: ''; position: absolute; inset: .4rem; border: 1px solid #d7d29250; pointer-events: none; }
.north { grid-area: north; }
.east { grid-area: east; }
.west { grid-area: west; }
.south { grid-area: south; }
.seat, .center { text-align: center; display: grid; justify-items: center; gap: .28rem; min-width: 0; }
.seat strong, .center small { max-width: 100%; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.seat.active strong, .status b, .finish, .compose strong { color: var(--gold); }
.backs { display: flex; gap: 2px; }
.backs i { width: 18px; height: 27px; background: repeating-linear-gradient(135deg,#438d98 0 2px,#35747e 2px 4px); border: 2px solid #fff2cc; border-radius: 3px; box-shadow: 0 3px #cabc94; }
.seat small { color: #d0e8d0; margin-top: 3px; }
.center { grid-area: center; min-height: 154px; align-content: center; position: relative; }
.seal { position: absolute; inset: 0; width: 100%; height: 100%; z-index: -1; color: #edd8946b; }
.stamp { font-size: 2.8rem; color: var(--gold); }
.melds { gap: .3rem; font-size: .85rem; }
.melds span, .melds button { border-bottom: 1px solid #a2cda1; color: #f8f4c5; }
.melds .locked { color: #ffbf9f; border-color: #f69b77; }
.status { background: #0c2b2a; min-height: 38px; padding: .35rem; font-size: .85rem; }
.rack-title { font-size: .86rem; padding-inline: .6rem; min-height: 44px; }
button { cursor: pointer; background: transparent; color: inherit; border: none; padding: 0 .5rem; font: inherit; }
.rack { display: grid; grid-template-columns: repeat(14,minmax(0,1fr)); gap: 5px; max-width: 925px; margin: 8px auto 0; padding-inline: .7rem; }
.rack .tile { cursor: grab; touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; }
.rack .dragging { z-index: 2; cursor: grabbing; opacity: .8; scale: 1.06; box-shadow: 0 8px 12px #001f1c99; }
.rack .destination { outline: 3px solid var(--gold); outline-offset: 2px; background: #ffd690; }
.tile { display: grid; place-items: center; position: relative; padding: 0; width: 100%; min-height: 48px; aspect-ratio: .78; background: linear-gradient(130deg,#fff,#f6efcf); box-shadow: inset 0 0 0 1px #fff, 0 3px #c5b893, 0 6px #277c70, 0 7px 4px #001f1c; color: var(--ink); font-size: 1.85rem; border-radius: 5px; line-height: 1; transition: transform .14s ease; }
.tile.thrown { width: 48px; color: #9f382e; }
.tile.drawn { outline: 2px solid #ecac54; }
.tile[aria-pressed=true] { background: #ffe097; color: #8f3322; transform: translateY(-8px); }
.tile sup { position: absolute; right: -2px; top: -5px; font: bold 11px/16px sans-serif; width: 16px; border-radius: 50%; color: white; background: #b4412f; }
.request, .finish { max-width: 625px; padding: 1rem .7rem .3rem; margin: auto; text-align: center; }
.compose { font-size: .9rem; min-height: 48px; }
.compose strong { font-size: 1.2rem; }
.actions { flex-wrap: nowrap; margin-top: .3rem; }
.actions button { flex: 1; border: 1px solid #9fc9b2; font-weight: bold; border-radius: 5px; }
.actions .primary { color: #2b3126; background: var(--gold); border-color: var(--gold); }
.options { max-height: 140px; overflow: auto; }
.options button { color: var(--gold); border-bottom: 1px solid #ffffff38; }
.record { max-width: 925px; margin: .6rem auto 0; padding-inline: .8rem; font-size: .86rem; color: #d0e8d0; }
summary { cursor: pointer; line-height: 44px; }
@media (max-width: 820px) {
  .rack { grid-template-columns: repeat(7,minmax(0,1fr)); max-width: 440px; row-gap: 16px; }
  .tile { font-size: 1.45rem; }
}
@media (max-width: 640px) {
  .word-table { margin-inline: -.75rem; }
  .seat { font-size: .83rem; }
  .center { min-height: 124px; }
  .backs i { width: 13px; height: 20px; }
  .match { padding: .35rem; }
  .felt { padding: .7rem; }
  .rack { gap: 16px 4px; }
}
@media (prefers-reduced-motion: no-preference) {
  .thrown { animation: land .22s ease-out; }
  .drawn { animation: draw .25s ease-out; }
  @keyframes land { from { opacity: 0; transform: translateY(-15px) rotate(-12deg); } }
  @keyframes draw { from { opacity: .1; transform: translateX(-12px) rotateY(85deg); } }
}
@media (prefers-reduced-motion: reduce) { .tile { transition: none; } }
</style>