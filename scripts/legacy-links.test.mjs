import test from 'node:test';
import assert from 'node:assert/strict';
import { legacyHomeUrl, legacyPlannerUrl } from '../guild/legacy-links.mjs';

const base = 'https://jakeuj.com/wow-forever-professions/';

test('舊方案轉址保留階段、路線及原始查詢字串', () => {
  for (const hash of ['#plan=crafting', '#plan=gathering&stage=final', '#plan=paladin&route=warlock', '#plan=paladin&route=warlock-alchemy']) {
    const suffix = `?ref=%2F&source=bahamut${hash}`;
    assert.equal(legacyPlannerUrl(`${base}${suffix}`), `${base}professions/${suffix}`);
  }
});

test('舊專業區段轉到相同錨點，index.html 與本機根目錄也可使用', () => {
  for (const anchor of ['plans', 'legacy', 'principles', 'sources']) {
    assert.equal(legacyPlannerUrl(`${base}index.html#${anchor}`), `${base}professions/#${anchor}`);
  }
  assert.equal(legacyPlannerUrl('http://localhost:8765/#plan=balanced'), 'http://localhost:8765/professions/#plan=balanced');
});

test('公會區段連至新公會頁並保留查詢字串和錨點', () => {
  for (const anchor of ['guild', 'about', 'announcements', 'overview', 'join']) {
    assert.equal(legacyHomeUrl(`${base}index.html?source=bahamut#${anchor}`),
      `${base}guild/?source=bahamut#${anchor}`);
  }
  assert.equal(legacyHomeUrl('http://localhost:8765/#join'), 'http://localhost:8765/guild/#join');
});

test('首頁工具、一般查詢和舊專業分享連結仍可使用', () => {
  for (const suffix of ['', '?source=bahamut', '#tools', '#top', '#unknown', '#notplan=crafting']) {
    assert.equal(legacyHomeUrl(`${base}${suffix}`), null);
  }
  assert.equal(legacyHomeUrl(`${base}?source=bahamut#plan=crafting`),
    `${base}professions/?source=bahamut#plan=crafting`);
});
