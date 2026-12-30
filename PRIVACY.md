# Политика конфиденциальности / Privacy Policy

**Дата редакции: 26 декабря 2026 г.** Эта политика описывает текущую версию OsyLauncher. Приложение активно разрабатывается, поэтому документ может обновляться вместе с программой.

## Русский

### Кто отвечает за обработку

Издатель и контакт: **Serhii Osypov**, email: **serhiiosypov01@gmail.com**. OsyLauncher — бесплатный некоммерческий проект.

### Что делает приложение с данными

У OsyLauncher нет собственного сервера, рекламы, аналитики или телеметрии. Приложение может обращаться к следующим независимым сервисам:

- **Microsoft / Xbox / Minecraft Services** — вход и обновление авторизации, получение профиля и скина; пароль Microsoft лаунчер не получает. Токен хранится на компьютере в зашифрованном виде средствами защиты ОС. Если системное шифрование недоступно, токен не сохраняется и при следующем входе потребуется авторизация.
- **Minecraft/Mojang, Eclipse Adoptium, Fabric, Quilt, Forge и NeoForged** — получение метаданных и загрузка игры, Java, загрузчиков и игровых файлов. Эти сервисы получают сетевой запрос и обычные технические данные, например IP-адрес и HTTP-заголовки.
- **Modrinth** — поиск модов, ресурспаков, шейдеров и готовых сборок по введённому запросу и фильтрам версии игры и загрузчика, получение их данных и файлов. Авторы готовых сборок могут хранить часть файлов на GitHub и GitLab: тогда лаунчер скачивает их оттуда. Когда вы ставите готовую сборку, открываете мир друзьям, смотрите установленные моды или проверяете сборку, лаунчер отправляет в Modrinth контрольные суммы (SHA-1) файлов модов, чтобы узнать их версии.
- **Публичные реле Nostr** (nos.lol, relay.primal.net, nostr.mom, offchain.pub) — передают заявки в друзья, статусы, чат, карточку профиля, броски персонажей на главной и данные для соединения с миром друга. Содержимое зашифровано на вашем компьютере и доступно только собеседнику. Реле видят IP-адрес, открытые ключи обоих собеседников, время и размер записей и могут хранить зашифрованные записи. Реле принадлежат третьим лицам; удаление записей с них не гарантируется.
- **Серверы STUN (Google, Cloudflare) и реле TURN (Cloudflare, запасное Metered)** — нужны, чтобы соединиться с миром друга. Они видят IP-адреса участников; реле TURN дополнительно передаёт зашифрованный игровой трафик, если напрямую соединиться не удалось.
- **Друг, с которым вы соединились** — получает карточку профиля (имя, статус, описание, ссылки, аватар, скин, часы в игре, если вы их не скрыли), а при входе в мир — данные сборки (версия Minecraft, загрузчик, список модов, шейдеров и ресурспаков) и ваш IP-адрес. Состав сборки, мир в которой вы ему уже открывали, его лаунчер может запросить снова, чтобы не требовать удалённых модов. Если вы отправили другу сборку в чате, он получает её название, версию Minecraft, загрузчик и список модов, шейдеров и ресурспаков. Тот, кто отправил вам заявку, ещё до ответа получает ваш ник и скин: так он видит, кому её отправил. В совместной игре «Копать и строить» гость получает от хозяина мир этой игры.
- **Друзья ваших друзей** — видят в профиле вашего друга ваше имя, код друга и лицо скина, а также комментарии, которые вы там оставили. В «Оформить профиль» можно скрыть свой список друзей, выключить комментарии у себя и убрать себя из чужих списков. Комментарий удаляет автор или хозяин профиля.
- **Игровые серверы из вашего списка** — лаунчер спрашивает у них, сколько игроков в сети. Сервер видит ваш IP-адрес, а при входе в игру и игровой ник.

Сторонние поставщики обрабатывают сетевые данные по своим правилам конфиденциальности. Лаунчер не контролирует их сроки хранения, инфраструктуру или возможную передачу данных за пределы ЕЭЗ. Перед использованием сервисов ознакомьтесь с условиями соответствующего поставщика.

### Что хранится на компьютере

Настройки, профиль, ключ и список друзей, переписка, сборки, миры, скины и токен Microsoft хранятся на этом компьютере в папке `.osylauncher` (обычно `%APPDATA%\.osylauncher`; при некоторых путях Windows с символами вне ASCII используется `%ProgramData%\.osylauncher`) и в `%APPDATA%\osylauncher`. Язык лаунчера Windows помнит в разделе реестра `HKCU\Software\OsyLauncher`, чтобы установщик и окно удаления говорили на том же языке. Если в компьютере две видеокарты и включена настройка «Мощная видеокарта», лаунчер записывает для своей Java выбор видеокарты в `HKCU\Software\Microsoft\DirectX\UserGpuPreferences` — туда же, где его хранят «Параметры» Windows; если настройку выключить, запись убирается. Журналы игры могут содержать версию игры, загрузчик, пути и диагностический вывод; проверьте их перед отправкой кому-либо. Некоторые распространённые форматы токенов в журналах маскируются, но это не гарантирует удаления всех секретов.

Файл для переноса друзей на другой компьютер лаунчер создаёт только по вашей кнопке. В нём личный ключ, список друзей и переписка, и всё это зашифровано вашим паролем. Никому его не отправляйте. Если пользоваться обоими компьютерами, переписка и список друзей на них общие: лаунчеры узнают друг друга по случайному номеру, который уходит только в зашифрованных сообщениях.

