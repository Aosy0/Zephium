<div align="center">
  <h1>Zephium Unbound</h1>

  <p><strong>Zephium の非公式フォーク（macOS / Windows 対応）。</strong></p>

  <p>
    <a href="../../LICENSE"><img src="https://img.shields.io/badge/license-MPL--2.0-blue" alt="ライセンス: MPL-2.0" /></a>
    <img src="https://img.shields.io/badge/platform-macOS%20%7C%20Windows-lightgrey" alt="対応プラットフォーム: macOS と Windows" />
  </p>

  <p>
    <a href="../../README.md">English</a> ·
    <a href="https://github.com/zephium-browser/Zephium">本家 Zephium</a>
  </p>
</div>

> **Zephium Unbound は
> [Zephium](https://github.com/zephium-browser/Zephium) の非公式フォークであり、本家
> Zephium プロジェクトとは提携・承認・メンテナンス関係にありません。「Zephium
> Unbound」はこのフォークの仮称です。**

Zephium Unbound は、Zephium のネイティブ Rust ブラウザコアと Tauri / Svelte
インターフェースを土台にしたフォークです。本家と同じく macOS では WebKit、Windows
では WebView2 を使い、Linux には対応していません。この README はフォーク独自の内容を
まとめたものです。ブラウザ本体の詳しい機能やドキュメントは
[本家 Zephium のリポジトリ](https://github.com/zephium-browser/Zephium)を参照してください。

## 本家からの変更点

- **Windows 版は別プロダクトとして扱われます。** Windows ビルドは
  **Zephium Unbound** として独自のプロファイルでインストールされます。このフォークの
  署名済みリリースフィードを組み込んだビルドはそのフィードから更新し、本家のフィードは
  使いません。フィード未設定のビルドは自己更新しません。
- **タブの上限が大幅に増えました。** 1 つのセッションに保存できる項目は 1,024 から
  16,384 に増えました。
- **タブ切替が軽くなりました。** タブを切り替えるときはアクティブなタブだけを投影し、
  表示中の行だけを描画するため、セッション全体を作り直しません。
- **拡張機能を多く動かせます。** Windows で同時に動かせる拡張機能は 8 個から 64 個に
  増え、インストールした拡張機能をすべて動かせます。
- **タブ一覧のスクロールバーは自前で描画します。** つまみを最小 40 ピクセルに保ち、
  ホバーで現れ、ドラッグ・ホイール・つまみ外のクリックを受け付けます。
- **アドレス欄はページの上に置けます。** 右端に最小化・最大化・閉じるボタンがあり、
  タイトルバーが出たときにページを押し下げるかも選べます。
- **選択テキストから検索できます。** Windows のページメニューの
  **「Googleで検索」** で、選択したテキストの Google 検索結果を新しいタブで開き、
  そのタブにフォーカスします。
- **背景タブをまとめて解放できます。** タブの右クリックメニューの
  **「バックグラウンドタブを解放する」** で、解放可能な背景タブをまとめて解放します。
  音声再生中・メディアキャプチャ中・ピクチャーインピクチャー中のタブなど、動かした
  ままにする必要があるタブは残ります。
- **新しいタブの並び順が安定します。** 中クリックでリンクを連続して開くと、それぞれの
  新しいタブが直前のタブの後ろに並び、常にアクティブなタブの直後に開くことはありません。
- **ページからの確認がアドレスバーに出ません。** ダウンロード許可を含むページの許可
  確認はサイドバーに表示されます。

## ソースからのビルド

前提条件:

- `rustup` 経由の [Rust](https://rustup.rs)。[`rust-toolchain.toml`](../../rust-toolchain.toml)
  で固定されたツールチェーンは、初回の使用時に自動でインストールされます。
- Node.js。バージョンは [`.node-version`](../../.node-version) のとおりです。
- pnpm。Corepack 経由で有効にします: `corepack enable`。
- お使いのプラットフォーム向けの [Tauri の前提条件](https://v2.tauri.app/start/prerequisites/)。
  macOS では Xcode Command Line Tools、Windows では Microsoft C++ Build Tools と
  WebView2 です。

```sh
git clone https://github.com/Aosy0/Zephium.git
cd Zephium
pnpm install --frozen-lockfile
pnpm dev
```

`pnpm build` でデスクトップパッケージをビルドできます。開発ビルドは専用の
`app.zephium.dev` プロファイルを使います。Windows のパッケージ版は
`app.zephium.unbound` を独自プロファイルで使うため、どちらもインストール済みの本家
Zephium のデータには触れません。Linux はサポート対象外です。プルリクエストを出す前に
[CONTRIBUTING.md](../../CONTRIBUTING.md) をお読みください。

## アーキテクチャ

- 信頼できないページは、ブラウザを描画する特権付きの Svelte インターフェースとは別に、
  素のネイティブ WebView の中で動きます。
- Rust 製のコアが、タブ、ストレージ、ブロッカー、拡張機能、エージェントを管理します。
- プロファイルごとに、独立した Web サイトのデータと、Zephium が管理する履歴、セッション、
  ファビコンのデータを持ちます。
- ネットワークブロッカーはネイティブで、Brave の
  [adblock-rust](https://github.com/brave/adblock-rust) を土台に、EasyList、EasyPrivacy、
  uBlock Origin のフィルターを使っています。
- Tauri と Wry 向けの、リポジトリ内にある小さなアダプターが、ストレージポリシー、
  WebView の構築、コールバック、破棄を担当します。

詳しくは [docs/architecture.md](../architecture.md) と
[docs/security-model.md](../security-model.md) をご覧ください。

## コントリビュート

プルリクエストを出す前に [CONTRIBUTING.md](../../CONTRIBUTING.md) をお読みください。

## セキュリティ

脆弱性は、公開の issue ではなく、非公開で報告してください。
[SECURITY.md](../../SECURITY.md) をご覧ください。

## ライセンス

Zephium Unbound のソースコードは
[Mozilla Public License 2.0](../../LICENSE) のもとでライセンスされています。

同梱の EasyList と EasyPrivacy のフィルターリストは
[CC BY-SA 3.0](../../assets/blocker-seed/v1/LICENSE-CC-BY-SA-3.0.txt) のもとで使用しています。
uBlock Origin のフィルターとクイックフィックスは未改変のまま
[GPL-3.0](../../assets/blocker-seed/v1/LICENSE-GPL-3.0.txt) のもとで使用しています。帰属表示については
[告知](../../assets/blocker-seed/v1/NOTICE)をご覧ください。

Zephium の名称とロゴは、MPL-2.0 のライセンス対象ではありません。

## 本家と謝辞

Zephium Unbound は [Zephium](https://github.com/zephium-browser/Zephium) の独立した
非公式フォークです。本家 Zephium プロジェクトがメンテナンスしているものではなく、
本家から承認も受けていません。

Zephium Unbound は [Tauri](https://tauri.app)、[Wry](https://github.com/tauri-apps/wry)、
Brave の [adblock-rust](https://github.com/brave/adblock-rust)、
[EasyList](https://easylist.to)、uBlock Origin の
[uAssets](https://github.com/uBlockOrigin/uAssets) の上に成り立っています。
