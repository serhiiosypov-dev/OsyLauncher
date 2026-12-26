use crate::base::*;
use crate::system::{open_path, open_url, safe_url};
use crate::*;
use serde_json::{json, Value};
use tauri::http::{Request, Response};
use tauri::ipc::{Channel, InvokeBody, InvokeResponseBody};

#[tauri::command]
pub fn hear(ear: Channel<Value>, bytes: Channel<InvokeResponseBody>) {
    base::hear(ear, bytes);
}

#[tauri::command]
pub fn reply(id: u64, value: f64) {
    window::answer(id, value);
}

#[tauri::command]
pub fn bytes(request: tauri::ipc::Request<'_>) -> bool {
    let id = request.headers().get("osy-id").and_then(|v| v.to_str().ok()).unwrap_or("").to_string();
    match request.body() {
        InvokeBody::Raw(data) if data.len() <= 4_194_304 => world::tcp_write(&id, data.clone()),
        _ => false,
    }
}

#[tauri::command]
pub async fn call(channel: String, arg: Value) -> Result<Value, String> {
    match tauri::async_runtime::spawn_blocking(move || tauri::async_runtime::block_on(route(&channel, &arg))).await {
        Ok(done) => done.map_err(|error| error.text),
        Err(error) => {
            crash_note(&error.to_string());
            Err("Внутренняя ошибка лаунчера".into())
        }
    }
}

async fn route(channel: &str, arg: &Value) -> Res<Value> {
    let text = text_of(arg);
    let id = text.as_str();
    let yes = Ok(json!(true));
    match channel {
        "state" => Ok(profiles::state()),
        "versions" => options::versions().await,
        "open" => {
            if !safe_url(id) {
                return fail("Недопустимая внешняя ссылка");
            }
            open_url(id).map(|_| Value::Null)
        }
        "log:open" => options::log_open(id),
        "log:folder" => options::log_folder(),
        "folder:open" => open_path(&ROOT).map(|_| json!("")),
        "onboarding:complete" => {
            edit(|c| c.onboarded = true);
            save();
            yes
        }
        "locale:set" => Ok(options::set_locale(id)),
        "config:set" => options::set(arg),
        "theme:image:pick" => options::wallpaper().await,
        "storage:overview" => storage::overview().await,
        "storage:clean" => storage::clean().await,
        "storage:unused" => storage::drop_unused().await,
        "friends:save" => options::friends_save(id).await,
        "friends:open" => options::friends_open().await,
        "social:session:get" => options::session_get(id),
        "social:session:set" => options::session_set(arg),
        "notify" => Ok(toast::show(arg)),

        "profile:add" => profiles::add(arg).await,
        "profile:del" => bin::delete(arg).await,
        "profile:path" => need(id).map(|p| json!(show_path(&p.dir()))),
        "profile:open" => {
            let folder = need(id)?.dir();
            std::fs::create_dir_all(&folder)?;
            open_path(&folder)?;
            Ok(json!(show_path(&folder)))
        }
        "profile:delete-files" => saves::delete_files(id).await,
        "profile:rename" => profiles::rename(arg),
        "profile:duplicate" => profiles::duplicate(text).await,
        "profile:reorder" => profiles::reorder(arg),
        "profile:cover:set" => profiles::cover_set(id).await,
        "profile:cover:clear" => profiles::cover_clear(id),
        "profile:settings:set" => profiles::set_settings(arg),
        "profile:biome" => profiles::set_biome(arg),
        "profile:world" => profiles::set_world(arg),
        "profile:check" => checks::check(arg).await,
        "profile:repair" => checks::repair(id).await,
        "profile:export" => saves::export(arg).await,
        "profile:import" => saves::import(arg).await,
        "loaders:for" => Ok(profiles::loaders_for(id).await),
        "loader:update" => checks::loader_update(id).await,
        "crash:analyze" => checks::analyze(arg).await,
        "crash:fix" => checks::fix(id).await,
        "memory:of" => memory::show(id).await,
        "controls:from" => controls::sources().await,
        "controls:share" => controls::share(id),

        "bin:list" => Ok(bin::list().await),
        "bin:restore" => bin::restore(id).await,
        "bin:drop" => bin::erase_one(id).await,
        "version:plan" => version::plan(arg).await,
        "version:change" => version::change(arg).await,
        "land:put" => land::put(arg),
        "yard:keep" => Ok(json!(yard::keep(arg))),
        "yard:load" => Ok(yard::load(id)),
        "yard:list" => Ok(json!(yard::list())),

        "backup:create" => saves::backup_create(id).await,
        "backup:list" => saves::backup_list(id),
        "backup:sizes" => saves::backup_sizes(id).await,
        "backup:restore" => saves::backup_restore(arg).await,
        "backup:delete" => saves::backup_delete(arg).await,
        "worlds:list" => saves::worlds(id).await,
        "worlds:sizes" => worlds::sizes(id).await,
        "worlds:drop" => worlds::drop_world(arg).await,
        "worlds:rename" => worlds::rename(arg).await,
        "worlds:copy" => worlds::copy(arg).await,
        "worlds:import" => worlds::import(id).await,
        "worlds:backup" => saves::world_backup(arg).await,
        "worlds:backup:delete" => saves::world_backup_delete(arg).await,
        "worlds:restore" => saves::world_restore(arg).await,
        "worlds:open" => saves::worlds_open(id),
        "shots:list" => saves::shots(id),
        "shots:thumb" => saves::shot_thumb(arg).await,
        "shots:open" => saves::shot_open(arg),
        "shots:delete" => saves::shot_delete(arg).await,
        "shots:folder" => saves::shot_folder(id),
        "shots:cover" => saves::shot_cover(arg),

        "mods:search" => content::search(arg).await,
        "mods:featured" => content::featured(arg).await,
        "mods:install" => content::mod_install(arg).await,
        "mods:list" => mods::list(id).await,
        "mods:toggle" => mods::toggle(arg),
        "mods:updates" => content::mod_updates(id).await,
        "mods:update" => content::mod_update(arg).await,
        "mods:versions" => content::mod_versions(arg).await,
        "mods:history" => content::mod_history(arg),
        "mods:rollback" => content::rollback(arg).await,
        "mods:remove" => mods::delete(arg).await,
        "mods:online" => mods::online(arg).await,
        "mods:details" => mods::details(arg).await,
        "mods:watch" => mods::watch(arg).await,
        "project:info" => mods::project_info(id).await,
        "content:list" => mods::content_list(arg).await,
        "content:install" => content::install(arg).await,
        "content:enable" => content::enable(arg),
        "content:updates" => content::updates(arg).await,
        "content:add" => content::add(arg).await,
        "content:remove" => content::delete(arg).await,
        "content:folder" => content::open_folder(arg),
        "shader:helper" => content::shader_helper(id).await,
        "modpack:install" => modpacks::install_project(arg).await,
        "pack:check" => modpacks::check(id).await,
        "pack:now" => Ok(modpacks::now_version(id)),
        "pack:update" => modpacks::update(arg).await,
        "pack:extra" => {
            modpacks::answer_extra(arg);
            yes
        }

        "skin:open" => skins::open().await,
        "skin:save" => skins::save_as(id).await,
        "skin:upload" => skins::upload(arg).await,
        "skin:wear" => skins::wear(arg),
        "skin:put" => skins::put(arg),
        "skin:takeoff" => skins::take_off(),
        "skin:in-game" => skins::in_game(arg == &json!(true)),
        "skin:fetch" => skins::fetch().await,
        "skins:list" => Ok(skins::list()),
        "skins:delete" => skins::delete(id).await,
        "skins:friends" => skins::friends(arg),
        "look:set" => skins::look_set(arg),
        "look:clear" => Ok(skins::look_clear()),
        "avatar:pick" => skins::avatar_pick().await,
        "avatar:clear" => Ok(skins::avatar_clear()),
        "banner:pick" => skins::banner_pick().await,

        "login:offline" => account::offline(id),
        "login:ms" => account::microsoft_login().await,
        "accounts:use" => account::choose(id),
        "logout" => account::logout(id),

        "game:launch" => launch::launch(arg).await,
        "game:stop" => Ok(launch::stop(id)),
        "job:cancel" => Ok(json!(net::cancel_job(id))),
        "downloads:pause" => {
            net::pause(true);
            yes
        }
        "downloads:resume" => {
            net::pause(false);
            yes
        }
        "world:view" => Ok(view::view(arg).await),
        "world:edit" => Ok(view::edit_world(arg).await),
        "ach:list" => achievements::list(id).await,
        "ach:summary" => Ok(achievements::summary().await),
        "news:list" => Ok(news::list().await),
        "clock:now" => Ok(news::clock().await),
        "update:check" => Ok(update::check().await),
        "update:install" => update::install().await,
        "servers:add" => servers::add(arg),
        "servers:edit" => servers::change(arg),
        "servers:remove" => Ok(servers::delete(id)),
        "servers:ping" => servers::ping(arg).await,

        "world:metadata" => world::metadata(arg).await,
        "world:pack" => world::pack(arg).await,
        "world:sync" => world::sync(arg).await,
        "turn:ice-servers" => world::ice_servers().await,
        "rtc:host" => world::host(arg.as_i64().unwrap_or(0)),
        "rtc:client-listen" => world::client_listen(arg).await,
        "rtc:client-close" => {
            world::close_rtc().await;
            yes
        }
        "rtc:tcp-open" => world::tcp_open(id).await,
        "rtc:tcp-flow" => Ok(world::tcp_flow(arg)),
        "rtc:tcp-destroy" => Ok(world::tcp_destroy(id)),
        other => match other.split_once(':') {
            Some(("window", what)) => window::command(what, arg).await,
            Some(("setup", what)) => setup::route(what, arg).await,
            #[cfg(debug_assertions)]
            Some(("stand", what)) => stand::run(what, arg).await,
            _ => fail(format!("Запрещённый IPC-канал: {other}")),
        },
    }
}

