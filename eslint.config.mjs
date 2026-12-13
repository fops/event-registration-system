import stylistic from '@stylistic/eslint-plugin';
import { defineConfig, globalIgnores } from 'eslint/config';
import tseslint from 'typescript-eslint';

/*
 * Biome does the linting and formatting. ESLint runs only for blank-line rules, which Biome
 * cannot express.
 */
const separate = (prev, next) => ({ blankLine: 'always', prev, next });

export default defineConfig(globalIgnores(['dist', '.adminjs', 'coverage']), {
  files: ['**/*.{ts,tsx}'],
  languageOptions: { parser: tseslint.parser },
  plugins: { '@stylistic': stylistic },
  rules: {
    '@stylistic/padding-line-between-statements': [
      'error',
      separate('*', 'return'),
      separate('*', 'throw'),
      separate('*', ['if', 'for', 'try', 'switch', 'while']),
      separate(['if', 'for', 'try', 'switch', 'while'], '*'),
      separate('import', ['const', 'let', 'type', 'function', 'export']),
      separate('*', ['function', 'type', 'class', 'export']),
      separate(['function', 'type', 'class'], '*'),
      { blankLine: 'any', prev: 'export', next: 'export' },
    ],
  },
});
