# OsyLauncher

<p align="center"><img src="docs/cover.png" alt="OsyLauncher — лаунчер Minecraft для Windows"></p>

<p align="center"><a href="https://github.com/serhiiosypov-dev/OsyLauncher/releases/latest"><b>Скачать для Windows</b></a> · <a href="https://t.me/osylauncher">Канал в Telegram</a> · <a href="#українська">Українська</a> · <a href="#english">English</a></p>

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

## Українська

<p align="center"><img src="docs/cover-uk.png" alt="OsyLauncher — лаунчер Minecraft для Windows"></p>

<p align="center"><a href="https://github.com/serhiiosypov-dev/OsyLauncher/releases/latest"><b>Завантажити для Windows</b></a> · <a href="https://t.me/osylauncher">Канал у Telegram</a></p>

> **Проєкт активно розробляється.** Інтерфейс і функції можуть змінюватися.

OsyLauncher — лаунчер Minecraft для Windows: збірки, моди, скіни й гра з друзями. Це незалежний проєкт, не пов’язаний із Mojang чи Microsoft.

### Можливості

- Збірки Minecraft із Vanilla, Fabric, Quilt, Forge і NeoForge. Java лаунчер встановлює сам.
- Краєвид із вашого світу: головний екран показує місце, де ви вийшли з гри.
- «Копати й будувати»: гра просто в краєвиді, як Террарія. Виживання й творчий режим, інвентар, зомбі та свині, здоров’я й смерть. У «Моєму світі» все викопане й побудоване записується в збереження Minecraft; перед записом лаунчер копіює зачеплені файли світу в теку збірки `world-backups` (зберігаються останні десять копій). Поки Minecraft із цією збіркою запущений, світ не змінюється.
- Готові збірки з Modrinth однією кнопкою.
- Моди, ресурспаки й шейдери з Modrinth: пошук, оновлення, відкат версії, вимкнення без видалення.
- Друзі без реєстрації: код із 16 знаків, чат, статуси й картка профілю. Усе передається зашифрованим.
- Гра у світі друга однією кнопкою: лаунчер встановлює ту саму збірку й моди та одразу заходить у світ. Порти відкривати не потрібно.
- Редактор скіна: малювання на об’ємній фігурі й на розгортці. Скін бачать друзі з OsyLauncher, ліцензія не обов’язкова.
- Кілька акаунтів, режим «Не турбувати», список серверів із кількістю гравців.
- Копії світів і збірок, перенесення збірки файлом, скриншоти, облік часу гри.
- Перевірка перед запуском і розбір збоїв: лаунчер читає лог гри й показує ймовірну причину.
- Оформлення з восьми матеріалів Minecraft. Українська, російська й англійська мови — і в лаунчері, і в установнику.

### Скриншоти

| Головна | Гра «Копати й будувати» |
|---|---|
| ![Головний екран](docs/home-uk.png) | ![Інвентар і творчий режим](docs/game-uk.png) |
| **Друзі** | **Редактор скіна** |
| ![Друзі](docs/friends-uk.png) | ![Редактор скіна](docs/skin-uk.png) |

### Встановлення й запуск із вихідного коду

Потрібні Node.js 22.12 або новіший і npm:

```sh
npm install
npm start
```

Установник Windows збирає `npm run dist`. Перевірки: `npm test`.

### Конфіденційність

У лаунчера немає власного сервера, реклами, аналітики й телеметрії. Докладніше — у [політиці конфіденційності](PRIVACY.md) і в умовах в установнику.

### Ліцензія та сторонні компоненти

Вихідний код OsyLauncher поширюється за ліцензією [MIT](LICENSE). Бібліотеки, ресурси, ігри та сервіси третіх сторін регулюються власними ліцензіями й умовами. Minecraft є товарним знаком Mojang Studios; OsyLauncher не є офіційним продуктом Mojang чи Microsoft.

---

## English

<p align="center"><img src="docs/cover-en.png" alt="OsyLauncher — Minecraft launcher for Windows"></p>

<p align="center"><a href="https://github.com/serhiiosypov-dev/OsyLauncher/releases/latest"><b>Download for Windows</b></a> · <a href="https://t.me/osylauncher">Telegram channel</a> · <a href="#українська">Українська</a></p>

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
