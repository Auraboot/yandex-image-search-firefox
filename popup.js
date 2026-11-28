const file = document.getElementById('file');
const pick = document.getElementById('pick');
const drop = document.getElementById('drop');
const nameBox = document.getElementById('fileName');
const errorBox = document.getElementById('error');
const url = document.getElementById('url');
const go = document.getElementById('go');
const cancel = document.getElementById('cancel');
const searchForm = document.getElementById('searchForm');

const YANDEX_ORIGIN = 'https://yandex.com/*';
const IMAGE_EXT_RE = /\.(png|jpe?g|gif|webp|bmp|avif|svg|ico|tiff?|jfif|heic|heif)$/i;

let chosenFile = null;
let isSubmitting = false;
let dragDepth = 0;
let hasYandexPermission = true;
let sourceWindowId = parseWindowId(new URLSearchParams(window.location.search).get('windowId'));

function parseWindowId(raw) {
  if (!raw) return undefined;
  const parsed = Number(raw);
  return Number.isInteger(parsed) && parsed >= 0 ? parsed : undefined;
}

function isImageFile(candidate) {
  if (!candidate) return false;
  if (typeof candidate.type === 'string' && candidate.type.startsWith('image/')) {
    return true;
  }
  if (
    (!candidate.type || candidate.type === 'application/octet-stream') &&
    typeof candidate.name === 'string'
  ) {
    return IMAGE_EXT_RE.test(candidate.name);
  }
  return false;
}

function normalizeHttpUrl(raw) {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    return null;
  }
  return null;
}

function showError(message) {
  errorBox.textContent = message;
}

function clearError() {
  errorBox.textContent = '';
}

function updateSubmitVisibility() {
  go.style.display = url.value.trim() || chosenFile ? 'inline-block' : 'none';
}

function choose(candidate) {
  if (!candidate) return;
  if (!isImageFile(candidate)) {
    showError('Выберите файл изображения (PNG, JPG, WebP и т.д.).');
    return;
  }
  chosenFile = candidate;
  url.value = '';
  clearError();
  nameBox.textContent = candidate.name || 'Изображение из буфера';
  updateSubmitVisibility();
  go.focus();
}

function setUrlFromText(raw) {
  const normalized = normalizeHttpUrl(raw.trim());
  if (!normalized) return false;
  url.value = normalized;
  chosenFile = null;
  nameBox.textContent = '';
  clearError();
  updateSubmitVisibility();
  go.focus();
  return true;
}

function extractDroppedUrl(dataTransfer) {
  if (!dataTransfer) return '';
  const uriList = dataTransfer.getData('text/uri-list');
  if (uriList) {
    const firstUri = uriList
      .split(/\r?\n/)
      .map((line) => line.trim())
      .find((line) => line && !line.startsWith('#'));
    if (firstUri) return firstUri;
  }
  return dataTransfer.getData('text/plain')?.trim() || '';
}

function handleDropData(dataTransfer) {
  if (!dataTransfer) return;
  const droppedFile = dataTransfer.files?.[0];
  if (droppedFile) {
    choose(droppedFile);
    return;
  }
  const droppedUrl = extractDroppedUrl(dataTransfer);
  if (droppedUrl && !setUrlFromText(droppedUrl)) {
    showError('Перетащите файл изображения или ссылку http(s) на картинку.');
  }
}

async function openResultTab(resultUrl) {
  let targetWindowId;
  if (typeof sourceWindowId === 'number' && browser.windows?.get) {
    try {
      const sourceWin = await browser.windows.get(sourceWindowId);
      if (sourceWin?.type === 'normal') {
        targetWindowId = sourceWin.id;
      }
    } catch {
      targetWindowId = undefined;
    }
  }

  let createdTab;
  try {
    const createProps = { url: resultUrl, active: true };
    if (typeof targetWindowId === 'number') {
      createProps.windowId = targetWindowId;
    }
    createdTab = await browser.tabs.create(createProps);
  } catch {
    if (browser.windows?.create) {
      await browser.windows.create({ url: resultUrl, type: 'normal', focused: true });
      return;
    }
    throw new Error('Не удалось открыть вкладку с результатами поиска.');
  }

  if (typeof createdTab?.windowId === 'number' && browser.windows?.update) {
    try {
      await browser.windows.update(createdTab.windowId, { focused: true });
    } catch {
      // Non-fatal if focusing the browser window fails.
    }
  }
}

async function closeSelf() {
  try {
    if (browser.windows?.getCurrent && browser.windows?.remove) {
      const currentWin = await browser.windows.getCurrent();
      if (currentWin?.type === 'popup' && typeof currentWin.id === 'number') {
        await browser.windows.remove(currentWin.id);
        return;
      }
    }
    if (browser.tabs?.getCurrent && browser.tabs?.remove) {
      const currentTab = await browser.tabs.getCurrent();
      if (typeof currentTab?.id === 'number') {
        await browser.tabs.remove(currentTab.id);
        return;
      }
    }
  } catch (err) {
    console.warn('Failed to close extension window via WebExtension API:', err);
  }
  window.close();
}

