<script setup>
import { computed, ref, watch } from 'vue'
import { useGameStore } from '../../stores/game.js'
import PlayingHand from './PlayingHand.vue'
import './tabletop.css'

const store = useGameStore()
const state = computed(() => store.gameState || {})
const req = computed(() => store.isMyTurn ? store.request : null)
const myPlayer = computed(() => state.value.players?.find(p => p.idx === store.myIdx))
const selectedCards = ref([])
const hintIndex = ref(0)
const tribute = computed(() => ['tribute_give', 'tribute_return'].includes(req.value?.kind))
const hints = computed(() => req.value?.data?.valid_plays || [])
const seats = computed(() => (state.value.players || []).filter(player => player.idx !== store.myIdx))
function seatPosition(idx) {
  return ['south', 'east', 'north', 'west'][(idx - Math.max(0, store.myIdx) + 4) % 4]
}
function rankName(rank) { return ({ 11: 'J', 12: 'Q', 13: 'K', 14: 'A' })[rank] || rank }
const handNames = { single: '单牌', pair: '对子', triple: '三张', triple_with_pair: '三带二', straight: '顺子', consecutive_pairs: '连对', consecutive_triples: '钢板', flush_straight: '同花顺', rocket: '火箭' }

watch(() => req.value?.request_id, () => {
  selectedCards.value = []
  hintIndex.value = 0
})

function showHint() {
  selectedCards.value = [...hints.value[hintIndex.value % hints.value.length].uids]
  hintIndex.value++
}

function toggleCard(uid) {
  if (tribute.value) {
    selectedCards.value = selectedCards.value.includes(uid) ? [] : [uid]
    return
  }
  const idx = selectedCards.value.indexOf(uid)
  if (idx >= 0) selectedCards.value.splice(idx, 1)
  else selectedCards.value.push(uid)
}

function playCards() {
  store.respond(store.request.kind, selectedCards.value)
  selectedCards.value = []
}

function pass() {
  store.respond(store.request.kind, 'pass')
  selectedCards.value = []
}

</script>

