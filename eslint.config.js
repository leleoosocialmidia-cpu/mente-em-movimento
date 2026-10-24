// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    // Edge Functions rodam em Deno (imports npm:); são verificadas pelos testes e pelo runtime local.
    ignores: ['dist/*', 'supabase/functions/*', 'public/sw.js'],
  },
]);
