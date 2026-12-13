import { invoke as tauriInvoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { open as openDialog, save as saveDialog } from '@tauri-apps/plugin-dialog';
import { readFile, writeFile } from '@tauri-apps/plugin-fs';
import { openPath as openSystemPath, openUrl as openSystemUrl } from '@tauri-apps/plugin-opener';

const appWindow = getCurrentWindow();
const subscriptions = new Set();
const imageFilters = [{ name: 'Изображения', extensions: ['png', 'jpg', 'jpeg', 'webp', 'bmp'] }];
const bytesToBase64 = bytes => {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
};
const pathName = path => String(path).split(/[\\/]/).pop() || 'file';
const imageMime = path => ({ png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', bmp: 'image/bmp' }[pathName(path).split('.').pop()?.toLowerCase()] || 'application/octet-stream');
async function pickImage() {
  const path = await openDialog({ multiple: false, directory: false, filters: imageFilters });
  if (!path) return null;
  const bytes = await readFile(path);
  return { path, name: pathName(path), url: `data:${imageMime(path)};base64,${bytesToBase64(bytes)}` };
}
function dataUrlToBytes(value) {
  const match = /^data:[^;,]+;base64,([A-Za-z0-9+/=]+)$/.exec(String(value || ''));
  if (!match) throw new Error('Некорректные данные изображения.');
  const binary = atob(match[1]);
  return Uint8Array.from(binary, character => character.charCodeAt(0));
}

// Keep the renderer channel names stable while dispatching operations through Rust.
const invokeChannels = new Set([
  'state','versions','open','log:open','folder:open','activity:list','onboarding:complete','locale:set','config:set','pick:java','theme:image:pick','storage:overview','storage:clean','downloads:pause','downloads:resume','window:minimize','window:maximize','window:restore','window:isMaximized','window:close','window:show','profile:add','profile:del','profile:path','profile:open','profile:delete-files','profile:rename','profile:duplicate','profile:reorder','profile:cover:set','profile:cover:clear','profile:settings:set','profile:check','profile:repair','profile:export','profile:import','backup:create','backup:list','backup:restore','backup:delete','worlds:list','worlds:backup','worlds:restore','worlds:open','crash:analyze','mods:search','mods:featured','mods:install','mods:list','mods:toggle','mods:folder','mods:updates','mods:update','mods:history','mods:rollback','mods:remove','skin:open','skin:save','skin:upload','login:offline','login:ms','logout','avatar:pick','avatar:clear','game:launch','world:metadata','world:sync','social:session:get','social:session:set','social:session:remove'
]);

const eventChannels = new Set([
  'log','progress','transfer','downloads:paused','game:presence','profile:played','closed','p2p:status','p2p:lan-port'
]);

const api = {
  invoke(channel, arg) {
    if (!invokeChannels.has(channel)) return Promise.reject(new Error(`Неизвестная команда: ${String(channel)}`));
    if (channel === 'window:minimize') return appWindow.minimize();
    if (channel === 'window:maximize') return appWindow.maximize();
    if (channel === 'window:restore') return appWindow.unmaximize();
    if (channel === 'window:isMaximized') return appWindow.isMaximized();
    if (channel === 'window:close') return appWindow.close();
    if (channel === 'window:show') return appWindow.show();
    if (channel === 'downloads:pause') return tauriInvoke('pause_downloads');
    if (channel === 'downloads:resume') return tauriInvoke('resume_downloads');
    if (channel === 'pick:java') return openDialog({ multiple: false, directory: false, filters: [{ name: 'Java', extensions: ['exe'] }] });
    if (channel === 'theme:image:pick') return pickImage();
    if (channel === 'avatar:pick') return (async () => {
      const file = await pickImage();
      return file ? tauriInvoke('api', { channel: 'avatar:set', arg: { data: file.url } }) : null;
    })();
    if (channel === 'profile:cover:set') return (async () => {
      const file = await pickImage();
      return file ? tauriInvoke('api', { channel, arg: { id: arg, data: file.url } }) : null;
    })();
    if (channel === 'skin:open') return pickImage().then(file => file?.url ?? null);
    if (channel === 'skin:save') return (async () => {
      const path = await saveDialog({ defaultPath: 'skin.png', filters: [{ name: 'PNG', extensions: ['png'] }] });
      if (!path) return null;
      await writeFile(path, dataUrlToBytes(arg));
      return path;
    })();
    if (channel === 'profile:import') return (async () => {
      const path = await openDialog({ multiple: false, directory: false, filters: [{ name: 'Архив профиля', extensions: ['zip', 'osy'] }] });
      return path ? tauriInvoke('api', { channel, arg: { path } }) : null;
    })();
    if (channel === 'profile:export') return (async () => {
      const path = await saveDialog({ defaultPath: 'profile.zip', filters: [{ name: 'Архив профиля', extensions: ['zip'] }] });
      return path ? tauriInvoke('api', { channel, arg: { id: arg, path } }) : null;
    })();
    if (channel === 'game:launch') {
      if (typeof arg === 'string') return tauriInvoke('launch_profile', { id: arg });
      if (!arg || typeof arg !== 'object' || Array.isArray(arg)) return Promise.reject(new Error('Не выбран игровой профиль.'));
      return tauriInvoke('launch_minecraft', { request: arg });
    }
    if (channel === 'world:sync') return tauriInvoke('sync_friend_world', { pack: arg?.pack ?? arg });
    return tauriInvoke('api', { channel, arg: arg ?? null });
  },
  downloadFiles(files, maxConcurrent = 4) {
    return tauriInvoke('download_files', { files, maxConcurrent });
  },
  launchMinecraft(request) {
    return tauriInvoke('launch_minecraft', { request });
  },
  startHostTunnel(lanPort = null, auth) { return tauriInvoke('start_host_tunnel', { lanPort, ...auth }); },
  connectToFriend(nodeId, auth) { return tauriInvoke('connect_to_friend', { nodeId, ...auth }); },
  launchFriendWorld(details) { return tauriInvoke('launch_friend_world', { pendingId: details.pendingId, localPort: details.localPort, minecraftVersion: details.minecraftVersion }); },
  stopP2pTunnel() { return tauriInvoke('stop_p2p_tunnel'); },
  p2pStatus() { return tauriInvoke('p2p_status'); },
  pingFriend(nodeId) { return tauriInvoke('ping_friend', { nodeId }); },
  window: {
    minimize: () => appWindow.minimize(),
    toggleMaximize: () => appWindow.toggleMaximize(),
    isMaximized: () => appWindow.isMaximized(),
    close: () => appWindow.close(),
    show: () => appWindow.show(),
    onResized(callback) {
      let cancelled = false;
      let unlisten;
      appWindow.onResized(event => callback(event.payload)).then(stop => {
        if (cancelled) stop(); else unlisten = stop;
      }).catch(() => {});
      const dispose = () => { cancelled = true; unlisten?.(); };
      subscriptions.add(dispose);
      return () => { dispose(); subscriptions.delete(dispose); };
    },
  },
  openPath: path => openSystemPath(path),
  openUrl: url => openSystemUrl(url),
  pickImage,
  on(channel, callback) {
    if (!eventChannels.has(channel) || typeof callback !== 'function') return () => {};
    let unlisten;
    let cancelled = false;
    listen(channel, event => callback(event.payload)).then(stop => {
      if (cancelled) stop();
      else unlisten = stop;
    }).catch(() => {});
    const dispose = () => { cancelled = true; unlisten?.(); };
    subscriptions.add(dispose);
    return () => { dispose(); subscriptions.delete(dispose); };
  }
};

window.addEventListener('pagehide', () => {
  for (const dispose of subscriptions) dispose();
  subscriptions.clear();
}, { once: true });

window.osy = api;
