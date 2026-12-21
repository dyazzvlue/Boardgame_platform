<script setup>
import { computed } from 'vue'
import { useRoute } from 'vue-router'

const route = useRoute()
const isAdmin = computed(() => route.path.startsWith('/admin'))
const inRoom = computed(() => route.name === 'GameRoom')
</script>

<template>
  <div id="app-root" :class="{ 'admin-layout': isAdmin }">
    <header v-if="!isAdmin && !inRoom" class="site-header">
      <nav class="nav-bar" aria-label="站点导航">
        <router-link to="/" class="logo">Dy's Blog</router-link>
        <div class="nav-links">
          <router-link to="/">博客</router-link>
          <a href="/learn/">学习资料</a>
          <router-link to="/game">游戏大厅</router-link>
        </div>
      </nav>
    </header>
    <main class="main-content" :class="{ 'game-content': route.name === 'GameLobby' || route.name === 'GameRoom' }">
      <router-view />
    </main>
    <footer v-if="!isAdmin && !inRoom" class="site-footer">
      <p>&copy; 2026 Dy's Game Room. All rights reserved.</p>
    </footer>
  </div>
</template>

<style>
.main-content {
  min-height: calc(100vh - 140px);
  max-width: 1200px;
  margin: 0 auto;
  padding: 2rem 1.5rem;
}
.game-content {
  --text-muted: #adb5c4;
  overflow-wrap: anywhere;
  padding-block: 1rem;
}
.game-content button { min-height: 44px; max-width: 100%; touch-action: manipulation; }
.game-content button:disabled { opacity: 0.55; cursor: not-allowed; }
.game-content button:focus-visible { outline: 2px solid var(--accent-hover); outline-offset: 2px; }
.game-content input, .game-content select { min-height: 44px; min-width: 0; font-size: 1rem; }
.game-content .request { animation: none; }
@media (max-width: 640px) {
  .main-content.game-content { padding: 0.75rem max(0.75rem, env(safe-area-inset-right)) 1rem max(0.75rem, env(safe-area-inset-left)); }
  .game-content .card { padding: 0.75rem; min-width: 0; }
  .game-content .phase-bar { gap: 0.4rem 0.75rem; }
  .game-content .request button { padding-inline: 0.7rem; }
}
.site-footer {
  text-align: center;
  padding: 1.5rem;
  color: #666;
  border-top: 1px solid #333;
}
</style>
