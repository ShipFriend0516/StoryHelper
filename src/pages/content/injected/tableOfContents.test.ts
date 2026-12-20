import { afterEach, expect, test, vi } from 'vitest';
import { updateToc } from './tableOfContents';

afterEach(() => {
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

test.each([
  '<p>목차</p><a href="#a">직접 작성</a>',
  '<div class="toc">직접 작성</div>',
  '<ol><li><a href="#a">직접 작성</a></li></ol>',
  '<p><a href="#a">첫째</a><a href="#b">둘째</a></p>',
])('기존 목차와 본문을 그대로 보존한다: %s', html => {
  document.body.innerHTML = html + '<h2 id="a">본문</h2><h3 id="b">상세</h3>';
  const before = document.body.innerHTML;
  expect(updateToc(document)).toBe('toc_exists');
  expect(document.body.innerHTML).toBe(before);
});

test('빈 제목과 인용문만 있으면 본문을 변경하지 않는다', () => {
  document.body.innerHTML = '<h2> </h2><blockquote><h3>인용문</h3></blockquote>';
  expect(updateToc(document)).toBe('toc_empty');
  expect(document.querySelector('[id]')).toBeNull();
});

test('저장 후 제목 수정과 반복 생성에도 기존 앵커와 단일 목차를 유지한다', () => {
  vi.spyOn(chrome.i18n, 'getMessage').mockReturnValue('목차');
  document.body.innerHTML = '<p id="storyhelper-section-1">소개</p><h2 id="기존">제목</h2><h3>제목</h3><h4>제목</h4>';
  updateToc(document);
  const saved = document.body.innerHTML;
  document.body.innerHTML = saved;
  updateToc(document);
  expect(document.body.innerHTML).toBe(saved);
  document.querySelector('h3').textContent = '<새 제목>';
  updateToc(document);
  expect(document.querySelectorAll('[data-storyhelper="toc"]')).toHaveLength(1);
  const links = document.querySelectorAll('a');
  expect(links).toHaveLength(3);
  expect(links[1].textContent).toBe('<새 제목>');
  expect(document.querySelector('h2').id).toBe('기존');
  links.forEach((link, i) => {
    expect(document.getElementById(decodeURIComponent(link.hash.slice(1)))).toBe(
      document.querySelectorAll('h2,h3,h4')[i],
    );
  });
});

test('복제된 자동 목차는 합치되 직접 추가한 문단은 삭제하지 않는다', () => {
  vi.spyOn(chrome.i18n, 'getMessage').mockReturnValue('목차');
  document.body.innerHTML = '<h2>제목</h2>';
  updateToc(document);
  document.body.prepend(document.querySelector('.storyhelper-toc').cloneNode(true));
  updateToc(document);
  expect(document.querySelectorAll('.storyhelper-toc')).toHaveLength(1);
  document.querySelector('.storyhelper-toc').insertAdjacentHTML('beforeend', '<p>추가한 문단</p>');
  const before = document.body.innerHTML;
  expect(updateToc(document)).toBe('toc_exists');
  expect(document.body.innerHTML).toBe(before);
});

test('주석과 맨 위로 이동 링크만 있는 글에도 목차를 추가한다', () => {
  vi.spyOn(chrome.i18n, 'getMessage').mockReturnValue('목차');
  document.body.innerHTML = '<h2>본문</h2><a href="#note">주석</a><a href="#top">맨 위로</a>';
  updateToc(document);
  expect(document.querySelectorAll('.storyhelper-toc')).toHaveLength(1);
});

test('티스토리에서 비공개 저장 후 b 태그로 복원된 목차를 제자리에서 갱신한다', () => {
  vi.spyOn(chrome.i18n, 'getMessage').mockReturnValue('목차');
  document.body.innerHTML = `
    <p>소개</p>
    <div class="storyhelper-toc" data-storyhelper="toc"><b>목차</b>
      <ul data-ke-list-type="disc"><li><a href="#trip" data-mce-href="#trip">여행</a></li></ul>
    </div>
    <h2 id="trip" data-ke-size="size26">제주 올레길 걷기</h2>`;
  updateToc(document);
  expect(document.querySelectorAll('[data-storyhelper="toc"]')).toHaveLength(1);
  expect(document.querySelector('p + .storyhelper-toc a').textContent).toBe('제주 올레길 걷기');
  expect(document.querySelector('a').getAttribute('href')).toBe('#trip');
});
