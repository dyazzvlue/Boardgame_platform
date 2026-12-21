<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'

const props = defineProps({
  cards: { type: Array, required: true },
  selected: { type: Array, default: () => [] },
  playable: Boolean,
  allowed: Array,
  compact: Boolean,
  motion: String,
})
defineEmits(['pick'])

const rack = ref(null)
const width = ref(0)
const observer = new ResizeObserver(([entry]) => {
  if (entry.contentRect.width) width.value = entry.contentRect.width
})
onMounted(() => {
  width.value = rack.value.clientWidth
  observer.observe(rack.value)
  reveal(props.cards)
})
onBeforeUnmount(() => observer.disconnect())

watch(() => props.cards, reveal, { flush: 'post' })
async function reveal(cards, previous = []) {
  if (!props.motion || matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const known = new Set(previous.map(card => card.uid))
  if (cards.every(card => known.has(card.uid))) return
  await nextTick()
  if (!rack.value || props.cards !== cards) return
  const flip = props.motion === 'flip'
  let order = 0
  rack.value.querySelectorAll('.paper').forEach((face, index) => {
    if (known.has(cards[index].uid)) return
    face.animate([
      { opacity: 0, transform: flip ? 'perspective(400px) translateY(-38px) rotateY(-90deg)' : 'translate(-22px,-32px) rotate(-12deg)' },
      { opacity: 1, transform: 'translateY(0)' },
    ], { duration: flip ? 320 : 210, delay: Math.min(order++ * (flip ? 38 : 12), 300), fill: 'backwards', easing: 'cubic-bezier(.18,.74,.24,1)' })
  })
}

const layout = computed(() => {
  const narrow = width.value < 550
  const size = props.compact ? (narrow ? 41 : 56) : (narrow ? 48 : 76)
  const minStep = props.compact ? 24 : (narrow ? 30 : 38)
  const capacity = Math.max(1, Math.floor((width.value - size) / minStep) + 1)
  const count = props.cards.length
  const perRow = Math.ceil(count / Math.max(1, Math.ceil(count / capacity)))
  const step = Math.min(size + 5, Math.floor((width.value - size) / Math.max(1, perRow - 1)))
  const rows = []
  for (let start = 0; start < count; start += perRow) rows.push(props.cards.slice(start, start + perRow))
  return { rows, style: { '--face': `${size}px`, '--spacing': `${Math.max(0, step)}px` } }
})

const suits = { spades: '♠', hearts: '♥', clubs: '♣', diamonds: '♦' }
const ranks = { 1: 'A', 11: 'J', 12: 'Q', 13: 'K', 14: 'A' }
function suit(card) { return suits[card.suit] || card.suit }
function red(card) { return card.is_joker ? card.display === '大王' || card.name === 'JokerR' : ['♥', '♦'].includes(suit(card)) }
function label(card) { return card.is_joker ? (red(card) ? '大王' : '小王') : (card.display || card.name) }
</script>

<template>
  <div ref="rack" class="playing-hand" :class="{ compact }" :style="layout.style">
    <div v-for="(row, index) in layout.rows" :key="index" class="hand-row">
      <component :is="playable ? 'button' : 'span'" v-for="card in row" :key="card.uid"
        class="card-tile" :class="{ red: red(card), wild: card.is_wild, effect: card.is_effect }"
        :aria-label="label(card)" :aria-pressed="playable ? selected.includes(card.uid) : undefined"
        :disabled="playable && allowed && !allowed.includes(card.uid)" @click="playable && $emit('pick', card.uid)">
        <span class="paper" aria-hidden="true">
          <span v-if="card.is_joker" class="corner joker">{{ label(card) }}</span>
          <span v-else class="corner">{{ ranks[card.rank] || card.rank }}<b>{{ suit(card) }}</b></span>
          <span class="pip">{{ card.is_joker ? '★' : suit(card) }}</span>
          <span v-if="card.is_wild" class="special">配</span>
          <span v-else-if="card.is_effect" class="special">效</span>
        </span>
      </component>
    </div>
  </div>
</template>

<style scoped>
.playing-hand { min-width: 0; width: 100%; padding-block: 12px 2px; user-select: none; }
.hand-row { display: flex; justify-content: center; isolation: isolate; }
.hand-row + .hand-row { margin-top: 13px; }
.card-tile { flex: none; display: block; position: relative; width: var(--spacing); height: calc(var(--face) * 1.34); padding: 0; border: 0; background: none; color: #172539; font-family: Georgia, 'Noto Serif SC', serif; }
.card-tile:last-child { width: var(--face); }
.paper { position: absolute; inset: 0 auto 0 0; width: var(--face); background: linear-gradient(135deg,#fffef9 35%,#f2eedf); border-radius: 6px; border: 1px solid #bfb9a7; box-shadow: -1px 2px 5px #08151063, inset 0 0 0 1px white; pointer-events: none; transition: transform .16s ease, box-shadow .16s ease; overflow: hidden; }
.red { color: #bd253f; }
.corner { position: absolute; left: 3px; top: 4px; display: grid; justify-items: center; min-width: 1em; font-size: 1.25rem; font-weight: 700; line-height: 1.02; }
.corner b { font-size: 1.05em; }
.joker { writing-mode: vertical-rl; font-size: 1rem; line-height: 1.25; }
.pip { position: absolute; bottom: 3%; right: 8%; font-size: calc(var(--face) * .62); line-height: 1; }
.special { position: absolute; bottom: 3px; left: 3px; border-radius: 3px; font: 700 11px/16px sans-serif; padding: 0 2px; background: #714483; color: white; }
.wild .paper { background: linear-gradient(140deg,#fff7cc,#ffd075); border-color: #f0ac35; }
.wild .special { background: #a12829; }
.compact { padding-top: 2px; }
.compact .corner { font-size: 1rem; left: 2px; }
.compact .pip { font-size: 1.35rem; }
.compact .special { display: none; }
.card-tile:disabled .paper { filter: grayscale(.9); }
button[aria-pressed=true] .paper { transform: translateY(-10px); box-shadow: inset 0 0 0 3px #f5a824, 0 4px 7px #0006; background: #fff0b5; }
button.card-tile:focus-visible { z-index: 1; }
@media (hover: hover) { button.card-tile:enabled[aria-pressed=false]:hover .paper { transform: translateY(-4px); } }
@media (max-width: 640px) { .corner { font-size: 1.12rem; } .pip { font-size: 1.5rem; } }
@media (prefers-reduced-motion: reduce) { .paper { transition: none; } }
</style>