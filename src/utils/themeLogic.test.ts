import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyThemeToElement,
  DEFAULT_THEME_MODE,
  getNextThemeMode,
  getThemeToggleMeta,
  loadThemePreference,
  normalizeThemeMode,
  saveThemePreference,
  THEME_STORAGE_KEY,
} from './themeLogic.ts';

test('normalizeThemeMode defaults to dark and recognizes light', () => {
  assert.equal(DEFAULT_THEME_MODE, 'dark');
  assert.equal(normalizeThemeMode('light'), 'light');
  assert.equal(normalizeThemeMode('LIGHT'), 'light');
  assert.equal(normalizeThemeMode('dark'), 'dark');
  assert.equal(normalizeThemeMode(null), 'dark');
  assert.equal(normalizeThemeMode(undefined), 'dark');
  assert.equal(normalizeThemeMode('sepia'), 'dark');
});

test('loadThemePreference and saveThemePreference persist under bora_crm_theme', () => {
  const map = new Map<string, string>();
  const mockStorage = {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, val: string) => {
      map.set(key, val);
    },
  };

  assert.equal(loadThemePreference(mockStorage), 'dark');
  saveThemePreference('light', mockStorage);
  assert.equal(map.get(THEME_STORAGE_KEY), 'light');
  assert.equal(loadThemePreference(mockStorage), 'light');

  saveThemePreference('dark', mockStorage);
  assert.equal(map.get(THEME_STORAGE_KEY), 'dark');
  assert.equal(loadThemePreference(mockStorage), 'dark');
});

test('getNextThemeMode and getThemeToggleMeta provide accessible labels in PT-BR', () => {
  assert.equal(getNextThemeMode('dark'), 'light');
  assert.equal(getNextThemeMode('light'), 'dark');

  const darkMeta = getThemeToggleMeta('dark');
  assert.equal(darkMeta.nextTheme, 'light');
  assert.equal(darkMeta.tooltip, 'Alternar para Tema Claro');

  const lightMeta = getThemeToggleMeta('light');
  assert.equal(lightMeta.nextTheme, 'dark');
  assert.equal(lightMeta.tooltip, 'Alternar para Tema Escuro');
});

test('applyThemeToElement toggles dark class and sets data-theme attribute', () => {
  const classes = new Set<string>();
  const attrs = new Map<string, string>();
  const fakeRoot = {
    classList: {
      toggle: (token: string, force?: boolean) => {
        if (force === true) classes.add(token);
        else if (force === false) classes.delete(token);
        else if (classes.has(token)) classes.delete(token);
        else classes.add(token);
      },
    },
    setAttribute: (name: string, value: string) => {
      attrs.set(name, value);
    },
  };

  applyThemeToElement('dark', fakeRoot);
  assert.equal(classes.has('dark'), true);
  assert.equal(attrs.get('data-theme'), 'dark');

  applyThemeToElement('light', fakeRoot);
  assert.equal(classes.has('dark'), false);
  assert.equal(attrs.get('data-theme'), 'light');
});
