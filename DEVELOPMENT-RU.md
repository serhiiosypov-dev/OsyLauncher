# Как собрать OsyLauncher

Лаунчер написан на Rust, окно рисует WebView2 через Tauri 2. Экраны сделаны на обычных HTML, CSS и JavaScript, без сборщика и npm.

## Запуск

Нужны [Rust](https://rustup.rs) и «Средства сборки C++» из Visual Studio. В папке проекта:

```powershell
cargo run --manifest-path src-tauri\Cargo.toml
```

После правок закрой лаунчер и запусти команду снова.

## Установщик

`build.bat` собирает `dist\OsyLauncher-Setup-<версия>.exe`. Версия берётся из `src-tauri/Cargo.toml`.

Рядом должен лежать `src-tauri/turn-key.json` с ключом реле. Без него друзья за строгими роутерами не соединятся. В git его нет.

Лаунчер, установщик и удаление собраны в одном exe. Если имя файла начинается с `OsyLauncher-Setup`, откроется установщик.

## Где что лежит

| Папка или файл | Что там |
|---|---|
| `src-tauri/src` | диск, сеть, запуск игры, моды, миры |
| `src-tauri/src/calls.rs` | команды, которые окно посылает в Rust |
| `src-tauri/src/setup.rs` | установка и удаление |
| `renderer/index.html` | все экраны и окна |
| `renderer/app` | что делают кнопки на этих экранах |
| `renderer/css` | оформление |
| `renderer/game.js`, `renderer/game` | «Копать и строить» |
| `renderer/yard.js`, `folk.js`, `critters.js` | двор на главной: ёлка, человечки, звери |
| `renderer/relay.js`, `world.js`, `coop.js` | друзья и чат, вход в мир друга, игра вместе |
| `renderer/i18n.js`, `i18n-uk.js` | английский и украинский перевод |
| `build` | значки, условия для установщика, агент скинов |
| `news.json` | новости для колокольчика в лаунчере |

## Проверки

Нужен Node.js 22 или новее.

```powershell
cargo build --manifest-path src-tauri\Cargo.toml
node tests/run.js
```

Одну проверку запускает `node tests/run.js world`, один её шаг `node tests/run.js guard:моды`. Настоящие миры и сборки проверки не трогают, всё происходит в `tests/out`. Проверки `coop` и `pairnet` ходят через настоящие реле и запускаются только по имени.

## Чего не ломать

- Русская строка служит ключом перевода. Добавил новую, добавь её и в `i18n.js`, и в `i18n-uk.js`.
- Номера блоков в `renderer/game/blocks.js` и вещей в `renderer/outfits.js` записаны в сохранениях и скинах. Новое добавляй только в конец списка.
- Формулы в `renderer/game/worldgen.js` не меняй, иначе под постройками игроков сдвинется земля.
- Поменял рост мира или сообщения между игроками, подними `VERSION` в `renderer/coop.js`. Разные версии друг к другу не подключаются.
- Блоки в мире игрока меняет только `src-tauri/src/worldedit.rs`, и сначала он делает копию файлов.
- После смены библиотек обнови список лицензий: `node build/tools/licenses.js`.

## Агент скинов

Скины и плащи в самой игре показывает `build/osy-skins.jar`. Исходник лежит в `build/skin-agent`, для сборки нужен JDK 9 или новее:

```powershell
javac --release 8 -encoding UTF-8 -d build/skin-agent/out build/skin-agent/osy/skins/Agent.java
jar cfm build/osy-skins.jar build/skin-agent/MANIFEST.MF -C build/skin-agent/out .
```
