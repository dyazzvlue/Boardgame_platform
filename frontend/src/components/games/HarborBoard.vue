<script setup>
import { computed, onBeforeUnmount, shallowRef, watch } from 'vue'

const props = defineProps({
  state: { type: Object, required: true },
  names: { type: Object, required: true },
  preview: { type: Object, required: true },
  finished: Boolean,
})
const colors = { nutmeg: '#ffb171', jade: '#70ed9d', silk: '#ffa1cf', ginseng: '#ffe05f' }
const length = computed(() => props.state.track_length || 13)
const playing = shallowRef(null)
const pending = []
let timer
function rollId(state) {
  const result = state.last_roll
  return result && `${result.round}-${result.step}`
}
function playNext() {
  playing.value = pending.shift() || null
  if (playing.value) timer = setTimeout(playNext, 720)
}
function skipReplay() {
  clearTimeout(timer)
  pending.length = 0
  playing.value = null
}
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
reduced.addEventListener('change', skipReplay)
onBeforeUnmount(() => {
  reduced.removeEventListener('change', skipReplay)
  skipReplay()
})
watch(() => Object.keys(props.preview).length, count => { if (count) skipReplay() })
watch(() => rollId(props.state), key => {
  if (!key || reduced.matches || document.hidden || !Object.keys(props.state.last_roll.dice).length) return
  if (pending.length >= 2) pending.shift()
  pending.push(props.state)
  if (!playing.value) playNext()
})
const replay = computed(() => playing.value && rollId(playing.value) !== rollId(props.state))
const board = computed(() => replay.value ? playing.value : props.state)
const roll = computed(() => board.value.last_roll)
const rollKey = computed(() => rollId(board.value))
const pips = [[], [5], [3, 7], [3, 5, 7], [1, 3, 7, 9], [1, 3, 5, 7, 9], [1, 3, 4, 6, 7, 9]]
const routes = computed(() => (board.value.active_goods || []).map(good => {
  const ship = (props.finished && board.value.last_voyage?.[good]) || board.value.ships[good]
  const position = props.preview[good] ?? ship.position
  const status = props.names[ship.docked_at] || (ship.hijacked ? '被劫持' : `${position} 格`)
  return { good, ship, position, status }
}))
</script>

