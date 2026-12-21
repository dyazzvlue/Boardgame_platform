<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useGameStore } from '../../stores/game.js'

const store = useGameStore()
const state = computed(() => store.gameState || {})
const request = computed(() => store.isMyTurn && store.request?.kind === 'predict')
const colors = { 赤霞: '#ed624d', 碧泉: '#35cfaa', 金穗: '#ffcc4b', 蓝靛: '#589dfc' }
const selected = ref('')
const wind = ref(false)
const frame = ref(0)
const moves = computed(() => state.value.moves || [])
const playing = computed(() => frame.value < moves.value.length)
const move = computed(() => moves.value[frame.value - 1])
const latest = computed(() => state.value.history?.at(-1))
const me = computed(() => state.value.players?.[store.myIdx])
let timer
function finishReplay() {
  clearInterval(timer)
  frame.value = moves.value.length
}
function replay() {
  finishReplay()
  if (!moves.value.length || matchMedia('(prefers-reduced-motion: reduce)').matches) return
  frame.value = 0
  timer = setInterval(() => {
    frame.value++
    if (!playing.value) clearInterval(timer)
  }, 650)
}
watch(() => state.value.history?.length, () => {
  selected.value = ''
  wind.value = false
  replay()
}, { immediate: true })
onBeforeUnmount(() => clearInterval(timer))

const runners = computed(() => {
  const track = move.value?.track || state.value.start || {}
  const spaces = Object.keys(track).map(Number).sort((left, right) => left - right)
  const starters = (state.value.camels || []).filter(name => !spaces.some(pos => track[pos].includes(name)))
  const lanes = [...starters.map(name => ({ pos: 0, stack: [name] })), ...spaces.map(pos => ({ pos, stack: track[pos] }))]
  return lanes.flatMap(({ pos, stack }, column) => stack.map((name, level) => ({
    name, pos, level, left: `${(column + .5) * 100 / lanes.length}%`,
  })))
})
function submit() {
  if (selected.value && request.value) store.respond('predict', { camel: selected.value, wind: wind.value })
}
</script>

<template>
  <section v-if="state.camels" class="rally">
    <div class="horizon">
      <svg viewBox="0 0 1000 340" preserveAspectRatio="xMidYMax slice" aria-hidden="true" class="landscape">
        <defs>
          <linearGradient id="sky" x2="0" y2="1"><stop stop-color="#256275"/><stop offset=".6" stop-color="#fac58c"/><stop offset="1" stop-color="#e57e50"/></linearGradient>
          <pattern id="path" width="65" height="16" patternUnits="userSpaceOnUse"><path d="M4 6h9m22 7h16" stroke="#ffdb94" stroke-width="2"/></pattern>
          <g id="palm"><path d="M0 0Q-9-47 8-88" fill="none" stroke="#633e39" stroke-width="9"/><path fill="#20434b" d="M8-85q-25-31-61 7l26-8-9 8zm0 0q35-27 58 12l-34-10 10 6zm0 0q-14-41 20-50l-9 19 9-7zm0 0q-38-4-31 40l15-24-1 10zm0 0q35-5 29 39L23-67v8z"/></g>
        </defs>
        <path fill="url(#sky)" d="M0 0h1000v340H0z"/>
        <circle cx="627" cy="125" r="54" fill="#ffe8aa"/>
        <path fill="#fac492" d="M100 95h235q-23-17-53-11-22-21-65-5-43-12-67 9zm535-8h205q-47-22-91-11-35-20-65 3z"/>
        <path fill="#ac6661" d="M0 144l127-6 25-45h85l26 80 81 25 74-32 37-3 17-40h40l13 48 113 46 88-39 18-44h90l34 46 132-39v199H0z"/>
        <path fill="#ce835e" d="M127 138l25-45h45l-14 48-27 32H72zm305 32 40-47h19l-9 44 43 40zm248 35 64-71h50l-28 24-3 44z"/>
        <path fill="#ffb764" d="M0 225q185-86 401-19t599-20v154H0z"/>
        <path fill="#d87549" d="M0 193q235 88 529 29t471 5v113H0z"/>
        <path fill="#f2a05b" d="M0 288q408-110 1000-6v58H0z"/>
        <use href="#palm" transform="translate(123 247) scale(1.3)"/><use href="#palm" transform="translate(846 212) scale(.97)"/><use href="#palm" transform="translate(332 214) scale(.58)"/>
        <path fill="#804337" d="M0 302h1000v38H0z"/><path fill="url(#path)" d="M0 308h1000v32H0z"/>
      </svg>
      <div class="banner"><strong>驼铃拉力赛</strong><span>第 {{ playing ? latest.stage : state.stage }} / {{ state.stages }} 段</span></div>
      <div v-for="runner in runners" :key="runner.name" class="runner" :style="{ left: runner.left, '--level': runner.level, color: colors[runner.name] }">
        <svg viewBox="0 0 106 72" :aria-label="`${runner.name} 第${runner.pos}格 第${runner.level+1}层`" role="img" :class="{ gallop: move?.riders.includes(runner.name) }" :key="frame">
          <path fill="currentColor" stroke="#3a2830" stroke-width="2.8" stroke-linejoin="round" d="M18 35Q2 30 5 51Q12 44 16 44L12 67H24L30 51L35 53L40 67H51L46 51H57L60 67H72L68 47Q84 45 85 18L101 20L102 10L91 6L83 7L78 2L77 10Q68 18 65 29Q57 30 52 16Q47 6 40 22Q30 5 25 24Z"/>
          <path fill="#fff4d2" stroke="#43313c" stroke-width="2" d="M26 28h38l-7 16H34z"/><path fill="currentColor" d="m35 31 10 10 10-10z"/>
          <circle cx="87" cy="11" r="2" fill="#271d26"/><path d="M97 17h5M13 67h12m15 0h11m9 0h12" stroke="#342333" stroke-width="3"/>
        </svg>
        <span v-if="!runner.level">{{ runner.pos }} 格</span>
      </div>
    </div>
    <div class="report" aria-live="polite">
      <span v-if="playing && move">{{ move.camel }} +{{ move.roll }} {{ move.wind ? '顺风 +1' : '' }} · 搭载 {{ move.riders.length - 1 }} 匹</span>
      <span v-else-if="latest">第 {{ latest.stage }} 段 · {{ latest.order.join(' › ') }}</span>
      <span v-else>起点 · 四驼待发</span>
      <button v-if="moves.length" class="replay" @click="playing ? finishReplay() : replay()">{{ playing ? '看结果' : '回放' }}</button>
    </div>
    <div v-if="request" class="request">
      <div class="pick">
        <button v-for="name in state.camels" :key="name" :style="{ '--color': colors[name] }" :aria-pressed="selected === name" @click="selected = name">{{ name }}</button>
      </div>
      <div class="submit">
        <label><input v-model="wind" type="checkbox" :disabled="!me?.wind">{{ me?.wind ? '顺风 +1' : '顺风已用' }}</label>
        <button class="confirm" :disabled="!selected" @click="submit">确认预测</button>
      </div>
    </div>
    <p v-else-if="!store.gameOver" class="wait">{{ state.my_pick ? `已预测 ${state.my_pick.camel} · ` : '' }}等待 {{ state.players[state.current_idx]?.name }} 预测</p>
    <div v-if="store.gameOver" class="winner">获胜 · {{ store.gameOver.rankings.filter(player => player.score === store.gameOver.rankings[0].score).map(player => player.name).join('、') }}</div>
    <div class="scores">
      <div v-for="(player, seat) in state.players" :key="seat" :class="{ mine: seat === store.myIdx }">
        <strong>{{ player.name }}</strong>
        <span v-for="leg in state.history" :key="leg.stage" :style="{color:colors[leg.results[seat].camel]}">{{ leg.results[seat].camel }} +{{ leg.results[seat].points }}</span>
        <small v-if="player.ready">已选</small><b>{{ player.score }} 分</b>
      </div>
    </div>
  </section>
