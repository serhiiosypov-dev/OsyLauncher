import { createClient } from '@supabase/supabase-js';
import './api.js';

// The existing UI scripts remain plain browser JavaScript. Import them in
// dependency order after installing the Tauri compatibility bridge.
window.supabase = { createClient };
await import('../i18n.js');
await import('../social-config.js');
await import('../social.js');
await import('../app.js');