Профиль можно удалить: «Настройки», «Аккаунт и друзья», «Удалить профиль». Лаунчер сотрёт на этом компьютере ключ, код друга, список друзей, переписку и оформление профиля, исчезнет из списков друзей и попросит реле удалить ваши записи. Реле могут не послушаться, а сообщения, которые друзья уже получили, останутся у них. Если тот же профиль открыт на другом компьютере, там он останется.

Чтобы показать на главном экране место, где вы вышли из игры, лаунчер читает последний сохранённый мир выбранной сборки. Мир и картинка никуда не отправляются, друзья их не видят.

При удалении через окно удаления стираются и миры, сборки, настройки и журналы, если не снять галочку «Удалить миры и все данные». Обновление и тихое удаление данные не затрагивают.

### Изменения и контакты

Изменения будут опубликованы вместе с новой версией документа. По вопросам конфиденциальности: **serhiiosypov01@gmail.com**.

---

## English

### Controller and contact

Publisher/contact: **Serhii Osypov**, email: **serhiiosypov01@gmail.com**. OsyLauncher is a free, non-commercial project.

### Data and services

OsyLauncher has no backend, advertising, analytics, or telemetry. Depending on the features you use, the app contacts:

- **Microsoft / Xbox / Minecraft Services** for sign-in, token refresh, profile and skin data. The launcher does not receive your Microsoft password. The token is stored on your computer encrypted with the operating system's protection facility. If system encryption is unavailable, the token is not persisted and you will need to sign in again.
- **Minecraft/Mojang, Eclipse Adoptium, Fabric, Quilt, Forge, and NeoForged** for metadata and downloads of the game, Java, loaders, and game files. These providers receive network requests and ordinary technical data such as your IP address and HTTP headers.
- **Modrinth** for mod, resource pack, shader and modpack searches using your query and game-version/loader filters, and for their metadata and files. Modpack authors may keep some files on GitHub or GitLab, in which case the launcher downloads them from there. When you install a modpack, open a world to friends, view installed mods or check a build, the launcher sends SHA-1 hashes of mod files to Modrinth to identify their versions.
- **Public Nostr relays** (nos.lol, relay.primal.net, nostr.mom, offchain.pub) carry friend requests, statuses, chat, your profile card, character tosses on the home screen, and connection data for joining a friend's world. The content is encrypted on your computer and only your friend can read it. Relays see your IP address, both public keys, and the time and size of records, and may keep the encrypted records. They are run by third parties, so deletion is not guaranteed.
- **STUN servers (Google, Cloudflare) and a TURN relay (Cloudflare, with Metered as a spare)** to connect you to a friend's world. They see participants' IP addresses; the TURN relay also carries encrypted game traffic when a direct connection fails.
- **Friends you connect with** receive your profile card (name, status, bio, links, avatar, skin, and playtime unless hidden) and, when a world connection is made, the build details (Minecraft version, loader, list of mods, shaders and resource packs) and your IP address. For a build whose world you have already opened to them, their launcher may ask for the mod list again so it does not require mods you removed. Anyone who sends you a friend request receives your nickname and skin before you answer, so they can see who they sent it to. In a co-op "Dig and build" game, the guest receives the host's world of that game.
- **Friends of your friends** see your name, friend code and skin face in your friend's profile, and the comments you left there. In "Customize profile" you can hide your friends list, turn off comments on your profile and leave other people's lists. A comment can be deleted by its author or by the profile owner.
- **Game servers in your list**: the launcher asks them how many players are online. A server sees your IP address and, once you join, your player name.

Third-party providers process network data under their own privacy policies. The launcher does not control their retention, infrastructure, or possible transfers outside the EEA. Review each provider’s terms before use.

### What is stored on your computer

Settings, your profile, friend key and friends list, messages, builds, worlds, skins, and the Microsoft token are stored on this computer in the `.osylauncher` folder (usually `%APPDATA%\.osylauncher`; some Windows paths containing non-ASCII characters use `%ProgramData%\.osylauncher`) and in `%APPDATA%\osylauncher`. Windows remembers the launcher language under the registry key `HKCU\Software\OsyLauncher`, so the installer and the uninstaller speak the same language. If the computer has two graphics cards and “Powerful graphics card” is on, the launcher writes the choice for its own Java to `HKCU\Software\Microsoft\DirectX\UserGpuPreferences`, the same place Windows Settings uses; turning the setting off removes the entry. Game logs may contain game and loader versions, paths, and diagnostic output. Review them before sharing. Common token patterns are masked in logs, but this may not catch every secret.

The file for moving friends to another computer is created only when you press the button. It holds your private key, friends list and messages, all encrypted with your password. Do not send it to anyone. If you use both computers, they share the messages and the friends list: the launchers recognise each other by a random number that travels only inside encrypted messages.

You can delete your profile: Settings, Account and friends, Delete profile. The launcher erases the key, friend code, friends list, messages and profile design on this computer, removes you from your friends' lists and asks the relays to delete your records. Relays may ignore that, and messages your friends already received stay with them. If the same profile is open on another computer, it stays there.

To show the place where you left the game on the home screen, the launcher reads the latest saved world of the selected build. The world and the picture are not sent anywhere, and friends do not see them.

Uninstalling through the uninstaller window also deletes worlds, builds, settings, and logs unless you clear the “Delete worlds and all data” box. Updating and silent uninstalling leave your data in place.

### Changes

This notice may be updated with a new app release. Privacy contact: **serhiiosypov01@gmail.com**.
