const POPUP_PATH = 'popup.html';
const POPUP_WIDTH = 440;
const POPUP_HEIGHT = 360;

let pendingOpen = null;

function isOurPopupUrl(url) {
  if (typeof url !== 'string' || !url) return false;
  const base = browser.runtime.getURL(POPUP_PATH);
  return url === base || url.startsWith(base + '?') || url.startsWith(base + '#');
}

async function findExistingPopupWindow() {
  if (!browser.windows?.getAll) return null;
  const windows = await browser.windows.getAll({
    populate: true,
    windowTypes: ['popup'],
  });
  return windows.find((win) => win.tabs?.some((t) => isOurPopupUrl(t.url))) || null;
}

async function findExistingPopupTab(windowId) {
  if (!browser.tabs?.query) return null;
  const queryInfo = typeof windowId === 'number' ? { windowId } : {};
  const tabs = await browser.tabs.query(queryInfo);
  return tabs.find((t) => isOurPopupUrl(t.url)) || null;
}

async function computeWindowOptions(sourceWindowId, tabIncognito) {
  const options = {
    incognito: Boolean(tabIncognito),
  };

  if (!browser.windows?.get) return options;

  try {
    const refWin =
      typeof sourceWindowId === 'number'
        ? await browser.windows.get(sourceWindowId)
        : await browser.windows.getLastFocused({ windowTypes: ['normal'] });

    if (refWin) {
      if (typeof refWin.incognito === 'boolean') {
        options.incognito = refWin.incognito;
      }
      if (
        typeof refWin.left === 'number' &&
        typeof refWin.top === 'number' &&
        typeof refWin.width === 'number' &&
        typeof refWin.height === 'number'
      ) {
        options.left = Math.round(
          Math.max(refWin.left + 16, refWin.left + refWin.width - POPUP_WIDTH - 24)
        );
        options.top = Math.round(
          Math.max(refWin.top + 16, refWin.top + 80)
        );
      }
    }
  } catch {
    // Ignore positioning errors and let Firefox choose window placement.
  }

  return options;
}

async function openSearchWindow(tab) {
  const sourceWindowId = typeof tab?.windowId === 'number' ? tab.windowId : undefined;
  const existingWindow = await findExistingPopupWindow();

  if (existingWindow && typeof existingWindow.id === 'number') {
    const updateInfo = { focused: true };
    if (existingWindow.state === 'minimized') {
      updateInfo.state = 'normal';
    }
    await browser.windows.update(existingWindow.id, updateInfo);
    if (typeof sourceWindowId === 'number') {
      browser.runtime
        .sendMessage({ type: 'set-source-window', windowId: sourceWindowId })
        .catch(() => {});
    }
    return;
  }

  const targetUrl = new URL(browser.runtime.getURL(POPUP_PATH));
  if (typeof sourceWindowId === 'number') {
    targetUrl.searchParams.set('windowId', String(sourceWindowId));
  }

  if (browser.windows?.create) {
    const opts = await computeWindowOptions(sourceWindowId, tab?.incognito);
    const createData = {
      url: targetUrl.toString(),
      type: 'popup',
      width: POPUP_WIDTH,
      height: POPUP_HEIGHT,
      allowScriptsToClose: true,
    };

    if (typeof opts.left === 'number' && typeof opts.top === 'number') {
      createData.left = opts.left;
      createData.top = opts.top;
    }
    if (opts.incognito) {
      createData.incognito = true;
    }

    try {
      await browser.windows.create(createData);
      return;
    } catch (err) {
      // Retry without optional positioning/incognito flags in case of WM or private-window restrictions.
      try {
        await browser.windows.create({
          url: targetUrl.toString(),
          type: 'popup',
          width: POPUP_WIDTH,
          height: POPUP_HEIGHT,
          allowScriptsToClose: true,
        });
        return;
      } catch (retryErr) {
        console.warn('windows.create failed, falling back to tabs.create:', err, retryErr);
      }
    }
  }

  const existingTab = await findExistingPopupTab(sourceWindowId);
  if (existingTab && typeof existingTab.id === 'number') {
    await browser.tabs.update(existingTab.id, { active: true });
    return;
  }

  const createTabProps = { url: targetUrl.toString(), active: true };
  if (typeof sourceWindowId === 'number') {
    createTabProps.windowId = sourceWindowId;
  }
  await browser.tabs.create(createTabProps);
}

browser.action.onClicked.addListener((tab) => {
  if (pendingOpen) return;
  pendingOpen = openSearchWindow(tab)
    .catch((err) => {
      console.error('Failed to open Yandex image search window:', err);
    })
    .finally(() => {
      pendingOpen = null;
    });
});
