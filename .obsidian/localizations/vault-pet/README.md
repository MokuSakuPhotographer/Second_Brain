# Vault Pet 日本語化

Second Brain の Vault Pet 2.12.0 に、既存の言語切り替えで選べる「日本語」を追加しました。おうちとObsidianの設定画面、メニュー、コマンドパレット、通知、吹き出しに対応します。Obsidianのコミュニティプラグイン検索画面は配信元の紹介文を表示します。

## アップデート後に再適用する

Vault Petを更新した後、Obsidianを完全に終了するかVault Petを一時的に無効にします。PowerShellで次のコマンドを実行します。Node.js 22以降を使用します。

```powershell
node 'D:\Second Brain\.obsidian\localizations\vault-pet\apply.cjs' --check
node 'D:\Second Brain\.obsidian\localizations\vault-pet\apply.cjs'
```

1行目は構文と翻訳の互換性を検査します。2行目は更新後のファイルを `backups` に退避してから日本語化を適用します。新規または変更された原文は英語で表示される場合があります。互換性のない構造の変更を検出した場合は適用を中止します。公式版に日本語が追加された場合は、その言語設定を使用してください。

Vault Petを有効にし、必要に応じてObsidianの「設定 → Vault Pet → 言語」で「日本語」を選びます。コマンド名が以前の言語で表示される場合は、Vault Petを一度無効にしてから有効にします。

## 元の表示に戻す

表示言語だけを英語に戻す場合は、Vault Petの言語設定で「English」を選びます。

日本語化の変更も取り除く場合は、「English」を選んでからObsidianを終了し、適用直前に作成された同じバージョンのバックアップから `main.js` と `manifest.json` を `.obsidian/plugins/vault-pet` にコピーします。現在の進行状況や設定を維持する場合は、現在の `data.json` を使います。

## ファイル

- `ja-ui.tsv` は表示文字列の辞書です。
- `ja-lines.json` は吹き出しの辞書です。
- `backups/2.12.0-original` は作業開始前の全4ファイルです。再適用時の原文の照合にも使用します。
- `backups` はGitの追跡対象外です。
