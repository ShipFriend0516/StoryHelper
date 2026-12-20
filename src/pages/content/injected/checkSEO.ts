import { isFeatureEnabled } from '@src/shared/utils/features';
import { debounce } from '@pages/content/util/optimize';
import { create$, getEditorDocument, getEditorImages } from '@root/utils/dom/utilDOM';
import { showReviewPrompt, shouldShowReviewPrompt } from '@pages/content/injected/reviewPrompt';

const checkSEO = async () => {
  let hasCountedSuccessThisSession = false;
  let hasShownReviewPromptThisSession = false;
  if (!(await isFeatureEnabled('func_4'))) return;

  const post = getEditorDocument();
  if (!post?.body) return;
  const OPTIMIZED_SVG =
    '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-badge-check-icon lucide-badge-check"><path d="M3.85 8.62a4 4 0 0 1 4.78-4.77 4 4 0 0 1 6.74 0 4 4 0 0 1 4.78 4.78 4 4 0 0 1 0 6.74 4 4 0 0 1-4.77 4.78 4 4 0 0 1-6.75 0 4 4 0 0 1-4.78-4.77 4 4 0 0 1 0-6.76Z"/><path d="m9 12 2 2 4-4"/></svg>';
  const NOT_OPTIMIZED_SVG =
    '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-triangle-alert-icon lucide-triangle-alert"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/></svg>';
  const OPTIMIZED_BG = 'linear-gradient(135deg, #e8f5e9 0%, #c8e6c9 100%)';
  const NOT_OPTIMIZED_BG = 'linear-gradient(135deg, #ffebee 0%, #ffcdd2 100%)';
  const OPTIMIZED_BORDER = '#7d9b76';
  const NOT_OPTIMIZED_BORDER = '#e57373';

  const alertBoxStyle = {
    position: 'fixed',
    bottom: '80px',
    right: '20px',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'flex-start',
    gap: '8px',
    background: OPTIMIZED_BG,
    color: '#2e5a2e',
    padding: '12px 16px',
    borderRadius: '12px',
    fontWeight: '600',
    zIndex: '9999',
    fontSize: '13px',
    visibility: 'hidden',
    boxShadow: '0 4px 20px rgba(0, 0, 0, 0.1)',
    border: `1px solid ${OPTIMIZED_BORDER}`,
    backdropFilter: 'blur(10px)',
    transition: 'all 0.3s ease',
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    lineHeight: '1.5',
    maxWidth: '320px',
  };

  const alertBox = create$('div', {
    style: alertBoxStyle,
    innerHTML: `${OPTIMIZED_SVG} ${chrome.i18n.getMessage('seo_optimized')}`,
  });
  alertBox.title = chrome.i18n.getMessage('seo_checking_tooltip');
  document.body.appendChild(alertBox);

  let highlight: Animation | undefined;
  const lastTargets = new Map<string, Element>();
  const checkSEOOptimize = async () => {
    const isEditorEmpty =
      post.body.textContent?.trim().length === 0 &&
      post.body.getElementsByTagName('img').length === 0 &&
      post.body.querySelectorAll('h1, h2, h3, h4, h5, h6').length === 0;

    if (isEditorEmpty) {
      alertBox.style.visibility = 'hidden';
      alertBox.replaceChildren();
      lastTargets.clear();
      hasCountedSuccessThisSession = false;
      return;
    }

    const issues = findIssues(post);
    for (const [key, target] of lastTargets) {
      if (!issues.some(issue => issue.key === key && issue.targets.includes(target))) lastTargets.delete(key);
    }
    if (issues.length) {
      alertBox.style.visibility = 'visible';
      alertBox.replaceChildren();
      for (const { key, targets } of issues) {
        const button = document.createElement('button');
        button.type = 'button';
        button.style.cssText =
          'display:flex;align-items:center;gap:8px;border:0;background:transparent;color:inherit;font:inherit;text-align:left;cursor:pointer;padding:3px 0;text-decoration:underline;text-underline-offset:3px';
        button.innerHTML = NOT_OPTIMIZED_SVG;
        button.append(chrome.i18n.getMessage(key) + ' (' + targets.length + ')');
        button.title = chrome.i18n.getMessage('seo_jump');
        button.onclick = () => {
          // Recheck before jumping: edits can arrive during the debounce window.
          const current = findIssues(post).find(issue => issue.key === key);
          if (!current) return;
          const previous = current.targets.indexOf(lastTargets.get(key));
          const target = current.targets[(previous + 1) % current.targets.length];
          lastTargets.set(key, target);
          highlight?.cancel();
          highlight = focusIssue(post, target);
        };
        alertBox.append(button);
      }
      alertBox.style.background = NOT_OPTIMIZED_BG;
      alertBox.style.borderColor = NOT_OPTIMIZED_BORDER;
      alertBox.style.color = '#c62828';
      hasCountedSuccessThisSession = false;
    } else {
      alertBox.style.visibility = 'visible';
      alertBox.innerHTML = `
        <div style="display: flex; align-items: center; gap: 8px;">
          ${OPTIMIZED_SVG}
          <span>${chrome.i18n.getMessage('seo_optimized')}</span>
        </div>
      `;
      alertBox.style.background = OPTIMIZED_BG;
      alertBox.style.borderColor = OPTIMIZED_BORDER;
      alertBox.style.color = '#2e5a2e';

      if (!hasCountedSuccessThisSession) {
        hasCountedSuccessThisSession = true;
        const storageResult = await chrome.storage.local.get('seo_success_count');
        const currentCount = storageResult.seo_success_count || 0;
        await chrome.storage.local.set({ seo_success_count: currentCount + 1 });

        if (!hasShownReviewPromptThisSession && (await shouldShowReviewPrompt())) {
          hasShownReviewPromptThisSession = true;
          showReviewPrompt();
        }
      }
    }
  };

  checkSEOOptimize();
  const scheduleCheck = debounce(checkSEOOptimize, 300);
  post.addEventListener('input', scheduleCheck);
  const observer = new MutationObserver(scheduleCheck);
  observer.observe(post.body, {
    childList: true,
    subtree: true,
    characterData: true,
    attributeFilter: ['alt', 'height'],
  });
};

export function findIssues(post: Document) {
  const images = getEditorImages(post);
  const headings = Array.from(post.body.querySelectorAll('h2'));
  const issues: { key: string; targets: Element[] }[] = [
    { key: 'seo_missing_alt', targets: images.filter(img => !img.alt.trim()) },
    { key: 'seo_multiple_h1', targets: headings.slice(1) },
    { key: 'seo_fixed_image_height', targets: images.filter(img => !img.hasAttribute('height') || img.height <= 0) },
  ];
  return issues.filter(issue => issue.targets.length);
}

function focusIssue(post: Document, target: Element) {
  post.body.focus({ preventScroll: true });
  const range = post.createRange();
  if (target.tagName === 'IMG') {
    range.selectNode(target);
  } else {
    range.selectNodeContents(target);
    range.collapse(true);
  }
  const selection = post.getSelection();
  selection?.removeAllRanges();
  selection?.addRange(range);
  target.scrollIntoView({ block: 'center', inline: 'nearest' });
  return target.animate?.([{ outline: '3px solid #c62828' }, { outline: '3px solid transparent' }], 1500);
}

export default checkSEO;
