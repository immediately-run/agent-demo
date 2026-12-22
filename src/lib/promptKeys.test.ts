import { describe, expect, it } from 'vitest';
import { isSubmitKey } from './promptKeys';

describe('isSubmitKey', () => {
  it('sends on a plain Enter', () => {
    expect(isSubmitKey({ key: 'Enter', shiftKey: false, isComposing: false })).toBe(true);
  });
  it('keeps Shift+Enter as a newline', () => {
    expect(isSubmitKey({ key: 'Enter', shiftKey: true, isComposing: false })).toBe(false);
  });
  it('does not send while an IME composition is being committed', () => {
    expect(isSubmitKey({ key: 'Enter', shiftKey: false, isComposing: true })).toBe(false);
  });
  it('ignores every other key', () => {
    for (const key of ['a', ' ', 'Tab', 'Escape']) {
      expect(isSubmitKey({ key, shiftKey: false, isComposing: false })).toBe(false);
    }
  });
});
