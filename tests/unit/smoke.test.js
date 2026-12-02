import { describe, it, expect } from 'vitest';
import { VERSION } from '../../src/version.js';

describe('smoke', () => {
  it('VERSION is semver', () => {
    expect(VERSION).toMatch(/^\d+\.\d+\.\d+$/);
  });
});
