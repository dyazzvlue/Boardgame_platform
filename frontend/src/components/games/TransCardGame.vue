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
const actionNames = { draw_deck: '摸牌', draw_player: '抽人', return_draw: '换牌', play_cards: '出牌' }
const comboNames = { same: '同点', single: '单牌', straight: '顺子', flush_straight: '同花顺' }
const canDraw = computed(() => req.value?.kind === 'choose_action' && req.value.data.available.includes('draw_deck'))
const opponents = computed(() => (state.value.players || []).filter(player => player.idx !== store.myIdx))
const scores = computed(() => (state.value.players || []).filter(player => player.scored?.length))
const limit = computed(() => req.value?.data?.n ?? req.value?.data?.limit)
watch(() => req.value?.request_id, () => { selectedCards.value = [] })

function toggleCard(uid) {
  const idx = selectedCards.value.indexOf(uid)
  if (idx >= 0) selectedCards.value.splice(idx, 1)
  else if (limit.value === 1) selectedCards.value = [uid]
  else if (limit.value == null || selectedCards.value.length < limit.value) selectedCards.value.push(uid)
}

function respond(value) {
  store.respond(store.request.kind, value)
  selectedCards.value = []
}
</script>

<template>
  <div class="tabletop transcard">
    <div class="table-head">
      <strong>转牌</strong>
      <span>第 {{ state.turn }} 回合</span>
      <span class="seat-name">{{ store.gameOver ? '已结束' : req ? '轮到你了' : `等待 ${state.players?.[state.current_idx]?.name || ''}` }}</span>
    </div>
    <div class="opponents">
      <div v-for="player in opponents" :key="player.idx" class="seat" :class="{ active: player.idx === state.current_idx }">
        <span v-if="player.hand_size" class="backs" aria-hidden="true"><i v-for="back in Math.min(3, player.hand_size)" :key="back"></i></span>
        <strong class="seat-name" :title="player.name">{{ player.name }}</strong>
        <small>{{ player.hand_size }}张 · <Transition name="score"><b :key="player.total_score" class="gold">{{ player.total_score }}分</b></Transition></small>
      </div>
    </div>
    <div class="piles">
      <div>
        <button :disabled="!canDraw" aria-label="从牌堆摸牌" class="pile" @click="respond('draw_deck')">
          <Transition name="draw">
            <span v-if="state.deck_remaining" class="deck-back" :key="state.deck_remaining"><b>♦</b></span>
          </Transition>
        </button>
        <span>牌堆 {{ state.deck_remaining }}</span>
      </div>
      <div class="compass" aria-hidden="true">✦</div>
      <div>
        <div class="pile">
          <Transition name="discard">
            <span v-if="state.discard_count" class="deck-back discard" :key="state.discard_count"><b>♣</b></span>
          </Transition>
        </div>
        <span>弃牌 {{ state.discard_count }}</span>
      </div>
    </div>
    <div v-if="myPlayer?.hand" v-show="myPlayer.hand.length && (req?.kind !== 'select_cards' || req.data.limit != null)" class="my-hand">
      <div class="rack-head">我的手牌 · {{ myPlayer.hand.length }} 张 <Transition name="score"><b :key="myPlayer.total_score" class="gold">{{ myPlayer.total_score }} 分</b></Transition></div>
      <PlayingHand motion="flip" :cards="myPlayer.hand" />
    </div>

    <!-- 操作请求 -->
    <div v-if="req" class="request">

      <!-- 选择行动类型 -->
      <div v-if="req.kind === 'choose_action'" class="action-panel">
        <div class="actions">
          <button v-for="action in req.data.available" :key="action" :class="{ primary: action === 'play_cards' }" @click="respond(action)">
            {{ actionNames[action] || action }}
          </button>
        </div>
      </div>

      <!-- 选择卡牌 -->
      <div v-else-if="req.kind === 'select_cards'" class="action-panel">
        <h4>{{ req.data?.purpose || '选择卡牌' }}</h4>
        <p v-if="req.data?.n">需要选择 {{ req.data.n }} 张牌</p>
        <PlayingHand :cards="req.data.hand" :motion="req.data.limit != null ? 'flip' : undefined" playable :selected="selectedCards" @pick="toggleCard" />
        <div class="actions">
          <button class="primary" @click="respond(selectedCards)"
                  :disabled="req.data?.n ? selectedCards.length !== req.data.n : !selectedCards.length">
            确认 ({{ selectedCards.length }}{{ req.data?.n ? '/' + req.data.n : '' }})
          </button>
          <button v-if="!req.data?.n" class="btn-outline" @click="respond([])">{{ req.data.limit != null ? '全部放回' : '放弃出牌' }}</button>
        </div>
      </div>

      <!-- 选择目标玩家 -->
      <div v-else-if="req.kind === 'select_player'" class="action-panel">
        <h4>{{ req.data?.prompt || '选择目标玩家' }}</h4>
        <div class="actions">
          <button v-for="c in req.data?.candidates" :key="c.idx" class="opt-btn" @click="respond(c.idx)">
            {{ c.name }} ({{ c.hand_size }} 张)
          </button>
        </div>
      </div>

      <!-- 通用 fallback -->
      <div v-else class="action-panel">
        <h4>{{ req.kind }}</h4>
        <div v-if="req.data?.options" class="actions">
          <button v-for="(opt, i) in req.data.options" :key="i" class="opt-btn" @click="respond(opt.value ?? opt)">
            {{ opt.label || opt }}
          </button>
        </div>
        <div v-else class="actions">
          <button class="btn-primary" @click="respond(selectedCards)" :disabled="!selectedCards.length">确认</button>
          <button class="btn-outline" @click="respond(null)">跳过</button>
        </div>
      </div>
    </div>

    <details v-if="scores.length" class="scorebook">
      <summary>得分牌组 · {{ scores.length }} 人</summary>
      <div v-for="player in scores" :key="player.idx">
        <strong>{{ player.name }} · {{ player.total_score }} 分</strong>
        <div v-for="(group, index) in player.scored" :key="index" class="combo">
          <span>{{ comboNames[group.type] || group.type }} +{{ group.score }}</span>
          <PlayingHand :cards="group.cards" compact />
        </div>
      </div>
    </details>
    <div v-if="store.gameOver" class="result">
      <h3>最终得分</h3>
      <p>{{ store.gameOver.reason }}</p>
      <div class="final-scores">
        <div v-for="player in store.gameOver.rankings" :key="player.rank">
          {{ player.rank }}. <strong>{{ player.name }}</strong>: {{ player.score }} 分
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.transcard { --cloth: #86374c; --edge: #301728; --back: #115368; }
.opponents { display: flex; flex-wrap: wrap; justify-content: space-evenly; gap: .6rem; max-width: 900px; padding-block: 1rem; margin: auto; }
.opponents .seat { flex: 0 1 22%; min-width: min(5rem, 100%); max-width: 9rem; }
.piles { display: flex; justify-content: center; align-items: center; gap: 2rem; margin: 0 auto 1rem; padding: 1.25rem 0; border-block: 1px solid #e9c48052; width: min(100%, 630px); font-size: .87rem; }
.pile { display: block; width: 82px; height: 112px; padding: 0; border: 2px dashed #f4d09873; position: relative; background: #230f202e; border-radius: 5px; margin: 0 auto .6rem; }
.pile .deck-back { display: grid; place-items: center; inset: -2px; box-shadow: 0 3px 0 #988c82, 0 5px 0 #fff3ce, 0 7px 6px #0007; }
.pile .discard { --back: #4b3542; transform: rotate(8deg); }
.pile b { display: grid; place-items: center; width: 65%; aspect-ratio: 1; border-radius: 50%; border: 2px double #efcd8b; font: 2rem Georgia,serif; color: #efcd8b; background: var(--back); }
button.pile:disabled { opacity: 1; cursor: default; }
button.pile:enabled:hover .deck-back { transform: translateY(-3px); }
.gold { display: inline-block; }
@media (prefers-reduced-motion: no-preference) {
  .draw-leave-active { z-index: 1; pointer-events: none; animation: lift .26s ease-in forwards; }
  .discard-enter-active { animation: drop .3s ease-out; }
  .score-enter-active { animation: score .62s ease-out; }
  @keyframes lift { to { transform: translate(24%, -34%) rotate(14deg); opacity: 0; } }
  @keyframes drop { from { transform: translate(-30%, -35%) rotate(-18deg); opacity: 0; } }
  @keyframes score { 40% { color: #fff; text-shadow: 0 0 8px #ffcd54; transform: translateY(-4px) scale(1.18); } }
}
.compass { font-size: 2.25rem; color: #f7d99a; }
.scorebook { margin-top: 1rem; border-top: 1px solid #fff3; }
.scorebook summary { line-height: 44px; cursor: pointer; color: #f7d99a; }
.combo { max-width: 620px; margin: .5rem auto 1rem; font-size: .85rem; }
.action-panel p { font-size: .85rem; }
.final-scores { display: flex; flex-wrap: wrap; gap: 1rem; justify-content: center; margin-top: 0.5rem; }
@media (max-width: 640px) {
  .opponents { padding-block: .65rem; }
  .piles { gap: 1.25rem; padding: .9rem 0; margin-bottom: .6rem; }
  .pile { width: 58px; height: 80px; }
}
</style>
