async function keepYard(id) {
  const world = window.osyGame.packWorld(id); if (!world) return false;
  try { return await api.invoke('yard:keep', { id, world }); } catch { return false; }
}
async function loadYard(id) {
  const world = await api.invoke('yard:load', id).catch(() => null); if (!world) return false;
  const open = window.osyGame.current(); if (open && !open.guest && open.id === id) window.osyGame.close();
  try { window.osyGame.unpackWorld(id, world); return true; } catch (error) { say(window.osyT(error.message)); return false; }
}
async function reviveYards() {
  const saved = new Set(await api.invoke('yard:list').catch(() => []));
  for (const id of [...state.profiles.map(p => p.id), 'osy']) if (saved.has(id) && !window.osyGame.hasWorld(id)) await loadYard(id);
  setTimeout(async () => { for (const { id } of [...state.profiles]) if (window.osyGame.current()?.id !== id) { await keepYard(id); await new Promise(resolve => setTimeout(resolve, 200)); } }, 20000);
}
