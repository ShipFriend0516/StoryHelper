import { afterEach, expect, test } from 'vitest';
import { findIssues } from './checkSEO';

afterEach(() => document.body.replaceChildren());

test('누락·공백 alt, 두 번째 제목1부터, 높이 누락을 구분한다', () => {
  document.body.innerHTML = '<h2>A</h2><h2>B</h2><img><img alt=""><img alt=" &nbsp; "><img alt="설명" height="30">';
  const [alt, heading, height] = findIssues(document);
  expect(alt.targets).toEqual(Array.from(document.images).slice(0, 3));
  expect(heading.targets).toEqual([document.querySelectorAll('h2')[1]]);
  expect(height.targets).toHaveLength(3);
});
