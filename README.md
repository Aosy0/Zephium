<div align="center">
  <h1>Zephium Unbound</h1>

  <p><strong>An unofficial fork of Zephium for macOS and Windows.</strong></p>

  <p>
    <a href="LICENSE"><img src="https://img.shields.io/badge/license-MPL--2.0-blue" alt="License: MPL-2.0" /></a>
    <img src="https://img.shields.io/badge/platform-macOS%20%7C%20Windows-lightgrey" alt="Platforms: macOS and Windows" />
  </p>

  <p>
    <a href="docs/readme/README.ja.md">日本語</a> ·
    <a href="https://github.com/zephium-browser/Zephium">Upstream Zephium</a>
  </p>
</div>

> **Zephium Unbound is an unofficial fork of
> [Zephium](https://github.com/zephium-browser/Zephium) and is not affiliated
> with, endorsed by, or maintained by the Zephium project. “Zephium Unbound” is
> a provisional name for this fork.**

Zephium Unbound is built on Zephium's native Rust browser core and its
Tauri/Svelte interface. Like upstream, it uses WebKit on macOS and WebView2 on
Windows; Linux is not supported. This README describes the fork itself. For
the browser's full feature set and upstream documentation, see the
[Zephium repository](https://github.com/zephium-browser/Zephium).

## What is different in this fork

- **Windows is a separate product identity.** Windows builds install as
  **Zephium Unbound** with their own profile. A build with this fork's signed
  release feed updates from that feed, never from upstream; a build without
  that feed never updates itself.
- **The tab ceiling is much higher.** A session holds up to 16,384 items
  instead of 1,024.
- **Tab switching stays light.** A tab switch only projects the active tab and
  renders the visible tab rows instead of rebuilding the whole session.
- **Extensions scale up.** Windows can run up to 64 extensions at once instead
  of 8, and every installed extension can run.
- **The tab strip scrolls like a list.** A drawn scrollbar keeps a 40 px
  minimum thumb, reveals on hover, and accepts drags, track clicks and the
  wheel.
- **The address field can sit above the page.** Minimize, maximize and close
  sit at the field's right edge, and the revealed title bar can optionally
  push the page down.
- **Search from a selection.** On Windows, the page context menu's
  **Googleで検索** entry opens Google results for the selected text in a new
  focused tab.
- **Background tabs can be released on demand.** The tab context menu's
  **Release Background Tab** action releases eligible background tabs at once.
  Tabs that must stay live, such as those playing audio, capturing media or in
  picture-in-picture, are kept.
- **New tabs stay in order.** When several links are opened in succession
  with the middle mouse button, each new tab is placed after the previously
  opened tab rather than always directly after the active tab.
- **Page prompts stay out of the address bar.** Page permission questions,
  including download requests, appear in the sidebar.

## Build from source

Prerequisites:

- [Rust](https://rustup.rs) through `rustup`. The toolchain pinned in
  [`rust-toolchain.toml`](rust-toolchain.toml) installs itself on first use.
- Node.js, at the version in [`.node-version`](.node-version).
- pnpm, through Corepack: `corepack enable`.
- The [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/) for your
  platform: Xcode Command Line Tools on macOS, or the Microsoft C++ Build Tools
  and WebView2 on Windows.

```sh
git clone https://github.com/Aosy0/Zephium.git
cd Zephium
pnpm install --frozen-lockfile
pnpm dev
```

Use `pnpm build` to package a desktop build. Development builds use their own
`app.zephium.dev` profile. On Windows, the packaged app uses
`app.zephium.unbound` and its own profile, so neither touches the data of an
installed upstream Zephium. Linux is not supported. Read
[CONTRIBUTING.md](CONTRIBUTING.md) before opening a pull request.

## Architecture

- Untrusted pages run in raw native WebViews, apart from the privileged Svelte
  interface that draws the browser.
- A Rust core owns tabs, storage, the blocker, extensions and agents.
- Each profile has its own isolated website data and Zephium-owned history,
  session and favicon data.
- The network blocker is native and built on Brave's
  [adblock-rust](https://github.com/brave/adblock-rust), with EasyList,
  EasyPrivacy and uBlock Origin's filters.
- Narrow in-tree adapters for Tauri and Wry handle storage policy, WebView
  construction, callbacks and teardown.

Read more in [docs/architecture.md](docs/architecture.md) and
[docs/security-model.md](docs/security-model.md).

## Contributing

Read [CONTRIBUTING.md](CONTRIBUTING.md) before opening a pull request.

## Security

Please report vulnerabilities privately, not in a public issue. See
[SECURITY.md](SECURITY.md).

## License

Zephium Unbound's source is licensed under the
[Mozilla Public License 2.0](LICENSE).

The bundled EasyList and EasyPrivacy filter lists are used under
[CC BY-SA 3.0](assets/blocker-seed/v1/LICENSE-CC-BY-SA-3.0.txt), and uBlock
Origin's filters and quick fixes, unmodified, under
[GPL-3.0](assets/blocker-seed/v1/LICENSE-GPL-3.0.txt); see
[the notice](assets/blocker-seed/v1/NOTICE) for attribution.

The Zephium name and logo are not licensed under the MPL.

## Upstream and acknowledgements

Zephium Unbound is an independent fork of
[Zephium](https://github.com/zephium-browser/Zephium), which is maintained by
the Zephium project. It is not the official Zephium project and is not
endorsed by it.

Zephium Unbound builds on [Tauri](https://tauri.app),
[Wry](https://github.com/tauri-apps/wry), Brave's
[adblock-rust](https://github.com/brave/adblock-rust),
[EasyList](https://easylist.to) and uBlock Origin's
[uAssets](https://github.com/uBlockOrigin/uAssets).
