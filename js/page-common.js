import { state } from './state.js';
import { applyFilter, restoreScrollState, setupInfiniteScroll, setupStateSaving } from './filter.js';
import { initNavigation } from './navigation.js';
import { initScroll } from './scroll.js';
import { initMenu } from './menu.js';
import { initFavicon } from './favicon-control.js';
import { initFilterFocus } from './filter-focus.js';

document.addEventListener('DOMContentLoaded', async () => {
  const currentPage = window.location.pathname.split('/').pop() || 'index.html';

  // 全ページ共通の初期化
  initNavigation();
  initMenu();
  initFavicon();
  initFilterFocus();

  const isDescriptionPage = currentPage === '2608-1.html';
  const descriptionLanguageButtons = isDescriptionPage
    ? [...document.querySelectorAll('.lang-buttons button')]
    : [];
  descriptionLanguageButtons.forEach(button => { button.disabled = true; });

  try {
    // 言語切り替えUIがあるページで初期化
    if (document.querySelector('.lang-buttons')) {
      const { initLangToggle } = await import('./lang-toggle.js');
      initLangToggle();
    }

    if (isDescriptionPage) {
      try {
        // DESCRIPTION turns the generated work title and description into the artwork.
        await import('../works/2608-1/description.js');
      } catch (error) {
        console.error('Failed to initialize DESCRIPTION:', error);
      }
    }
  } finally {
    descriptionLanguageButtons.forEach(button => { button.disabled = false; });
  }

  const isIndexPage = currentPage === 'index.html' || currentPage === '';

  // インデックスページ固有の処理
  if (isIndexPage && document.getElementById('works-grid')) {
    try {
      const { loadWorks } = await import('./data.js');
      state.data.allWorks = await loadWorks();

      // 無限スクロールと状態保存のセットアップ
      setupInfiniteScroll();
      setupStateSaving();

      // スクロール状態の復元（戻るボタンなど）
      const restored = restoreScrollState();

      if (!restored) {
        // 戻る操作でない場合は、URLパラメータを確認
        const urlParams = new URLSearchParams(window.location.search);
        const filterParam = urlParams.get('filter') || 'all';
        applyFilter(filterParam, true);
      }
    } catch (error) {
      console.error('Failed to load works:', error);
    }
  }

  // ヘッダースクロールは header があるページのみ
  if (document.querySelector('.header')) {
    initScroll();
  }
});