<template>
  <section class="harbor" aria-label="马尼拉航道棋盘">
    <header>
      <svg class="skyline" viewBox="0 0 1100 130" preserveAspectRatio="xMaxYMax slice" aria-hidden="true">
        <defs>
          <linearGradient id="dawn" x2="0" y2="1"><stop stop-color="#558fa1"/><stop offset=".75" stop-color="#ffd593"/></linearGradient>
          <pattern id="town" width="58" height="42" patternUnits="userSpaceOnUse">
            <path fill="#edb366" d="M0 40V17L14 6l14 11v23zm29 0V25l13-9 16 9v15z"/>
            <path fill="#a55341" d="M-2 17L14 3l17 14zm28 8 16-13 19 13z"/>
            <path stroke="#373d4a" stroke-width="5" d="M7 21v7m13-7v7m-7 4v8m23-11v6m13-6v6"/>
          </pattern>
        </defs>
        <path fill="url(#dawn)" d="M0 0h1100v130H0z"/>
        <path fill="#fff2cf" d="M415 55q10-10 22-6 17-26 42-6 22-8 32 12zm420-22q17-14 32-6 14-23 34-2 12-3 23 8z"/>
        <path fill="#789999" d="M0 94l120-61 105 54 67-18 73 18 126-28 49 20 42-16 100 25 57-26 33 15 82-28 29 12 77-25 140 46v48H0z"/>
        <path fill="#355d5b" d="M0 87l95-20 80 23 80-21 133 34 90-17 137 23 137-21 87 7 106-23 76 9 79-29v78H0z"/>
        <path fill="url(#town)" d="M60 84h225v41H60zm730 0h310v41H790z"/>
        <path fill="#243b46" d="M0 115l240-4 136 11h365l90-11 269-4v23H0z"/>
        <g transform="translate(993 12)">
          <path fill="#fff2cb" stroke="#263846" stroke-width="3" d="M-8 30h16l8 68h-32zM-7 14H7v13H-7z"/>
          <path fill="#ca5145" d="M-11 14 0 3l11 11zm1 29h20l2 12h-24zm-3 26h26l2 13h-30z"/>
          <path fill="#203a4a" d="M-14 26h28v6h-28zm-7 69h42v5h-42zM-1 0h2v6h-2z"/>
          <path fill="#ffca4c" d="M-4 16h8v9h-8z"/>
        </g>
        <path fill="none" stroke="#254553" stroke-width="2" d="M705 36q9-3 15 4 6-9 16-8m17 12q6-4 12 1 7-9 13-6"/>
      </svg>
      <div class="title"><strong>马尼拉</strong> 第 {{ board.round_num }} 轮 <span v-if="board.sub_round">· 第 {{ board.sub_round }} 小轮</span><b v-if="replay">回放</b></div>
      <div v-if="roll && Object.keys(roll.dice).length" :key="rollKey" class="dice" aria-live="polite">
        第 {{ roll.step }} 掷
        <span v-for="(value, good) in roll.dice" :key="good" class="roll">
          {{ names[good] }}
          <span class="die" role="img" :aria-label="`${value} 点`" :style="{ background: colors[good] }">
            <i v-for="pip in 9" :key="pip" :class="{ pip: pips[value].includes(pip) }"></i>
          </span>
        </span>
      </div>
    </header>
    <div class="sea">
      <div class="scale"><span v-for="tick in length + 1" :key="tick" :style="{ left: `${(tick - 1) / length * 100}%` }">{{ tick - 1 }}</span></div>
      <div v-for="{ good, ship, position, status } in routes" :key="`${board.round_num}-${good}`" class="lane" :data-good="good" :data-position="position" :data-dock="ship.docked_at" :style="{ '--sail': colors[good] }">
        <div class="cargo"><strong>{{ names[good] }}</strong><small>{{ status }}</small></div>
        <div class="course">
          <i v-for="tick in length + 1" :key="tick" :class="{ passed: tick - 1 <= position }" :style="{ left: `${(tick - 1) / length * 100}%` }"></i>
          <div class="wake" :style="{ width: `${position / length * 100}%` }"></div>
          <svg class="boat" viewBox="0 0 78 58" :style="{ left: ship.docked_at ? 'calc(100% + var(--pier))' : `${position / length * 100}%` }" aria-hidden="true">
            <ellipse cx="38" cy="52" rx="35" ry="4" fill="#00344899"/>
            <g :key="roll?.dice[good] ? rollKey : null" :class="{ sailing: roll?.dice[good] }">
            <path fill="#623322" stroke="#452518" stroke-width="2" d="m6 39 50 1 17-6-11 16H14z"/>
            <path stroke="#ffcf7b" stroke-width="3" d="M10 43h49l9-3"/>
            <path stroke="#44291b" stroke-width="3" d="M34 3v38M17 14v25"/>
            <path fill="#ffedc4" d="M19 15 31 36H11zM39 12l25 22H39z"/>
            <path fill="var(--sail)" stroke="#533329" d="M35 7q18 3 21 24l-21 6zM30 11 15 33h15z"/>
            <path fill="none" stroke="#37241988" d="m35 15 15-1m-15 9 19-3m-19 10 21-4"/>
            <path :fill="ship.hijacked ? '#181928' : '#f84a32'" d="M33 2H15l5 4-5 4h18z"/>
            </g>
          </svg>
        </div>
        <div class="pier" :class="ship.docked_at">{{ ship.docked_at ? '' : '码头' }}</div>
      </div>
    </div>
    <div v-if="Object.keys(preview).length" class="voyage">预览 · 尚未提交</div>
    <div v-if="state.last_voyage && Object.keys(state.last_voyage).length" class="voyage">
      <b>最近航次</b><span v-for="(ship, good) in state.last_voyage" :key="good">{{ names[good] }} → {{ names[ship.docked_at] }}</span>
    </div>
  </section>
</template>

