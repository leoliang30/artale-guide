import { describe, expect, it } from 'vitest';
import { href, links, pageFromHash } from './navigation';

describe('Pages navigation', () => {
  it('recognizes all 14 routes and preserves the same document path', () => {
    expect(new Set(links.map(({ id }) => id)).size).toBe(14);
    for (const { id } of links) {
      const url = new URL(href(id), 'https://example.com/artale-guide/');
      expect(url.pathname).toBe('/artale-guide/');
      expect(pageFromHash(url.hash)).toBe(id);
    }
  });

  it('reads the route with a query and defaults safely for unknown hashes', () => {
    expect(pageFromHash('#/leveling?level=25')).toBe('leveling');
    expect(pageFromHash('#/invalid')).toBe('home');
    expect(pageFromHash('')).toBe('home');
  });
});
