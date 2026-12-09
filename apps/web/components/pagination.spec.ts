import { describe, expect, it } from 'vitest';
import { pageWindow } from './pagination';

describe('pageWindow', () => {
  it('shows every page when there are only a few', () => {
    expect(pageWindow(1, 5)).toEqual([1, 2, 3, 4, 5]);
  });

  it('keeps first, last and neighbours with gaps for long lists', () => {
    expect(pageWindow(137, 274)).toEqual([1, 'gap', 136, 137, 138, 'gap', 274]);
  });

  it('starts and ends without a leading or trailing gap', () => {
    expect(pageWindow(1, 274)).toEqual([1, 2, 'gap', 274]);
    expect(pageWindow(274, 274)).toEqual([1, 'gap', 273, 274]);
  });

  it('shows a single skipped page instead of an ellipsis', () => {
    expect(pageWindow(4, 20)).toEqual([1, 2, 3, 4, 5, 'gap', 20]);
  });

  it('never repeats a page number', () => {
    expect(pageWindow(2, 3)).toEqual([1, 2, 3]);
  });
});
