import js from '@eslint/js';
import globals from 'globals';
export default [
  {ignores:['dist/**','.next/**','node_modules/**']},
  {files:['app/**/*.js','lib/**/*.js','worker/**/*.js','scripts/**/*.mjs'],...js.configs.recommended,
   languageOptions:{ecmaVersion:'latest',sourceType:'module',globals:{...globals.node,...globals.browser}},
   rules:{...js.configs.recommended.rules,'no-empty':['error',{allowEmptyCatch:true}]}},
];
