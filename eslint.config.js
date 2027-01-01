import js from '@eslint/js';
import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';

export default [
  { ignores: ['dist', 'convex/_generated', '.convex', '.claude'] },
  js.configs.recommended,
  {
    files: ['**/*.{js,jsx}'],
    languageOptions: {
      globals: { ...globals.browser },
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
  },
  // Convex functions read their settings, such as the API key, from the server's environment.
  { files: ['convex/**/*.js'], languageOptions: { globals: { process: 'readonly' } } },
  { files: ['src/**/*.{js,jsx}'], ...reactHooks.configs.flat.recommended },
  { files: ['src/**/*.jsx'], ...reactRefresh.configs.vite },
  {
    // The simulation must be repeatable and independent of the interface.
    files: ['src/sim/**/*.js'],
    rules: {
      'no-restricted-properties': [
        'error',
        { object: 'Math', property: 'random', message: 'Use the seeded generator in rng.js.' },
      ],
      'no-restricted-imports': ['error', { patterns: ['react*', 'convex*', '../canvas/*', '../components/*'] }],
    },
  },
];