</template>

<style scoped>
.rally { --gold: #ffdb89; color: #fff7df; background: #102d38; border-block: 2px solid #dcae64; }
.horizon { position: relative; height: 360px; --camel: 100px; --step: 65px; overflow: hidden; }
.landscape { position: absolute; inset: 0; width: 100%; height: 100%; }
.banner, .report, .submit { display: flex; justify-content: space-between; align-items: center; gap: .5rem; }
.banner { position: relative; padding: 12px 18px; background: #0e3645c7; font-size: .9rem; }
.banner strong { font: bold 1.2rem 'Noto Serif CJK SC',serif; color: var(--gold); }
.runner { width: var(--camel); position: absolute; bottom: calc(39px + var(--level) * var(--step)); transform: translateX(-50%); text-align: center; }
.runner svg { width: 100%; display: block; filter: drop-shadow(0 3px 1px #61282750); }
.runner span { position: absolute; width: 52px; top: calc(100% + 7px); left: calc(50% - 26px); font-size: .87rem; font-weight: bold; color: #fff6cf; background: #68372e; border-radius: 4px; }
.report { min-height: 48px; padding: 0 1rem; background: #174553; font-size: .9rem; color: var(--gold); }
button { background: transparent; color: inherit; border: 0; cursor: pointer; font: inherit; }
.replay { min-width: 4rem; color: #fff; text-decoration: underline; }
.request, .scores { max-width: 770px; padding: 1rem; margin: auto; }
.pick { display: grid; grid-template-columns: repeat(4,minmax(0,1fr)); gap: .5rem; }
.pick button { font-weight: bold; padding: .7rem 0; background: #0b202b; color: var(--color); border-bottom: 4px solid var(--color); border-radius: 5px; }
.pick button[aria-pressed=true] { background: var(--color); color: #10222e; outline: 2px solid white; }
.submit { margin-top: .75rem; }
label { display: flex; align-items: center; gap: .5rem; cursor: pointer; }
input { width: 20px; accent-color: var(--gold); }
.confirm { background: var(--gold); color: #30211c; font-weight: bold; border-radius: 5px; padding: .6rem 2rem; }
.scores > div { padding: .55rem 0; display: flex; flex-wrap: wrap; align-items: center; gap: .25rem .75rem; border-top: 1px solid #ffffff26; font-size: .86rem; }
.scores b { margin-left: auto; }
.mine strong, .winner { color: var(--gold); }
.wait, .winner { padding: 1rem; text-align: center; }
@media (max-width: 640px) {
  .rally { margin-inline: -.75rem; }
  .horizon { height: 263px; --camel: 68px; --step: 43px; }
  .runner { bottom: calc(32px + var(--level) * var(--step)); }
  .runner span { font-size: .78rem; }
  .request, .scores { padding: .75rem; }
  .report { padding-inline: .6rem; font-size: .78rem; }
  .pick { gap: .35rem; }
}
@media (prefers-reduced-motion: no-preference) {
  .runner { transition: bottom .46s ease, left .46s ease; }
  .gallop { animation: gallop .46s ease; }
  @keyframes gallop { 40% { transform: translateY(-12px) rotate(-5deg); } }
}
</style>