from ..loader import load_adapter

GAME_CLASS = load_adapter('word_mahjong', 'WordMahjong', 'WORDMAHJONG_PATH', 'WordMahjongGame')