pub fn picture(request: Request<Vec<u8>>) -> Response<Vec<u8>> {
    let none = || Response::builder().status(404).body(Vec::new()).unwrap();
    let path = percent_encoding::percent_decode_str(request.uri().path().trim_start_matches('/')).decode_utf8_lossy().into_owned();
    if path == "land.json" {
        land::forget_turns();
        return Response::builder().header("Content-Type", "application/json").header("Access-Control-Allow-Origin", "*").header("Cache-Control", "no-store").body(land::all().to_string().into_bytes()).unwrap();
    }
    let parts: Vec<&str> = path.split('/').collect();
    let sound = parts.iter().all(|p| !p.is_empty() && *p != "." && *p != ".." && !p.contains(['\\', ':']));
    let fits = match parts.as_slice() {
        [name] => name.starts_with("theme-wallpaper."),
        ["profile-covers", _] => true,
        ["instances", _, "screenshots", _] => true,
        _ => false,
    };
    let kind = match path.rsplit('.').next().unwrap_or("").to_lowercase().as_str() {
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "webp" => "image/webp",
        _ => return none(),
    };
    if !sound || !fits {
        return none();
    }
    match std::fs::read(parts.iter().fold(ROOT.clone(), |at, p| at.join(p))) {
        Ok(data) => Response::builder().header("Content-Type", kind).header("Access-Control-Allow-Origin", "*").header("Cache-Control", "no-cache").body(data).unwrap(),
        Err(_) => none(),
    }
}
