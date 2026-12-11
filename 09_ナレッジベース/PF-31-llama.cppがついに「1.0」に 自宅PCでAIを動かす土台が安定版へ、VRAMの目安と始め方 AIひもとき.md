---
tags:
  - '技術/AI'
  - '技術/ソフトウェア'
  - 'personal-intelligence-feed'
source:
  - "https://ai-himotoki.com/llama-cpp%e3%81%8c%e3%81%a4%e3%81%84%e3%81%ab%e3%80%8c1-0%e3%80%8d%e3%81%ab%e3%80%80%e8%87%aa%e5%ae%85pc%e3%81%a7ai%e3%82%92%e5%8b%95%e3%81%8b%e3%81%99%e5%9c%9f%e5%8f%b0%e3%81%8c%e5%ae%89%e5%ae%9a/"
created: 2026-12-10
updated:
aliases:
  - 'llama.cpp 1.0'
関連:
  - "[[シエル OllamaメインPC移行・brain分割・音声認識 統合実装計画]]"
sort_yomi: 'らましーぷらすぷらすがついにいってんぜろに'
status: review
---

# llama.cppがついに「1.0」に　自宅PCでAIを動かす土台が安定版へ、VRAMの目安と始め方 | AIひもとき

- カテゴリ: ai / 重要度: S / 関連性: 96
- 信頼性: 信頼できる専門メディア
- 元記事: https://ai-himotoki.com/llama-cpp%e3%81%8c%e3%81%a4%e3%81%84%e3%81%ab%e3%80%8c1-0%e3%80%8d%e3%81%ab%e3%80%80%e8%87%aa%e5%ae%85pc%e3%81%a7ai%e3%82%92%e5%8b%95%e3%81%8b%e3%81%99%e5%9c%9f%e5%8f%b0%e3%81%8c%e5%ae%89%e5%ae%9a/
- 情報源: AIひもとき

llama.cppとggmlが2026年11月13日に初の正式版1.0.0となり、セマンティックバージョニングで公開C APIの破壊的変更はメジャーバージョン時のみ行う方針が示された。併せてFP8 KVキャッシュ、MoEモデルの専門家キャッシュ、新モデル対応が追加された。OllamaやLM Studioの土台が安定する節目である。

**重要な理由**: Cielが使うOllamaと、日常的に使うLM Studioはいずれもllama.cpp系の土台に依存するため、API安定化はCielの推論基盤がアップデートで壊れにくくなる直接的な恩恵がある。Qwen系モデル運用の長期安定性にも関わる。
**環境への影響**: RTX 4090のVRAM 24GBではQ4量子化で27B級が約17GB、32B級が約20GBで単体動作の目安となり、70B級は約40GBで収まらない。FP8 KVキャッシュで文脈用メモリがほぼ半減し、MoEの専門家キャッシュにより64GB RAMも併用しやすくなる。
**活用方法**: OllamaとLM Studioがllama.cpp 1.0系を取り込んだ更新を確認してから適用し、Cielではバージョンを固定して移行テストを行う。FP8 KVキャッシュは長い会話や画像説明の連続処理で有効化を試す価値がある。
