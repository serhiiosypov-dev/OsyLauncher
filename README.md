# OsyLauncher

<p align="center"><img src="docs/cover.png" alt="OsyLauncher — лаунчер Minecraft для Windows"></p>

<p align="center"><a href="https://github.com/serhiiosypov-dev/OsyLauncher/releases/latest"><b>Скачать для Windows</b></a> · <a href="https://t.me/osylauncher">Канал в Telegram</a> · <a href="#english">English</a></p>

> **Проект активно разрабатывается.** Интерфейс и функции могут меняться.

OsyLauncher — лаунчер Minecraft для Windows: сборки, моды, скины и игра с друзьями. Это независимый проект, не связанный с Mojang или Microsoft.

## Возможности

- Сборки Minecraft с Vanilla, Fabric, Quilt, Forge и NeoForge. Java лаунчер ставит сам.
- Пейзаж из вашего мира: главный экран показывает место, где вы вышли из игры.
- «Копать и строить»: игра прямо в пейзаже, как Террария. Выживание и творческий режим, инвентарь, зомби и свиньи, здоровье и смерть. В «Моём мире» всё выкопанное и построенное записывается в сохранение Minecraft; перед записью лаунчер копирует затронутые файлы мира в папку сборки `world-backups` (хранятся последние десять копий). Пока Minecraft с этой сборкой запущен, мир не меняется.
- Готовые сборки с Modrinth одной кнопкой.
- Моды, ресурспаки и шейдеры с Modrinth: поиск, обновление, откат версии, выключение без удаления.
- Друзья без регистрации: код из 16 знаков, чат, статусы и карточка профиля. Всё передаётся зашифрованным.
- Игра в мире друга одной кнопкой: лаунчер ставит ту же сборку и моды и сразу заходит в мир. Порты открывать не нужно.
- Редактор скина: рисование на объёмной фигуре и на развёртке. Скин видят друзья с OsyLauncher, лицензия не обязательна.
- Несколько аккаунтов, режим «Не беспокоить», список серверов с числом игроков.
- Копии миров и сборок, перенос сборки файлом, скриншоты, учёт времени игры.
- Проверка перед запуском и разбор сбоев: лаунчер читает лог игры и показывает вероятную причину.
- Оформление из восьми материалов Minecraft. Русский, украинский и английский языки — и в лаунчере, и в установщике.

## Скриншоты

| Главная | Игра «Копать и строить» |
|---|---|
| ![Главный экран](docs/home.png) | ![Инвентарь и творческий режим](docs/game.png) |
| **Друзья** | **Редактор скина** |
| ![Друзья](docs/friends.png) | ![Редактор скина](docs/skin.png) |

## Установка и запуск из исходников

Как устроен код и где что менять — в [памятке разработчика](DEVELOPMENT-RU.md).

Нужны Node.js 22.12 или новее и npm:

```sh
npm install
npm start
```

Сборка установщика Windows:

```sh
npm run dist
```

Проверки: `npm test`.

## Конфиденциальность

У лаунчера нет своего сервера, рекламы, аналитики и телеметрии. Подробности — в [политике конфиденциальности](PRIVACY.md).

## Лицензия и сторонние компоненты

Исходный код OsyLauncher распространяется по лицензии [MIT](LICENSE). Библиотеки, ресурсы, игры и сервисы третьих сторон регулируются собственными лицензиями и условиями. Minecraft является товарным знаком Mojang Studios; OsyLauncher не является официальным продуктом Mojang или Microsoft.

---

## English

<p align="center"><img src="docs/cover-en.png" alt="OsyLauncher — Minecraft launcher for Windows"></p>

<p align="center"><a href="https://github.com/serhiiosypov-dev/OsyLauncher/releases/latest"><b>Download for Windows</b></a> · <a href="https://t.me/osylauncher">Telegram channel</a></p>

> **This project is under active development.** Features and interface may change.

OsyLauncher is a Minecraft launcher for Windows: profiles, mods, skins, and playing with friends. It is independent and is not affiliated with Mojang or Microsoft.

### Features

- Minecraft profiles with Vanilla, Fabric, Quilt, Forge, and NeoForge. The launcher installs Java by itself.
- A landscape from your own world: the home screen shows the place where you left the game.
- "Dig and build": a Terraria-like game right in the landscape. Survival and creative modes, inventory, zombies and pigs, health and death. In "My world", everything you dig and build is written to the Minecraft save; before writing, the launcher backs up the affected world files to the profile's `world-backups` folder (the last ten copies are kept). The world is not changed while Minecraft is running for that profile.
- Modpacks from Modrinth in one click.
- Mods, resource packs, and shaders from Modrinth: search, update, roll back, or switch off without deleting.
- Friends without sign-up: a 16-character code, chat, statuses, and a profile card, all sent encrypted.
- Join a friend's world with one button: the launcher installs the same profile and mods and enters the world. No port forwarding.
- Skin editor: paint on the 3D figure or on the flat map. Friends with OsyLauncher see the skin; a Minecraft licence is not required.
- Several accounts, a Do not disturb mode, and a server list with player counts.
- World and profile backups, profile export, screenshots, playtime.
- A pre-launch check and a crash helper that reads the game log and suggests the likely cause.
- Eight themes made of Minecraft materials. Russian, Ukrainian, and English, in the launcher and in the installer.

### Screenshots

| Home | "Dig and build" |
|---|---|
| ![Home screen](docs/home-en.png) | ![Inventory and creative mode](docs/game-en.png) |
| **Friends** | **Skin editor** |
| ![Friends](docs/friends-en.png) | ![Skin editor](docs/skin-en.png) |

### Install and run from source

Node.js 22.12 or newer and npm are required:

```sh
npm install
npm start
```

Build the Windows installer with `npm run dist`. Run the checks with `npm test`.

### Privacy

The launcher has no backend, ads, analytics, or telemetry. See the [Privacy Policy](PRIVACY.md).

### License and third-party components

OsyLauncher source code is licensed under the [MIT License](LICENSE). Third-party libraries, assets, games, and services remain subject to their own licenses and terms. Minecraft is a trademark of Mojang Studios. OsyLauncher is not an official Mojang or Microsoft product.
