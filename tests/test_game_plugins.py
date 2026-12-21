"""Plugin contracts using real adapters, without HTTP services or GUI dependencies."""
from __future__ import annotations

import importlib
import ast
import json
import os
from pathlib import Path
import random
import subprocess
import sys
import threading
import unittest

from framework.games import get_game_class, list_games
from framework.net_bridge import GameStopped


class RecordingBridge:
    def __init__(self, barrier=None):
        self.asks = []
        self.logs = []
        self.results = []
        self.barrier = barrier

    def ask(self, player_idx, kind, data):
        self.asks.append((player_idx, kind, threading.current_thread().name))
        if self.barrier is not None:
            self.barrier.wait(timeout=5)
        if kind == "bid":
            return 0
        if kind == "explore_or_return":
            return False
        return None

    def log(self, text, style="normal"):
        self.logs.append((text, style))

    def broadcast_state(self):
        pass

    def broadcast_game_over(self, result):
        self.results.append(result)


class StoppingBridge(RecordingBridge):
    def __init__(self, callback):
        super().__init__()
        self.callback = callback

    def check_stop(self, callback):
        if self.callback == callback:
            raise GameStopped()

    def ask(self, player_idx, kind, data):
        self.check_stop("ask")
        return super().ask(player_idx, kind, data)

    def log(self, text, style="normal"):
        self.check_stop("log")
        super().log(text, style)

    def broadcast_state(self):
        self.check_stop("state")

    def broadcast_game_over(self, result):
        self.check_stop("over")
        super().broadcast_game_over(result)


class GamePluginTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.classes = {info["id"]: get_game_class(info["id"]) for info in list_games()}

    def make_game(self, game_id, name="P", bridge=None):
        game = self.classes[game_id]()
        game.bridge = bridge if bridge is not None else RecordingBridge()
        names = [f"{name}{idx}" for idx in range(game.MIN_PLAYERS)]
        game.setup(names, [True] * len(names))
        return game

    def test_import_orders_leave_paths_and_generic_modules_untouched(self):
        script = """
import sys, types
from framework.games import get_game_class
names = ('online', 'constants', 'game', 'player', 'ai', 'ui', 'card', 'rules', 'logger')
sentinels = {name: types.ModuleType(name) for name in names}
sys.modules.update(sentinels)
paths = list(sys.path)
for game_id in sys.argv[1:]:
    cls = get_game_class(game_id)
    assert cls.__module__ == f'boardgame_{game_id}.online.adapter'
    assert get_game_class(game_id) is cls
assert sys.path == paths
assert all(sys.modules[name] is sentinel for name, sentinel in sentinels.items())
"""
        ids = list(self.classes)
        for order in (ids, ids[::-1]):
            with self.subTest(order=order):
                result = subprocess.run(
                    [sys.executable, "-B", "-c", script, *order],
                    cwd=Path(__file__).resolve().parents[1],
                    env={**os.environ, "PYTHONDONTWRITEBYTECODE": "1"},
                    capture_output=True, text=True, timeout=15,
                )
                self.assertEqual(result.returncode, 0, result.stderr)

    def test_late_manila_imports_after_all_games_loaded(self):
        game = self.make_game("manila")
        self.assertIsNone(game._shim.ask_buy_stock("P0", game._game.market, 30))
        self.assertIsNone(game._shim.ask_deploy_position(
            "P0", game._game.ships, game._game.board,
            game._game.active_goods, 3,
        ))
        self.assertEqual([ask[1] for ask in game.bridge.asks], ["buy_stock", "deploy"])

    def test_manila_placement_navigation_and_pirate_destination(self):
        game = self.make_game('manila')
        engine = game._game
        goods = list(engine.ships)[:3]
        engine.active_goods = goods
        game.bridge.ask = lambda *args: {good.value: 1 for good in goods}
        self.assertEqual(sum(game._shim.ask_ship_placement('P0', goods, 3).values()), 9)
        game.bridge.ask = lambda *args: [{'good': goods[0].value, 'step': -2}]
        self.assertEqual(game._shim.ask_navigator_moves('P0', goods, 1, engine.ships), [])
        self.assertEqual(game._shim.ask_navigator_moves('P0', goods, 2, engine.ships), [(goods[0], -2)])
        engine.random.randint = lambda *args: 1
        for good in goods:
            engine.ships[good].position = 12
        engine.board.pirate_slots[0].worker = engine.players[0]
        game.bridge.ask = lambda idx, kind, data: goods[0].value if kind == 'pirate_board' else 0
        engine._roll_and_move(2)
        self.assertEqual(game.get_state()['last_roll'], {
            'round': engine.round_num, 'step': 2, 'dice': {good.value: 1 for good in goods},
        })
        self.assertTrue(engine.ships[goods[0]].hijacked)
        self.assertEqual(engine.ships[goods[1]].docked_at.name, 'PORT')
        engine._roll_and_move(3)
        self.assertEqual(game.get_state()['last_roll']['dice'], {})
        self.assertEqual(engine.ships[goods[0]].docked_at.name, 'SHIPYARD')
        positions = [engine.ships[good].position for good in goods[:2]]
        engine._end_round()
        view = game.get_state()
        voyage = [view['last_voyage'][good.value] for good in goods[:2]]
        self.assertEqual([ship['docked_at'] for ship in voyage], ['SHIPYARD', 'PORT'])
        self.assertEqual([ship['position'] for ship in voyage], positions)
        self.assertTrue(voyage[0]['hijacked'])
        self.assertEqual(view['ships'][goods[0].value]['position'], 0)
        engine.ships[goods[0]].position = 12
        engine.random.randint = lambda *args: 6
        engine._roll_and_move(1)
        self.assertEqual(game.get_state()['last_roll']['dice'][goods[0].value], 6)
        self.assertEqual(engine.ships[goods[0]].position, 13)

    def test_rally_stack_prediction_and_wind(self):
        game = self.make_game('camel_rally')
        race = game._game
        race.track = {1: ['赤霞', '碧泉', '金穗'], 3: ['蓝靛']}
        self.assertEqual(race.move('碧泉', 2), ['碧泉', '金穗'])
        self.assertEqual(race.order(), ['金穗', '碧泉', '蓝靛', '赤霞'])
        race.predict(0, {'camel': '碧泉', 'wind': True})
        self.assertIsNone(game.get_state()['my_pick'])
        self.assertIsNone(game.get_state_for_player(1)['my_pick'])
        self.assertTrue(game.get_state_for_player(0)['my_pick']['wind'])
        race.predict(1, {'camel': '碧泉', 'wind': True})
        race.race()
        self.assertEqual(sum(move['wind'] for move in race.history[0]['moves']), 1)
        race.predict(0, {'camel': '赤霞', 'wind': True})
        self.assertFalse(race.picks[0]['wind'])

    def test_word_tiles_private_views_and_complete_cover(self):
        game = self.make_game('word_mahjong')
        table = game._game
        table.deal()
        self.assertEqual(len(table.deck), 84)
        for seat in (None, -1, 0, 1, 4):
            for player in game.get_state_for_player(seat)['players']:
                self.assertEqual('hand' in player, seat == player['idx'])
                self.assertEqual(player['count'], 13)
        table.hands[0] = list('春风春风山水')
        self.assertIsNone(table.selection(0, [0, 0], False))
        self.assertIsNone(table.selection(0, [-1, 1], False))
        self.assertTrue(table.finish(0))
        table.hands[1] = list('山')
        table.hands[2] = list('水日月')
        table.drop(1, 0)
        self.assertFalse(game._try_group(2, [1, 2], True))
        self.assertTrue(game._try_group(2, [-1, 0], True))
        self.assertFalse(table.split(2, 0))
        self.assertFalse(table.discards[1])
        self.assertFalse(game._try_group(2, [1, 0]))
        self.assertTrue(game._try_group(2, [0, 1]))
        self.assertTrue(table.split(2, 1))

    def test_word_consensus_is_unanimous_and_room_local(self):
        game = self.make_game('word_mahjong')
        game._game.finished = [2]
        voters = []
        game.bridge.ask = lambda seat, kind, data: voters.append(seat) is None
        self.assertTrue(game._approve(0, '星风'))
        self.assertEqual(voters, [1, 3])
        game.bridge.ask = lambda *args: False
        self.assertTrue(game._approve(0, '星风'))
        self.assertFalse(game._approve(0, '风星'))
        self.assertNotIn('星风', self.make_game('word_mahjong')._game.accepted)

    def test_word_ai_proposal_needs_human_approval(self):
        game = self.make_game('word_mahjong')
        game.humans = [False, True, False, False]
        game._game.hands[0] = list('春风雨')
        game._turn(0, False)
        self.assertEqual(len(game.bridge.asks), 1)
        self.assertEqual(game.bridge.asks[0][:2], (1, 'word_vote'))
        self.assertEqual(len(game._game.rejected), 1)
        self.assertFalse(game._game.groups[0] and len(game._game.groups[0][0]['word']) == 3)
        self.assertIsNone(game._game.proposal(0))

    def test_avalon_roles_use_the_engine_enum_and_spectators_are_public(self):
        game = self.make_game("avalon")
        for idx, player in enumerate(game._engine.players):
            view = game.get_state_for_player(idx)
            self.assertEqual(view["my_role"], player.role.value)
            self.assertEqual(view["my_alignment"], player.alignment.value)
            self.assertTrue(view["role_desc"])
        public = game.get_state()
        for idx in (-1, -2, len(game._engine.players), None):
            with self.subTest(viewer=idx):
                self.assertEqual(game.get_state_for_player(idx), public)
                self.assertNotIn("my_role", game.get_state_for_player(idx))
        self.assertTrue(all(player["role"] is None for player in public["players"]))

    def test_avalon_only_evil_can_fail_and_five_rejections_end_once(self):
        game = self.make_game('avalon')
        engine = game._engine
        good = [player.idx for player in engine.players if player.is_good]
        self.assertEqual(engine._mission_phase(good), (True, 0))
        game.run()
        self.assertEqual(len(game.bridge.results), 1)
        self.assertEqual(engine.winner, 'evil')
        self.assertEqual(len(engine.vote_history), 5)
        self.assertEqual(engine.round_idx, 0)

    def test_incan_round_discards_unseen_artifacts_and_returns_on_empty_deck(self):
        game = self.make_game('incan_gold')
        engine = game._game
        engine.remaining_cards = []
        engine._play_round(1)
        self.assertEqual(engine.remaining_cards, [])
        decisions = iter([True] * len(engine.players))
        game.bridge.ask = lambda *args: next(decisions)
        engine._play_round(2)
        self.assertFalse(engine._active_explorers())
        self.assertTrue(all(not player.artifacts for player in engine.players))

    def test_guandan_level_sequences_and_wild_jokers(self):
        engine = self.make_game('guandan').game
        cards = importlib.import_module('boardgame_guandan.card')
        rules = importlib.import_module('boardgame_guandan.rules')
        engine.finish_order = [1, 3, 0, 2]
        engine._upgrade_phase()
        engine.prev_finish_order = engine.finish_order
        self.assertEqual(engine.level_rank, 5)
        wild = cards.Card(5, cards.Suit.HEARTS, 100)
        joker = cards.Card(16, None, 101)
        self.assertIsNone(rules.classify_hand([wild, joker], 5))
        self.assertTrue(all(play.num_cards == 1 for play in rules.find_valid_plays([wild, joker], None, 5)))
        hand = [cards.Card(rank, cards.Suit.SPADES, rank) for rank in (14, 2, 3, 4, 5, 6)]
        low = rules.classify_hand(hand[:5], 5)
        high = rules.classify_hand(hand[1:], 5)
        self.assertTrue(rules.can_beat(high, low, 5))

    def test_guandan_tribute_enforces_highest_non_wild_and_return_limit(self):
        game = self.make_game('guandan')
        cards = importlib.import_module('boardgame_guandan.card')
        giver, receiver = game.game.players[:2]
        giver.hand = [cards.Card(2, cards.Suit.HEARTS, 0), cards.Card(13, cards.Suit.CLUBS, 1)]
        receiver.hand = [cards.Card(14, cards.Suit.CLUBS, 2), cards.Card(10, cards.Suit.CLUBS, 3)]
        game.bridge.ask = lambda idx, kind, data: 0 if idx == 0 else 2
        game.game._do_tribute(0, 1)
        self.assertEqual({card.uid for card in giver.hand}, {0, 3})
        self.assertEqual({card.uid for card in receiver.hand}, {1, 2})

    def test_every_plugin_has_json_serializable_waiting_and_player_views(self):
        for game_id, cls in self.classes.items():
            with self.subTest(game=game_id):
                waiting = cls()
                json.dumps(waiting.get_state_for_player(-1))
                game = self.make_game(game_id)
                for idx in (-1, 0, game.MIN_PLAYERS - 1, game.MIN_PLAYERS):
                    json.dumps(game.get_state_for_player(idx))

    def test_card_games_filter_hands_at_serialization(self):
        for game_id in ("guandan", "transcard"):
            with self.subTest(game=game_id):
                game = self.make_game(game_id)
                if game_id == "guandan":
                    game.game.deal()
                public = game.get_state()
                self.assertTrue(all("hand" not in p for p in public["players"]))
                for idx in range(game.MIN_PLAYERS):
                    view = game.get_state_for_player(idx)
                    for player in view["players"]:
                        self.assertEqual("hand" in player, player["idx"] == idx)
                for idx in (-1, -2, game.MIN_PLAYERS, None):
                    view = game.get_state_for_player(idx)
                    self.assertTrue(all("hand" not in p for p in view["players"]))
                serializer = importlib.import_module(f"boardgame_{game_id}.online.state")
                engine = game.game if game_id == "guandan" else game._game
                serialize = serializer.serialize if game_id == "guandan" else serializer.serialize_state
                self.assertTrue(all("hand" not in p for p in serialize(engine)["players"]))

    def test_two_rooms_interleave_real_engine_phases_without_cross_routing(self):
        for game_id in ("manila", "incan_gold"):
            with self.subTest(game=game_id):
                barrier = threading.Barrier(2)
                a = self.make_game(game_id, "A", RecordingBridge(barrier))
                b = self.make_game(game_id, "B", RecordingBridge(barrier))
                errors = []

                def run_phases(game):
                    try:
                        for round_num in (1, 2):
                            if game_id == "manila":
                                game._game._bid_harbor_master()
                            else:
                                game._game._play_round(round_num)
                    except BaseException as exc:
                        errors.append(exc)

                threads = [
                    threading.Thread(target=run_phases, args=(game,), name=name, daemon=True)
                    for game, name in ((a, "room-A"), (b, "room-B"))
                ]
                for thread in threads:
                    thread.start()
                for thread in threads:
                    thread.join(timeout=10)
                self.assertFalse(any(thread.is_alive() for thread in threads))
                self.assertEqual(errors, [])
                for game, owner in ((a, "room-A"), (b, "room-B")):
                    self.assertEqual(len(game.bridge.asks), 6)
                    self.assertEqual([ask[0] for ask in game.bridge.asks], [0, 1, 2] * 2)
                    self.assertEqual({ask[2] for ask in game.bridge.asks}, {owner})
                self.assertIsNot(a._game.ui, b._game.ui)
                a.on_player_disconnected(1)
                self.assertFalse(a._players[1].is_human)
                self.assertTrue(b._players[1].is_human)

    def test_online_execution_does_not_change_stdout_or_global_random(self):
        for game_id in ("manila", "incan_gold", "transcard"):
            with self.subTest(game=game_id):
                stdout = sys.stdout
                state = random.getstate()
                game = self.make_game(game_id)
                if game_id == "manila":
                    game._game.market.is_game_over = lambda: True
                    self.assertIs(game._game.market.random, game._game.random)
                elif game_id == "transcard":
                    game._game.game_over = True
                    self.assertIs(game._game.deck.random, game._game.random)
                game.run()
                self.assertIs(sys.stdout, stdout)
                self.assertEqual(random.getstate(), state)
                self.assertTrue(game.bridge.results)

    def test_manila_ai_and_deal_share_an_instance_random_source(self):
        game = self.classes["manila"]()
        game.bridge = RecordingBridge()
        game.setup(["A0", "A1", "A2"], [False] * 3)
        self.assertTrue(all(player.random is game._game.random for player in game._players))
        game.on_player_disconnected(0)
        self.assertIs(game._players[0].random, game._game.random)

    def test_injected_shims_cover_the_engine_ui_surface(self):
        for game_id in ("manila", "incan_gold"):
            with self.subTest(game=game_id):
                game = self.make_game(game_id)
                module = importlib.import_module(f"boardgame_{game_id}.game")
                tree = ast.parse(Path(module.__file__).read_text(encoding="utf-8"))
                methods = {
                    node.attr for node in ast.walk(tree)
                    if isinstance(node, ast.Attribute)
                    and isinstance(node.value, ast.Attribute)
                    and node.value.attr == "ui"
                    and isinstance(node.value.value, ast.Name)
                    and node.value.value.id == "self"
                }
                self.assertTrue(methods)
                self.assertTrue(all(callable(getattr(game._game.ui, name)) for name in methods))

    def test_full_ai_games_finish_without_changing_global_random(self):
        state = random.getstate()
        for game_id in ("manila", "incan_gold", "transcard", "word_mahjong", "camel_rally"):
            with self.subTest(game=game_id):
                game = self.classes[game_id]()
                game.bridge = RecordingBridge()
                if game_id == "manila":
                    game._random.seed(1234)
                game.setup(
                    [f"AI{idx}" for idx in range(game.MIN_PLAYERS)],
                    [False] * game.MIN_PLAYERS,
                )
                game._game.random.seed(1234)
                game.run()
                self.assertEqual(len(game.bridge.results), 1)
                if game_id in ('word_mahjong', 'camel_rally'):
                    self.assertEqual(len(game.bridge.results[0]['rankings']), game.MIN_PLAYERS)
                    json.dumps(game.get_state())
                self.assertEqual(random.getstate(), state)

    def test_game_stopped_propagates_through_real_adapter_callbacks(self):
        for game_id in self.classes:
            for callback in ("ask", "log", "state", "over"):
                with self.subTest(game=game_id, callback=callback):
                    game = self.make_game(game_id, bridge=StoppingBridge(callback))
                    action = game.run
                    if callback == "ask":
                        if game_id == "manila":
                            action = game._game._bid_harbor_master
                        elif game_id == "incan_gold":
                            action = game._game._collect_decisions
                        elif game_id == "avalon":
                            action = game._engine._night_phase
                        elif game_id == "guandan":
                            action = lambda: game.game.bridge.ask_play(0, [], None, [])
                    elif callback == "over":
                        if game_id == "manila":
                            game._game.market.is_game_over = lambda: True
                        elif game_id == "transcard":
                            game._game.game_over = True
                        elif game_id == "avalon":
                            action = lambda: game._engine._end_evil_wins("stop test")
                        elif game_id == "guandan":
                            game.game.game_over = True
                            game.game.winner_team = game.game.players[0].team
                    with self.assertRaises(GameStopped):
                        action()

    def test_existing_cli_entry_modules_still_import(self):
        root = Path(__file__).resolve().parents[2]
        repositories = {
            "manila": ("Manila", "MANILA_PATH"),
            "avalon": ("Avalon", "AVALON_PATH"),
            "incan_gold": ("IncanGold", "INCANGOLD_PATH"),
            "transcard": ("TransCard", "TRANSCARD_PATH"),
            "guandan": ("GuanDan", "GUANDAN_PATH"),
        }
        for game_id, (repository, variable) in repositories.items():
            with self.subTest(game=game_id):
                result = subprocess.run(
                    [sys.executable, "-B", "-c", "import main; assert callable(main.main)"],
                    cwd=os.environ.get(variable, str(root / repository)),
                    env={**os.environ, "PYTHONDONTWRITEBYTECODE": "1"},
                    capture_output=True, text=True, timeout=15,
                )
                self.assertEqual(result.returncode, 0, result.stderr)


if __name__ == "__main__":
    unittest.main()