<style scoped>
.harbor { --label: 96px; --pier: 68px; --boat: 68px; background: #103e4c; color: #fff5cf; }
header { position: relative; height: 116px; display: flex; align-items: flex-start; flex-direction: column; justify-content: center; isolation: isolate; }
.skyline { position: absolute; inset: 0; width: 100%; height: 100%; z-index: -1; }
.title { display: flex; gap: .6rem; align-items: baseline; padding: .4rem 1rem; background: #153443e8; border-left: 4px solid #ffc577; font-size: .88rem; }
.title strong { font: bold 1.3rem 'Noto Serif CJK SC',serif; }
.dice, .roll { display: flex; align-items: center; gap: .4rem; }
.dice { background: #12313bed; padding: 5px 12px; gap: 1rem; font-size: .86rem; }
.die { width: 26px; height: 26px; display: grid; grid-template-columns: repeat(3,1fr); grid-template-rows: repeat(3,1fr); padding: 3px; border-radius: 5px; box-shadow: inset 0 1px 1px #fff9, 0 2px 0 #533b31; }
.pip { background: #192b30; border-radius: 50%; margin: .8px; }
@media (prefers-reduced-motion: no-preference) {
  .die { animation: tumble .36s ease-out; }
  .sailing { transform-origin: 39px 44px; animation: swell .64s ease-in-out; }
  .pier.PORT, .pier.SHIPYARD { animation: dock .6s .32s ease-out; }
  @keyframes tumble { from { transform: translateY(-9px) rotate(-155deg) scale(.7); } 75% { transform: rotate(12deg); } }
  @keyframes swell { 35% { transform: translateY(-3px) rotate(-8deg); } 75% { transform: rotate(4deg); } }
  @keyframes dock { 40% { box-shadow: 0 0 14px #ffd987, inset 0 0 8px #ffe197; } }
}
.sea { padding: 0 10px 10px; background: repeating-linear-gradient(-7deg,transparent 0 9px,#cbe9cc0a 10px 11px),linear-gradient(#267680,#135669 60%,#104558); }
.lane { display: grid; grid-template-columns: var(--label) 1fr var(--pier); align-items: center; min-height: 70px; border-top: 1px solid #e0f0dc33; }
.cargo { display: grid; justify-items: center; font-size: .92rem; text-shadow: 0 1px 2px #042733; }
.cargo strong { color: var(--sail); }
.course, .scale { position: relative; margin-inline: calc(var(--boat) * .5); }
.scale { height: 28px; margin-left: calc(var(--label) + var(--boat) * .5); margin-right: calc(var(--pier) + var(--boat) * .5); font: 600 14px/28px Georgia,serif; }
.scale span, .course i { position: absolute; transform: translateX(-50%); }
.scale span { white-space: nowrap; font-family: 'DejaVu Sans Mono', monospace; font-weight: 400; }
.course { height: 1px; border-top: 1px dashed #ddfef488; }
.course i { width: 6px; height: 6px; top: -3px; border-radius: 50%; background: #91c7ca; }
.course i.passed, .wake { background: var(--sail); }
.wake { height: 2px; margin-top: -1px; transition: width .5s; }
.boat { position: absolute; width: var(--boat); top: 0; transform: translate(-50%,-60%); transition: left .55s ease; z-index: 1; }
.pier { text-align: center; font-size: .8rem; color: #ffedbe; line-height: 38px; height: 42px; border-block: 2px solid #573629; background: repeating-linear-gradient(90deg,#8f5a3d 0 7px,#6c4534 7px 9px); }
.pier.PORT { border-color: #5be6a3; }
.pier.SHIPYARD { border-color: #ffa567; }
.voyage { display: flex; justify-content: center; gap: .25rem 1rem; flex-wrap: wrap; padding: .5rem; font-size: .85rem; }
@media (max-width: 640px) {
  .harbor { --label: 49px; --pier: 40px; --boat: 38px; margin-inline: -.75rem; }
  header { height: 78px; }
  .title { padding: .25rem .5rem; font-size: .78rem; gap: .35rem; }
  .dice { font-size: .75rem; padding: 4px 6px; gap: .6rem; }
  .roll { gap: .2rem; }
  .die { width: 22px; height: 22px; }
  .sea { padding: 0 5px 5px; }
  .lane { min-height: 52px; }
  .scale { font-size: 10px; }
  .cargo { font-size: .82rem; }
  .pier { font-size: .7rem; line-height: 28px; height: 32px; }
  .course i { width: 4px; height: 4px; top: -2px; }
}
@media (prefers-reduced-motion: reduce) { .boat, .wake { transition: none; } }
</style>