function buildYandexResultUrl(data) {
  const params = data?.blocks?.find(
    (b) =>
      b.name?.block === 'b-page_type_search-by-image__link' ||
      b.block === 'b-page_type_search-by-image__link'
  )?.params;

  if (!params) {
    throw new Error(
      'В ответе Яндекса нет блока поиска: ' + JSON.stringify(data).slice(0, 180)
    );
  }

  // Current Yandex API returns cbirId (not params.url). Build the results URL from that ID.
  if (params.cbirId) {
    return (
      'https://yandex.com/images/search?cbir_id=' +
      encodeURIComponent(params.cbirId) +
      '&rpt=imageview'
    );
  }
  if (params.url) {
    return params.url.startsWith('http')
      ? params.url
      : 'https://yandex.com/images/search?' + params.url.replace(/^\?/, '');
  }
  if (params.originalImageUrl) {
    return (
      'https://yandex.com/images/search?rpt=imageview&url=' +
      encodeURIComponent(params.originalImageUrl)
    );
  }
  throw new Error('Яндекс не вернул cbirId или ссылку на результаты.');
}

if (typeof browser !== 'undefined') {
  browser.runtime?.onMessage?.addListener((message) => {
    if (message?.type === 'set-source-window' && typeof message.windowId === 'number') {
      sourceWindowId = message.windowId;
    }
  });

  if (browser.permissions?.contains) {
    browser.permissions
      .contains({ origins: [YANDEX_ORIGIN] })
      .then((granted) => {
        hasYandexPermission = Boolean(granted);
      })
      .catch(() => {});
  }
}

file.addEventListener('change', () => {
  const selected = file.files?.[0];
  if (selected) {
    choose(selected);
    file.value = '';
  }
});

pick.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    file.click();
  }
});

url.addEventListener('input', () => {
  clearError();
  if (url.value.trim()) {
    chosenFile = null;
    nameBox.textContent = '';
  }
  updateSubmitVisibility();
});

document.addEventListener('dragenter', (e) => {
  e.preventDefault();
  dragDepth += 1;
  drop.classList.add('over');
});

document.addEventListener('dragover', (e) => {
  e.preventDefault();
});

document.addEventListener('dragleave', (e) => {
  e.preventDefault();
  dragDepth = Math.max(0, dragDepth - 1);
  if (dragDepth === 0) {
    drop.classList.remove('over');
  }
});

document.addEventListener('drop', (e) => {
  e.preventDefault();
  dragDepth = 0;
  drop.classList.remove('over');
  handleDropData(e.dataTransfer);
});

document.addEventListener('paste', (e) => {
  const items = [...(e.clipboardData?.items || [])];
  const imageItem = items.find((item) => item.type.startsWith('image/'));
  if (imageItem) {
    e.preventDefault();
    const pastedFile = imageItem.getAsFile();
    if (pastedFile) {
      choose(pastedFile);
    }
    return;
  }

  const pastedFile = [...(e.clipboardData?.files || [])].find((candidate) =>
    isImageFile(candidate)
  );
  if (pastedFile) {
    e.preventDefault();
    choose(pastedFile);
    return;
  }

  if (document.activeElement !== url) {
    const text = e.clipboardData?.getData('text/plain');
    if (text && setUrlFromText(text)) {
      e.preventDefault();
    }
  }
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    e.preventDefault();
    closeSelf();
  }
});

cancel.addEventListener('click', () => {
  closeSelf();
});

searchForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (isSubmitting) return;
  clearError();

  const address = url.value.trim();
  if (address) {
    const normalized = normalizeHttpUrl(address);
    if (!normalized) {
      showError('Введите корректный адрес изображения (http:// или https://).');
      url.focus();
      return;
    }

    isSubmitting = true;
    go.disabled = true;
    go.textContent = 'Открываю…';
    try {
      await openResultTab(
        'https://yandex.com/images/search?rpt=imageview&url=' +
          encodeURIComponent(normalized)
      );
      await closeSelf();
    } catch (err) {
      console.error('Yandex URL image search failed:', err);
      isSubmitting = false;
      go.disabled = false;
      go.textContent = 'Искать';
      showError('Не удалось открыть поиск: ' + err.message);
    }
    return;
  }

  const image = chosenFile || file.files?.[0];
  if (!image) return;

  // Request optional MV3 host permission synchronously in the submit handler if not granted yet.
  if (!hasYandexPermission && browser.permissions?.request) {
    try {
      const granted = await browser.permissions.request({ origins: [YANDEX_ORIGIN] });
      hasYandexPermission = Boolean(granted);
      if (!granted) {
        showError('Нужно разрешение Firefox на доступ к yandex.com для отправки изображения.');
        return;
      }
    } catch (err) {
      console.warn('Permission request failed:', err);
    }
  }

  isSubmitting = true;
  go.disabled = true;
  go.textContent = 'Ищу…';

  try {
    const form = new FormData();
    form.append('upfile', image, image.name || 'image.png');

    const request = JSON.stringify({
      blocks: [{ block: 'b-page_type_search-by-image__link' }],
    });
    const endpoint =
      'https://yandex.com/images/search?rpt=imageview&format=json&request=' +
      encodeURIComponent(request);

    const response = await fetch(endpoint, {
      method: 'POST',
      body: form,
      credentials: 'include',
      headers: { Accept: 'application/json' },
    });

    if (!response.ok) {
      throw new Error('Яндекс ответил HTTP ' + response.status);
    }

    const data = await response.json();
    const result = buildYandexResultUrl(data);
    await openResultTab(result);
    await closeSelf();
  } catch (err) {
    console.error('Yandex image search failed:', err);
    isSubmitting = false;
    go.disabled = false;
    go.textContent = 'Искать';
    showError(
      'Поиск не удался: ' +
        err.message +
        '. Проверьте разрешение Firefox на yandex.com и попробуйте ещё раз.'
    );
  }
});
