const fs = require('fs'), path = require('path');
module.exports = [
  ['broken_config', async ({ win, data, wait }) => {
    const look = () => win.webContents.executeJavaScript("({n:state.profiles.length,who:state.account?.name,hello:$('#onboardingDlg').open,text:$('#toasts').textContent})");
    let v; for (let i = 0; i < 40; i++) { v = await look(); if (/восстановлены/.test(v.text)) break; await wait(150); }
    if (v.n !== 3 || v.who !== 'Tester' || v.hello || !/восстановлены из последней копии/.test(v.text)) throw new Error(JSON.stringify(v));
    const files = fs.readdirSync(data); if (!files.some(f => f.startsWith('config.json.broken-')) || JSON.parse(fs.readFileSync(path.join(data, 'config.json'), 'utf8')).profiles.length !== 3) throw new Error(files.join());
  }, 300],
];