<template>
  <div class="tabletop guandan">
    <div class="table-head">
      <strong>掼蛋</strong><span>第 {{ state.round_num }} 局</span>
      <b class="gold">级牌 {{ rankName(state.level_rank) }}</b>
      <span v-for="(lv, team) in state.level" :key="team">{{ team }}队 {{ rankName(lv) }}</span>
    </div>
    <div class="arena">
      <div v-for="player in seats" :key="player.idx" class="seat"
           :class="[seatPosition(player.idx), { active: player.idx === state.current_idx, ally: player.team === myPlayer?.team }]">
        <span v-if="player.hand_count" class="backs" aria-hidden="true"><i v-for="back in Math.min(3, player.hand_count)" :key="back"></i></span>
        <strong class="seat-name" :title="player.name">{{ player.name }}</strong>
        <small class="seat-count">
          <span>{{ player.team === myPlayer?.team ? '队友' : player.team + '队' }}</span>
          <span>{{ player.hand_count }}张</span>
        </small>
        <b v-if="state.phase === 'play' && state.finish_order?.includes(player.idx)" class="gold">第 {{ state.finish_order.indexOf(player.idx) + 1 }} 名</b>
        <b v-else-if="state.phase === 'play' && state.player_last_action?.[player.idx]?.type === 'pass'">不出</b>
      </div>
      <div class="trick">
        <template v-if="state.phase === 'play' && state.last_play">
          <small class="seat-name">{{ state.players?.[state.last_player_idx]?.name }} 打出</small>
          <PlayingHand compact :cards="state.last_play.cards" :key="state.last_play.cards.map(card => card.uid).join(',')"
            class="played" :class="`from-${seatPosition(state.last_player_idx)}`" />
          <b class="gold">{{ handNames[state.last_play.hand_type] || state.last_play.hand_type.replace('bomb_', '炸弹 × ') }}</b>
        </template>
        <template v-else>
          <div class="mark" aria-hidden="true">♠ ♥ ♦ ♣</div>
          <strong>{{ { play: '自由出牌', tribute: '进还贡', upgrade: '升级' }[state.phase] }}</strong>
        </template>
      </div>
    </div>
    <div v-if="myPlayer?.hand" class="my-hand">
      <div class="rack-head">
        <span>我 · {{ myPlayer.team }}队 · {{ myPlayer.hand.length }} 张</span>
        <strong v-if="req?.kind === 'play'" class="gold">轮到你出牌</strong>
        <strong v-else-if="tribute" class="gold">{{ req.kind === 'tribute_give' ? '进贡给' : '还贡给' }} {{ req.data.to }}</strong>
        <span v-else-if="state.finish_order?.includes(store.myIdx) && state.phase === 'play'">第 {{ state.finish_order.indexOf(store.myIdx) + 1 }} 名</span>
      </div>
      <PlayingHand :key="state.round_num" motion="deal" :cards="myPlayer.hand" :selected="selectedCards" :playable="tribute || req?.kind === 'play'"
        :allowed="tribute ? req.data.allowed_uids : undefined" @pick="toggleCard" />
    </div>

    <!-- 出牌操作 -->
    <div v-if="req && req.kind === 'play'" class="request">
      <div class="actions">
        <button class="btn-outline" @click="pass()" v-if="!req.data.is_free">不出</button>
        <button class="btn-outline" @click="showHint" :disabled="!hints.length">提示</button>
        <button class="btn-outline" @click="selectedCards = []" :disabled="!selectedCards.length">清空</button>
        <button class="primary" @click="playCards()" :disabled="!selectedCards.length">出牌 ({{ selectedCards.length }})</button>
      </div>
    </div>

    <!-- 进贡操作 -->
    <div v-if="tribute" class="request actions">
      <button class="primary" :disabled="!selectedCards.length" @click="store.respond(req.kind, selectedCards[0])">确认</button>
    </div>

    <!-- 游戏结束 -->
    <div v-if="state.game_over" class="result">
      <h3>{{ state.winner_team }} 队获胜！</h3>
    </div>
  </div>
</template>

<style scoped>
.seat-count { display: flex; flex-wrap: wrap; column-gap: .5rem; justify-content: center; white-space: nowrap; }
.arena { position: relative; isolation: isolate; display: grid; grid-template-columns: 18% minmax(0, 1fr) 18%; grid-template-areas: '. north .' 'west middle east' '. south .'; align-items: center; padding: .75rem 0 1.5rem; }
.arena::before { content: ''; position: absolute; inset: 16% 8% 0; border: 1px solid #faf0b84d; border-radius: 50%; box-shadow: inset 0 0 0 5px #05292440, inset 0 0 0 6px #faf0b82b; z-index: -1; }
.north { grid-area: north; }
.east { grid-area: east; }
.west { grid-area: west; }
.south { grid-area: south; }
.ally { --back: #14469e; }
.from-west { --flight: translateX(-44px) rotate(-7deg); }
.from-east { --flight: translateX(44px) rotate(7deg); }
.from-north { --flight: translateY(-42px) rotate(-4deg); }
.from-south { --flight: translateY(42px) rotate(4deg); }
@media (prefers-reduced-motion: no-preference) {
  .played { animation: play-hand .28s cubic-bezier(.2,.75,.25,1); }
  @keyframes play-hand {
    from { opacity: 0; transform: var(--flight) scale(.8); }
    72% { opacity: 1; transform: scale(1.04); }
  }
}
.trick { grid-area: middle; min-height: 152px; display: flex; flex-direction: column; justify-content: center; align-items: center; gap: .25rem; min-width: 0; }
.mark { font: bold 2rem Georgia,serif; color: #ddebb788; }
@media (max-width: 640px) {
  .arena { grid-template-columns: 22% minmax(0,1fr) 22%; padding-block: .25rem .65rem; }
  .arena::before { inset: 18% 5% 0; }
  .trick { min-height: 118px; font-size: .83rem; }
  .mark { font-size: 1.35rem; }
}
</style>
