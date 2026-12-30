import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import boundaries from 'eslint-plugin-boundaries';

export default tseslint.config(
  { ignores: ['dist/**', 'legacy/**', 'node_modules/**', 'scripts/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    plugins: { boundaries },
    settings: {
      'boundaries/elements': [
        { type: 'core', pattern: 'src/core/**' },
        { type: 'db', pattern: 'src/db/**' },
        { type: 'workers', pattern: 'src/workers/**' },
        { type: 'store', pattern: 'src/store/**' },
        { type: 'ui', pattern: 'src/{components,features}/**' },
        { type: 'tests', pattern: 'src/tests/**' },
      ],
    },
    rules: {
      'boundaries/element-types': [
        'error',
        {
          default: 'allow',
          rules: [
            {
              from: 'core',
              disallow: ['db', 'store', 'ui', 'workers'],
              message: 'src/core/ harus murni tanpa dependensi UI, store, atau Dexie.',
            },
          ],
        },
      ],
      '@typescript-eslint/no-unused-vars': ['warn', { argsIgnorePattern: '^_' }],
      '@typescript-eslint/no-explicit-any': 'off',
    },
  }
);
