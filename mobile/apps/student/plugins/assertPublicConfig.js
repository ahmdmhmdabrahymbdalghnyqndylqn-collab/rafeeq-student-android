const { Buffer } = require('node:buffer');
// Expo includes EXPO_PUBLIC_ values in the bundle. Reject accidental privileged
// keys at configuration time, before Metro builds a package.
module.exports = function assertPublicConfig(env) {
  for (const [name, value] of Object.entries(env)) {
    if (!name.startsWith('EXPO_PUBLIC_') || !value) continue;
    if (/SERVICE_ROLE|PRIVATE_KEY|CLIENT_SECRET|ADMIN_TOKEN|OPENAI_API_KEY|GEMINI_API_KEY|CLOUDFLARE_API_TOKEN/.test(name) ||
        /^(sb_secret_|sk-(proj-|svcacct-)?[a-zA-Z0-9_-]{20,}|-----BEGIN [A-Z ]*PRIVATE KEY)/.test(value.trim())) {
      throw new Error('Private credentials must stay on the server. Check ' + name);
    }
    if (name === 'EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY' && !/^sb_publishable_[\w-]+$/.test(value)) {
      let role;
      try { role = JSON.parse(Buffer.from(value.split('.')[1], 'base64url').toString('utf8')).role; }
      catch { role = null; }
      if (role !== 'anon') throw new Error('Expected a Supabase publishable or legacy anon key.');
    }
  }
};
