import { TableOfContents } from './components/SVG';
import { getEditorDocument, getEditorToolbarAnchor } from '@root/utils/dom/utilDOM';
import { createToolbarButton } from '@pages/content/util/toolbar';
import { isFeatureEnabled } from '@src/shared/utils/features';

const marker = 'div[data-storyhelper="toc"]';
const tocLabel = /^(목\s*차|차례|table of contents|contents|toc)\s*[:：]?$/i;

function hasManualToc(body: HTMLElement) {
  if (
    body.querySelector(
      '#toc, .toc, .storyhelper-toc, .table-of-contents, #table-of-contents, [data-toc], nav[aria-label="목차"]',
    )
  ) {
    return true;
  }
  const labels = body.querySelectorAll('h1,h2,h3,h4,h5,h6,p,strong,b,summary,caption,span');
  if (Array.from(labels).some(label => tocLabel.test(label.textContent?.trim() ?? ''))) return true;
  // Footnotes and back-to-top links are not a table of contents.
  const targets = new Set(Array.from(body.querySelectorAll('h2[id],h3[id],h4[id]'), heading => '#' + heading.id));
  const anchors = Array.from(body.querySelectorAll('a[href^="#"]'));
  return (
    anchors.some(link => link.closest('nav,ul,ol') && !link.closest('.footnotes, [role="doc-endnotes"]')) ||
    anchors.filter(link => targets.has(link.getAttribute('href'))).length >= 2
  );
}

function isGeneratedList(block: Element) {
  const [label, list] = Array.from(block.children);
  // Tistory serializes a strong label as b when saving a post.
  if (block.children.length !== 2 || !label.matches('strong, b') || list.tagName !== 'UL') return false;
  if (block.querySelector('img,video,iframe,table,figure')) return false;
  const links = Array.from(list.querySelectorAll('li > a[href^="#"]'));
  const expected = label.textContent + links.map(link => link.textContent).join('');
  return links.length > 0 && expected.replace(/\s/g, '') === block.textContent.replace(/\s/g, '');
}

export function updateToc(post: Document) {
  const body = post.body;
  const existing = Array.from(body.querySelectorAll(marker));
  // TinyMCE can put a newly typed paragraph inside the generated wrapper.
  // Only replace blocks that still contain just our label and linked list.
  if (existing.some(block => !isGeneratedList(block))) return 'toc_exists';
  if (!existing.length && hasManualToc(body)) return 'toc_exists';

  const headings = Array.from(body.querySelectorAll('h2,h3,h4')).filter(
    heading =>
      heading.textContent?.trim() && !heading.closest(marker + ',pre,blockquote,figure,[contenteditable="false"]'),
  );
  if (!headings.length) return 'toc_empty';

  const toc = post.createElement('div');
  toc.dataset.storyhelper = 'toc';
  toc.className = 'storyhelper-toc';
  const label = post.createElement('strong');
  label.textContent = chrome.i18n.getMessage('toc_label');
  const list = post.createElement('ul');
  toc.append(label, list);
  const firstLevel = Math.min(...headings.map(heading => Number(heading.tagName.slice(1))));
  let nextId = 1;
  for (const heading of headings) {
    if (!heading.id || post.getElementById(heading.id) !== heading) {
      while (post.getElementById('storyhelper-section-' + nextId)) nextId++;
      heading.id = 'storyhelper-section-' + nextId++;
    }
    const item = post.createElement('li');
    const indent = Number(heading.tagName.slice(1)) - firstLevel;
    if (indent) item.style.marginLeft = indent * 1.25 + 'em';
    const link = post.createElement('a');
    link.setAttribute('href', '#' + encodeURIComponent(heading.id));
    link.textContent = heading.textContent.trim();
    item.append(link);
    list.append(item);
  }

  if (existing.length === 1 && existing[0].isEqualNode(toc)) return;
  if (existing.length) {
    existing[0].replaceWith(toc);
    existing.slice(1).forEach(duplicate => duplicate.remove());
  } else {
    body.prepend(toc);
  }
  // TinyMCE records a non-typing undo step for a replacement input.
  body.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertReplacementText' }));
}

export default async function tableOfContents() {
  if (!(await isFeatureEnabled('func_6'))) return;
  const anchor =
    document.getElementById('sh-image-sizer-btn') ?? document.getElementById('altTager') ?? getEditorToolbarAnchor();
  if (!anchor || document.getElementById('sh-toc')) return;
  const button = createToolbarButton(anchor, {
    id: 'sh-toc',
    icon: TableOfContents,
    tooltip: chrome.i18n.getMessage('feature_toc'),
    onClick: () => {
      const post = getEditorDocument();
      if (!post?.body) return;
      const message = updateToc(post);
      if (message) window.alert(chrome.i18n.getMessage(message));
    },
  });
  const control = button.querySelector('button');
  control.type = 'button';
  control.setAttribute('aria-label', chrome.i18n.getMessage('feature_toc'));
}
