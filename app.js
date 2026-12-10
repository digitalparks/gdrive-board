const WEB_APP_URL = 'https://script.google.com/macros/s/AKfycbzl273EoE05-vF7qZbnlhujvE_YU-O5fQWBNr2rgHfskFmWqnkPXEv6K6D1Wa2z1YTE/exec';
const GUEST_MAX_FILE_SIZE = 15 * 1024 * 1024; // 15MB total per guest upload
const ADMIN_MAX_FILE_SIZE = 100 * 1024 * 1024; // 100MB per file for admin
const ADMIN_SESSION_KEY = 'gdrive_board_admin_pw';
const BOARD_CACHE_KEY = 'gdrive_board_cache_v1';
const GET_TIMEOUT_MS = 15000;

const state = {
  posts: [],
  categories: [],
  activeCategory: '전체',
  searchQuery: '',
  adminPassword: sessionStorage.getItem(ADMIN_SESSION_KEY) || '',
  selectedPostId: null,
  editingPost: null,
  removedExistingFileIds: new Set(),
  selectedFiles: [],
  isUploading: false
};

const el = {
  adminBadge: document.getElementById('adminBadge'),
  refreshBtn: document.getElementById('refreshBtn'),
  adminAuthBtn: document.getElementById('adminAuthBtn'),
  openCategoryModalBtn: document.getElementById('openCategoryModalBtn'),
  openWriteModalBtn: document.getElementById('openWriteModalBtn'),
  searchInput: document.getElementById('searchInput'),
  categoryList: document.getElementById('categoryList'),
  postCountText: document.getElementById('postCountText'),
  loadingState: document.getElementById('loadingState'),
  emptyState: document.getElementById('emptyState'),
  postList: document.getElementById('postList'),
  footerNotice: document.getElementById('footerNotice'),

  detailModal: document.getElementById('detailModal'),
  detailCategory: document.getElementById('detailCategory'),
  detailAuthor: document.getElementById('detailAuthor'),
  detailDate: document.getElementById('detailDate'),
  detailTitle: document.getElementById('detailTitle'),
  detailContent: document.getElementById('detailContent'),
  detailAttachmentSection: document.getElementById('detailAttachmentSection'),
  detailAttachmentList: document.getElementById('detailAttachmentList'),
  editPostBtn: document.getElementById('editPostBtn'),
  deletePostBtn: document.getElementById('deletePostBtn'),

  loginModal: document.getElementById('loginModal'),
  loginForm: document.getElementById('loginForm'),
  adminPasswordInput: document.getElementById('adminPasswordInput'),
  loginError: document.getElementById('loginError'),
  loginSubmitBtn: document.getElementById('loginSubmitBtn'),

  writeModal: document.getElementById('writeModal'),
  writeModalTitle: document.getElementById('writeModalTitle'),
  writeForm: document.getElementById('writeForm'),
  postCategorySelect: document.getElementById('postCategorySelect'),
  postAuthorLabel: document.getElementById('postAuthorLabel'),
  postAuthorInput: document.getElementById('postAuthorInput'),
  postPinLabel: document.getElementById('postPinLabel'),
  postPinInput: document.getElementById('postPinInput'),
  postTitleInput: document.getElementById('postTitleInput'),
  postContentInput: document.getElementById('postContentInput'),
  existingFilesSection: document.getElementById('existingFilesSection'),
  existingFilesList: document.getElementById('existingFilesList'),
  fileUploadLabel: document.getElementById('fileUploadLabel'),
  fileDropNotice: document.getElementById('fileDropNotice'),
  fileDropZone: document.getElementById('fileDropZone'),
  postFileInput: document.getElementById('postFileInput'),
  selectedFilesBox: document.getElementById('selectedFilesBox'),
  selectedFilesSummary: document.getElementById('selectedFilesSummary'),
  selectedFilesList: document.getElementById('selectedFilesList'),
  fileError: document.getElementById('fileError'),
  uploadProgressBox: document.getElementById('uploadProgressBox'),
  uploadStatusText: document.getElementById('uploadStatusText'),
  uploadPercentText: document.getElementById('uploadPercentText'),
  uploadProgressBar: document.getElementById('uploadProgressBar'),
  writeCancelBtn: document.getElementById('writeCancelBtn'),
  writeSubmitBtn: document.getElementById('writeSubmitBtn'),

  categoryModal: document.getElementById('categoryModal'),
  addCategoryForm: document.getElementById('addCategoryForm'),
  newCategoryInput: document.getElementById('newCategoryInput'),
  addCategoryBtn: document.getElementById('addCategoryBtn'),
  categoryError: document.getElementById('categoryError'),
  manageCategoryList: document.getElementById('manageCategoryList'),

  pinDeleteModal: document.getElementById('pinDeleteModal'),
  pinDeleteForm: document.getElementById('pinDeleteForm'),
  deletePinInput: document.getElementById('deletePinInput'),
  deletePinError: document.getElementById('deletePinError'),
  deletePinSubmitBtn: document.getElementById('deletePinSubmitBtn'),

  toastContainer: document.getElementById('toastContainer')
};

function isAdmin() {
  return Boolean(state.adminPassword);
}

function parseFieldList(raw) {
  if (Array.isArray(raw)) {
    return raw.map((item) => String(item || '').trim());
  }
  const str = String(raw || '').trim();
  if (!str) return [];
  if (str.startsWith('[')) {
    try {
      const parsed = JSON.parse(str);
      if (Array.isArray(parsed)) {
        return parsed.map((item) => String(item || '').trim());
      }
    } catch (err) {
      // Fallback to single string if not valid JSON array
    }
  }
  return [str];
}

function normalizePostFiles(post) {
  if (!post) return [];
  if (Array.isArray(post.files)) {
    return post.files
      .filter((f) => f && (f.fileId || f.fileName || f.fileUrl))
      .map((f) => {
        const fileId = String(f.fileId || '').trim();
        return {
          fileId,
          fileName: String(f.fileName || '').trim() || '첨부파일',
          fileUrl:
            String(f.fileUrl || '').trim() ||
            (fileId ? `https://drive.google.com/uc?export=download&id=${fileId}` : '')
        };
      });
  }

  const names = parseFieldList(post.fileName);
  const urls = parseFieldList(post.fileUrl);
  const ids = parseFieldList(post.fileId);
  const count = Math.max(names.length, urls.length, ids.length);
  const files = [];

  for (let i = 0; i < count; i += 1) {
    const fileId = ids[i] || '';
    const fileName = names[i] || (fileId ? '첨부파일' : '');
    const fileUrl =
      urls[i] || (fileId ? `https://drive.google.com/uc?export=download&id=${fileId}` : '');
    if (fileId || fileName || fileUrl) {
      files.push({ fileId, fileName, fileUrl });
    }
  }
  return files;
}

function showToast(message, type = 'info') {
  const toast = document.createElement('div');
  toast.className = `toast ${type === 'error' ? 'toast-error' : type === 'success' ? 'toast-success' : ''}`;
  toast.textContent = message;
  el.toastContainer.appendChild(toast);
  setTimeout(() => {
    toast.remove();
  }, 3500);
}

function loadCachedBoard() {
  try {
    const raw = localStorage.getItem(BOARD_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.posts) || !Array.isArray(parsed.categories)) {
      return null;
    }
    return parsed;
  } catch (err) {
    return null;
  }
}

function saveCachedBoard(posts, categories) {
  try {
    localStorage.setItem(
      BOARD_CACHE_KEY,
      JSON.stringify({
        posts,
        categories,
        updatedAt: Date.now()
      })
    );
  } catch (err) {
    // Ignore storage quota or private mode errors
  }
}

async function apiGet(params = {}, retries = 1) {
  const query = new URLSearchParams({
    ...params,
    t: String(Date.now())
  }).toString();
  const url = `${WEB_APP_URL}?${query}`;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), GET_TIMEOUT_MS);

  try {
    const response = await fetch(url, {
      method: 'GET',
      cache: 'no-store',
      signal: controller.signal
    });
    if (!response.ok) {
      throw new Error(`서버 응답 오류 (${response.status})`);
    }
    return await response.json();
  } catch (err) {
    if (retries > 0) {
      return apiGet(params, retries - 1);
    }
    if (err && err.name === 'AbortError') {
      throw new Error('서버 응답이 지연되고 있습니다. 잠시 후 다시 시도해 주세요.');
    }
    throw err;
  } finally {
    clearTimeout(timeoutId);
  }
}

async function apiPost(payload) {
  const response = await fetch(WEB_APP_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(payload)
  });
  if (!response.ok) {
    throw new Error(`서버 응답 오류 (${response.status})`);
  }
  return response.json();
}

function formatDate(isoString) {
  if (!isoString) return '';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return new Intl.DateTimeFormat('ko-KR', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  }).format(date);
}

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function openModal(modal) {
  modal.classList.remove('hidden');
}

function closeModal(modal) {
  if (modal === el.writeModal && state.isUploading) return;
  modal.classList.add('hidden');
}

function syncWriteFormLabels() {
  const loggedIn = isAdmin();
  const isEditing = Boolean(state.editingPost);

  if (loggedIn) {
    el.fileUploadLabel.textContent = '첨부파일 추가 (선택, 파일당 최대 100MB)';
    el.fileDropNotice.innerHTML =
      '<strong>파일 선택 (다중 가능)</strong> 또는 이곳으로 드래그하세요 (관리자 모드: 파일당 최대 100MB 이내 업로드 가능)';
    el.postAuthorLabel.textContent = '작성자 (선택)';
    el.postPinLabel.textContent = isEditing
      ? '삭제 비밀번호 (관리자는 입력 불필요)'
      : '삭제 비밀번호 (선택, 4자리 숫자)';
    el.postAuthorInput.required = false;
    el.postPinInput.required = false;
  } else {
    el.fileUploadLabel.textContent = '첨부파일 추가 (선택, 전체 합산 최대 15MB)';
    el.fileDropNotice.innerHTML =
      '<strong>파일 선택 (다중 가능)</strong> 또는 이곳으로 드래그하세요 (첨부파일은 전체 합산 최대 15MB 이내만 업로드 가능합니다.)';
    el.postAuthorLabel.textContent = '작성자';
    el.postPinLabel.textContent = isEditing
      ? '수정 확인 비밀번호 (작성 시 PIN 4자리)'
      : '삭제/수정 비밀번호 (4자리 숫자)';
    el.postAuthorInput.required = true;
    el.postPinInput.required = true;
  }
}

function updateAdminUI() {
  const loggedIn = isAdmin();
  el.adminBadge.classList.toggle('hidden', !loggedIn);
  el.openCategoryModalBtn.classList.toggle('hidden', !loggedIn);
  el.adminAuthBtn.textContent = loggedIn ? '로그아웃' : '관리자 로그인';

  if (loggedIn) {
    el.footerNotice.textContent =
      '관리자 모드: 파일당 최대 100MB 이내 업로드 가능 · Google Drive & Apps Script 연동';
  } else {
    el.footerNotice.textContent =
      '첨부파일은 최대 15MB 이내만 업로드 가능합니다. · Google Drive & Apps Script 연동';
  }

  syncWriteFormLabels();
  validateCurrentSelectedFiles();
}

function renderCategories() {
  const allCategories = ['전체', ...state.categories];
  el.categoryList.innerHTML = '';

  allCategories.forEach((cat) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `category-pill ${state.activeCategory === cat ? 'active' : ''}`;
    btn.textContent = cat;
    btn.addEventListener('click', () => {
      state.activeCategory = cat;
      renderCategories();
      renderPosts();
    });
    el.categoryList.appendChild(btn);
  });

  // 글쓰기 모달 셀렉트 업데이트
  const currentVal = el.postCategorySelect.value;
  el.postCategorySelect.innerHTML = '';
  const writeCategories = state.categories.length > 0 ? state.categories : ['자유'];
  writeCategories.forEach((cat) => {
    const option = document.createElement('option');
    option.value = cat;
    option.textContent = cat;
    el.postCategorySelect.appendChild(option);
  });
  if (state.editingPost && writeCategories.includes(state.editingPost.category)) {
    el.postCategorySelect.value = state.editingPost.category;
  } else if (state.activeCategory !== '전체' && writeCategories.includes(state.activeCategory)) {
    el.postCategorySelect.value = state.activeCategory;
  } else if (writeCategories.includes(currentVal)) {
    el.postCategorySelect.value = currentVal;
  }

  // 카테고리 관리 리스트 업데이트
  el.manageCategoryList.innerHTML = '';
  state.categories.forEach((cat) => {
    const li = document.createElement('li');
    li.className = 'manage-category-item';

    const span = document.createElement('span');
    span.textContent = cat;

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'btn-link';
    delBtn.textContent = '삭제';
    delBtn.addEventListener('click', () => handleDeleteCategory(cat));

    li.appendChild(span);
    li.appendChild(delBtn);
    el.manageCategoryList.appendChild(li);
  });
}

function getFilteredPosts() {
  const q = state.searchQuery.trim().toLowerCase();
  return state.posts.filter((post) => {
    const matchesCategory =
      state.activeCategory === '전체' || post.category === state.activeCategory;
    if (!matchesCategory) return false;
    if (!q) return true;
    const filesText = normalizePostFiles(post).map((f) => f.fileName).join(' ');
    const target = `${post.title} ${post.content} ${filesText} ${post.author || ''}`.toLowerCase();
    return target.includes(q);
  });
}

function renderPosts() {
  const filtered = getFilteredPosts();
  el.postCountText.textContent = `총 ${filtered.length}개`;
  el.postList.innerHTML = '';

  if (filtered.length === 0) {
    el.emptyState.classList.remove('hidden');
    return;
  }

  el.emptyState.classList.add('hidden');
  filtered.forEach((post) => {
    const card = document.createElement('article');
    card.className = 'post-card';
    card.tabIndex = 0;

    const top = document.createElement('div');
    top.className = 'post-card-top';

    const badge = document.createElement('span');
    badge.className = 'category-tag';
    badge.textContent = post.category || '일반';

    const metaRight = document.createElement('div');
    metaRight.className = 'post-meta-right';

    if (post.author) {
      const authorSpan = document.createElement('span');
      authorSpan.className = 'post-author';
      authorSpan.textContent = post.author;
      metaRight.appendChild(authorSpan);
    }

    const dateSpan = document.createElement('span');
    dateSpan.className = 'post-date';
    dateSpan.textContent = formatDate(post.createdAt);
    metaRight.appendChild(dateSpan);

    top.appendChild(badge);
    top.appendChild(metaRight);

    const title = document.createElement('h3');
    title.className = 'post-title';
    title.textContent = post.title;

    card.appendChild(top);
    card.appendChild(title);

    if (post.content) {
      const excerpt = document.createElement('p');
      excerpt.className = 'post-excerpt';
      excerpt.textContent = post.content;
      card.appendChild(excerpt);
    }

    const files = normalizePostFiles(post);
    if (files.length > 0) {
      const fileChip = document.createElement('div');
      fileChip.className = 'post-file-chip';
      fileChip.textContent =
        files.length === 1
          ? `📎 ${files[0].fileName}`
          : `📎 ${files[0].fileName} 외 ${files.length - 1}건`;
      card.appendChild(fileChip);
    }

    card.addEventListener('click', () => openPostDetail(post));
    card.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openPostDetail(post);
      }
    });

    el.postList.appendChild(card);
  });
}

function openPostDetail(post) {
  state.selectedPostId = post.id;
  el.detailCategory.textContent = post.category || '일반';
  if (post.author) {
    el.detailAuthor.textContent = `작성자: ${post.author}`;
    el.detailAuthor.classList.remove('hidden');
  } else {
    el.detailAuthor.textContent = '';
    el.detailAuthor.classList.add('hidden');
  }
  el.detailDate.textContent = formatDate(post.createdAt);
  el.detailTitle.textContent = post.title;
  el.detailContent.textContent = post.content || '(내용 없음)';

  const files = normalizePostFiles(post);
  el.detailAttachmentList.innerHTML = '';
  if (files.length > 0) {
    files.forEach((file) => {
      const card = document.createElement('div');
      card.className = 'attachment-card';

      const info = document.createElement('div');
      info.className = 'attachment-info';

      const icon = document.createElement('span');
      icon.className = 'attachment-icon';
      icon.setAttribute('aria-hidden', 'true');
      icon.textContent = '📎';

      const nameWrap = document.createElement('div');
      const nameEl = document.createElement('div');
      nameEl.className = 'attachment-name';
      nameEl.textContent = file.fileName;
      nameWrap.appendChild(nameEl);

      info.appendChild(icon);
      info.appendChild(nameWrap);

      const link = document.createElement('a');
      link.className = 'btn btn-primary btn-sm';
      link.href = file.fileUrl;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.textContent = '다운로드';

      card.appendChild(info);
      card.appendChild(link);
      el.detailAttachmentList.appendChild(card);
    });
    el.detailAttachmentSection.classList.remove('hidden');
  } else {
    el.detailAttachmentSection.classList.add('hidden');
  }

  openModal(el.detailModal);
}

async function loadBoardData(showLoading = true) {
  if (showLoading) {
    el.loadingState.classList.remove('hidden');
    el.emptyState.classList.add('hidden');
    el.postList.innerHTML = '';
  } else if (state.posts.length > 0) {
    el.postCountText.textContent = `총 ${getFilteredPosts().length}개 · 동기화 중...`;
  }

  try {
    const data = await apiGet({ action: 'getPosts' });
    if (!data.success) {
      throw new Error(data.error || '데이터를 불러오지 못했습니다.');
    }
    state.posts = Array.isArray(data.posts) ? data.posts : [];
    state.categories = Array.isArray(data.categories) ? data.categories : [];
    if (state.activeCategory !== '전체' && !state.categories.includes(state.activeCategory)) {
      state.activeCategory = '전체';
    }
    saveCachedBoard(state.posts, state.categories);
    renderCategories();
    renderPosts();
  } catch (err) {
    showToast(err.message || '서버 응답이 지연되고 있습니다. 잠시 후 다시 시도해 주세요.', 'error');
    if (state.posts.length === 0) {
      el.emptyState.classList.remove('hidden');
    } else {
      renderPosts();
    }
  } finally {
    el.loadingState.classList.add('hidden');
  }
}

async function loadPosts(showLoading = false) {
  return loadBoardData(showLoading);
}

function getTotalSelectedBytes(files = state.selectedFiles) {
  return files.reduce((sum, f) => sum + (f.size || 0), 0);
}

function validateCurrentSelectedFiles() {
  el.fileError.classList.add('hidden');
  el.fileError.textContent = '';
  if (state.selectedFiles.length === 0) return true;

  if (isAdmin()) {
    const oversized = state.selectedFiles.find((f) => f.size > ADMIN_MAX_FILE_SIZE);
    if (oversized) {
      el.fileError.textContent = `관리자 모드 파일당 최대 용량(100MB)을 초과했습니다: ${oversized.name} (${formatBytes(oversized.size)})`;
      el.fileError.classList.remove('hidden');
      return false;
    }
  } else {
    const total = getTotalSelectedBytes();
    if (total > GUEST_MAX_FILE_SIZE) {
      el.fileError.textContent = `비로그인 상태에서는 첨부파일 전체 합산 15MB 이내만 업로드 가능합니다. (현재: ${formatBytes(total)})`;
      el.fileError.classList.remove('hidden');
      return false;
    }
  }
  return true;
}

function renderSelectedFiles() {
  el.selectedFilesList.innerHTML = '';
  if (state.selectedFiles.length === 0) {
    el.selectedFilesBox.classList.add('hidden');
    el.selectedFilesSummary.textContent = '';
    return;
  }

  const totalBytes = getTotalSelectedBytes();
  el.selectedFilesSummary.textContent = `선택된 새 첨부파일 ${state.selectedFiles.length}개 (총 ${formatBytes(totalBytes)})`;

  state.selectedFiles.forEach((file, index) => {
    const li = document.createElement('li');
    li.className = 'selected-file-item';

    const meta = document.createElement('div');
    meta.className = 'file-item-meta';

    const nameSpan = document.createElement('span');
    nameSpan.className = 'file-item-name';
    nameSpan.textContent = file.name;

    const sizeSpan = document.createElement('span');
    sizeSpan.className = 'file-item-size';
    sizeSpan.textContent = formatBytes(file.size);

    meta.appendChild(nameSpan);
    meta.appendChild(sizeSpan);

    const removeBtn = document.createElement('button');
    removeBtn.type = 'button';
    removeBtn.className = 'btn btn-outline btn-xs';
    removeBtn.textContent = 'X';
    removeBtn.title = '선택 취소';
    removeBtn.addEventListener('click', () => {
      state.selectedFiles.splice(index, 1);
      renderSelectedFiles();
      validateCurrentSelectedFiles();
    });

    li.appendChild(meta);
    li.appendChild(removeBtn);
    el.selectedFilesList.appendChild(li);
  });

  el.selectedFilesBox.classList.remove('hidden');
}

function addSelectedFiles(fileList) {
  const incoming = Array.from(fileList || []);
  if (incoming.length === 0) return;

  el.fileError.classList.add('hidden');
  el.fileError.textContent = '';

  const nextFiles = [...state.selectedFiles];
  for (const file of incoming) {
    const isDuplicate = nextFiles.some(
      (f) => f.name === file.name && f.size === file.size && f.lastModified === file.lastModified
    );
    if (isDuplicate) continue;

    if (isAdmin()) {
      if (file.size > ADMIN_MAX_FILE_SIZE) {
        el.fileError.textContent = `관리자 모드 파일당 최대 용량(100MB)을 초과했습니다: ${file.name} (${formatBytes(file.size)})`;
        el.fileError.classList.remove('hidden');
        continue;
      }
      nextFiles.push(file);
    } else {
      const nextTotal = getTotalSelectedBytes(nextFiles) + file.size;
      if (nextTotal > GUEST_MAX_FILE_SIZE) {
        el.fileError.textContent = `비로그인 상태에서는 첨부파일 전체 합산 15MB 이내만 업로드 가능합니다. (초과 파일: ${file.name}, 합산: ${formatBytes(nextTotal)})`;
        el.fileError.classList.remove('hidden');
        break;
      }
      nextFiles.push(file);
    }
  }

  state.selectedFiles = nextFiles;
  el.postFileInput.value = '';
  renderSelectedFiles();
}

function clearSelectedFiles() {
  state.selectedFiles = [];
  el.postFileInput.value = '';
  el.fileError.classList.add('hidden');
  el.fileError.textContent = '';
  renderSelectedFiles();
}

function renderExistingFiles() {
  el.existingFilesList.innerHTML = '';
  if (!state.editingPost) {
    el.existingFilesSection.classList.add('hidden');
    return;
  }

  const existingFiles = normalizePostFiles(state.editingPost);
  if (existingFiles.length === 0) {
    el.existingFilesSection.classList.add('hidden');
    return;
  }

  existingFiles.forEach((file) => {
    const isMarked = state.removedExistingFileIds.has(file.fileId);
    const li = document.createElement('li');
    li.className = `existing-file-item ${isMarked ? 'marked-delete' : ''}`;

    const meta = document.createElement('div');
    meta.className = 'file-item-meta';

    const nameSpan = document.createElement('span');
    nameSpan.className = 'file-item-name';
    nameSpan.textContent = isMarked ? `${file.fileName} (삭제 예정)` : file.fileName;
    meta.appendChild(nameSpan);

    const toggleBtn = document.createElement('button');
    toggleBtn.type = 'button';
    toggleBtn.className = isMarked ? 'btn btn-outline btn-xs' : 'btn btn-danger btn-xs';
    toggleBtn.textContent = isMarked ? '복구' : '삭제';
    toggleBtn.addEventListener('click', () => {
      if (!file.fileId) return;
      if (state.removedExistingFileIds.has(file.fileId)) {
        state.removedExistingFileIds.delete(file.fileId);
      } else {
        state.removedExistingFileIds.add(file.fileId);
      }
      renderExistingFiles();
    });

    li.appendChild(meta);
    li.appendChild(toggleBtn);
    el.existingFilesList.appendChild(li);
  });

  el.existingFilesSection.classList.remove('hidden');
}

function openCreateModal() {
  state.editingPost = null;
  state.removedExistingFileIds = new Set();
  el.writeForm.reset();
  clearSelectedFiles();
  el.uploadProgressBox.classList.add('hidden');
  el.writeModalTitle.textContent = '새 게시글 작성';
  el.writeSubmitBtn.textContent = '등록하기';

  if (state.activeCategory !== '전체' && state.categories.includes(state.activeCategory)) {
    el.postCategorySelect.value = state.activeCategory;
  } else if (el.postCategorySelect.options.length > 0) {
    el.postCategorySelect.selectedIndex = 0;
  }

  renderExistingFiles();
  syncWriteFormLabels();
  openModal(el.writeModal);
  setTimeout(() => {
    if (!isAdmin()) {
      el.postAuthorInput.focus();
    } else {
      el.postTitleInput.focus();
    }
  }, 50);
}

function openEditModal(post) {
  state.editingPost = post;
  state.removedExistingFileIds = new Set();
  el.writeForm.reset();
  clearSelectedFiles();
  el.uploadProgressBox.classList.add('hidden');
  el.writeModalTitle.textContent = '게시글 수정';
  el.writeSubmitBtn.textContent = '수정 저장';

  renderCategories();
  if (post.category && state.categories.includes(post.category)) {
    el.postCategorySelect.value = post.category;
  }
  el.postAuthorInput.value = post.author || '';
  el.postPinInput.value = '';
  el.postTitleInput.value = post.title || '';
  el.postContentInput.value = post.content || '';

  renderExistingFiles();
  syncWriteFormLabels();
  closeModal(el.detailModal);
  openModal(el.writeModal);
  setTimeout(() => {
    if (!isAdmin()) {
      el.postPinInput.focus();
    } else {
      el.postTitleInput.focus();
    }
  }, 50);
}

function updateUploadProgress(percent, statusText) {
  el.uploadProgressBox.classList.remove('hidden');
  el.uploadProgressBar.style.width = `${percent}%`;
  el.uploadPercentText.textContent = `${percent}%`;
  if (statusText) {
    el.uploadStatusText.textContent = statusText;
  }
}

function readSingleFileAsBase64(file, onChunkProgress) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0 && onChunkProgress) {
        onChunkProgress(event.loaded / event.total);
      }
    };
    reader.onload = () => {
      const result = String(reader.result || '');
      const commaIdx = result.indexOf(',');
      const base64Data = commaIdx >= 0 ? result.slice(commaIdx + 1) : result;
      resolve({
        fileName: file.name,
        mimeType: file.type || 'application/octet-stream',
        base64Data
      });
    };
    reader.onerror = () => {
      reject(new Error(`파일(${file.name})을 읽는 중 오류가 발생했습니다.`));
    };
    reader.readAsDataURL(file);
  });
}

async function encodeGuestFiles(files, onProgress) {
  const totalBytes = Math.max(getTotalSelectedBytes(files), 1);
  let completedBytes = 0;
  const encoded = [];

  for (let i = 0; i < files.length; i += 1) {
    const file = files[i];
    const item = await readSingleFileAsBase64(file, (ratio) => {
      const overall = Math.min(
        75,
        Math.round(((completedBytes + file.size * ratio) / totalBytes) * 75)
      );
      onProgress(overall, `첨부파일 인코딩 중... (${i + 1}/${files.length}: ${file.name})`);
    });
    completedBytes += file.size;
    encoded.push(item);
  }

  onProgress(80, '서버를 통해 구글 드라이브에 저장 중...');
  return encoded;
}

async function uploadSingleFileToDrive(file, token, folderId, onBytesProgress) {
  const mimeType = file.type || 'application/octet-stream';
  const initRes = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json; charset=UTF-8',
        'X-Upload-Content-Type': mimeType,
        'X-Upload-Content-Length': String(file.size)
      },
      body: JSON.stringify({
        name: file.name,
        parents: [folderId]
      })
    }
  );

  if (!initRes.ok) {
    const errText = await initRes.text().catch(() => '');
    throw new Error(`드라이브 업로드 초기화 실패 (${initRes.status}): ${errText}`);
  }

  const uploadUrl = initRes.headers.get('Location');
  if (!uploadUrl) {
    throw new Error('드라이브 Resumable Upload URL을 받지 못했습니다.');
  }

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', uploadUrl, true);
    xhr.setRequestHeader('Content-Type', mimeType);

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0 && onBytesProgress) {
        onBytesProgress(event.loaded);
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          const uploaded = JSON.parse(xhr.responseText);
          resolve({
            fileId: uploaded.id,
            fileName: uploaded.name || file.name,
            fileUrl: `https://drive.google.com/uc?export=download&id=${uploaded.id}`
          });
        } catch (parseErr) {
          reject(new Error('드라이브 업로드 응답을 파싱할 수 없습니다.'));
        }
      } else {
        reject(new Error(`드라이브 파일 업로드 실패 (${xhr.status})`));
      }
    };

    xhr.onerror = () => {
      reject(new Error(`네트워크 오류로 파일(${file.name}) 업로드에 실패했습니다.`));
    };

    xhr.send(file);
  });
}

async function uploadAdminFiles(files, password, onProgress) {
  onProgress(0, '업로드 인증 토큰 발급 중...');
  const tokenRes = await apiGet({ action: 'getToken', password });
  if (!tokenRes.success || !tokenRes.token) {
    throw new Error(tokenRes.error || '업로드 토큰을 발급받지 못했습니다.');
  }

  const totalBytes = Math.max(getTotalSelectedBytes(files), 1);
  let completedBytes = 0;
  const uploadedFiles = [];

  for (let i = 0; i < files.length; i += 1) {
    const file = files[i];
    onProgress(
      Math.round((completedBytes / totalBytes) * 100),
      `드라이브 업로드 중... (${i + 1}/${files.length}: ${file.name})`
    );
    const meta = await uploadSingleFileToDrive(
      file,
      tokenRes.token,
      tokenRes.folderId,
      (loaded) => {
        const pct = Math.min(100, Math.round(((completedBytes + loaded) / totalBytes) * 100));
        onProgress(pct, `드라이브 업로드 중... (${i + 1}/${files.length}: ${file.name})`);
      }
    );
    completedBytes += file.size;
    uploadedFiles.push(meta);
  }

  onProgress(100, '드라이브 업로드 완료');
  return uploadedFiles;
}

async function handleLoginSubmit(e) {
  e.preventDefault();
  const password = el.adminPasswordInput.value;
  el.loginError.classList.add('hidden');
  el.loginSubmitBtn.disabled = true;
  el.loginSubmitBtn.textContent = '확인 중...';

  try {
    const res = await apiPost({ action: 'verifyAdmin', password });
    if (!res.success) {
      el.loginError.textContent = '비밀번호가 올바르지 않습니다.';
      el.loginError.classList.remove('hidden');
      return;
    }

    state.adminPassword = password;
    sessionStorage.setItem(ADMIN_SESSION_KEY, password);
    updateAdminUI();
    el.adminPasswordInput.value = '';
    closeModal(el.loginModal);
    showToast('관리자로 로그인되었습니다.', 'success');
  } catch (err) {
    el.loginError.textContent = err.message || '로그인 확인 중 오류가 발생했습니다.';
    el.loginError.classList.remove('hidden');
  } finally {
    el.loginSubmitBtn.disabled = false;
    el.loginSubmitBtn.textContent = '로그인';
  }
}

async function handleWriteSubmit(e) {
  e.preventDefault();
  if (state.isUploading) return;

  const adminMode = isAdmin();
  const isEditing = Boolean(state.editingPost);
  const category = el.postCategorySelect.value;
  const author = el.postAuthorInput.value.trim();
  const pin = el.postPinInput.value.trim();
  const title = el.postTitleInput.value.trim();
  const content = el.postContentInput.value;

  if (!title) {
    showToast('제목을 입력해 주세요.', 'error');
    return;
  }

  if (!adminMode) {
    if (!author) {
      showToast('작성자 이름을 입력해 주세요.', 'error');
      el.postAuthorInput.focus();
      return;
    }
    if (!/^\d{4}$/.test(pin)) {
      showToast('비밀번호(PIN)는 4자리 숫자로 입력해 주세요.', 'error');
      el.postPinInput.focus();
      return;
    }
  } else if (!isEditing && pin && !/^\d{4}$/.test(pin)) {
    showToast('비밀번호(PIN)를 입력할 경우 4자리 숫자로 입력해 주세요.', 'error');
    el.postPinInput.focus();
    return;
  }

  if (!validateCurrentSelectedFiles()) {
    showToast(el.fileError.textContent || '첨부파일 용량을 확인해 주세요.', 'error');
    return;
  }

  state.isUploading = true;
  el.writeSubmitBtn.disabled = true;
  el.writeCancelBtn.disabled = true;
  el.writeSubmitBtn.textContent = '처리 중...';

  try {
    const payload = {
      action: isEditing ? 'updatePost' : 'addPost',
      category,
      title,
      content,
      author: author || (adminMode ? '관리자' : ''),
      pin
    };

    if (isEditing) {
      payload.id = state.editingPost.id;
      const existingFiles = normalizePostFiles(state.editingPost);
      payload.keepFileIds = existingFiles
        .filter((f) => f.fileId && !state.removedExistingFileIds.has(f.fileId))
        .map((f) => f.fileId);
    }

    if (adminMode) {
      payload.password = state.adminPassword;
      if (state.selectedFiles.length > 0) {
        payload.uploadedFiles = await uploadAdminFiles(
          state.selectedFiles,
          state.adminPassword,
          updateUploadProgress
        );
      }
      updateUploadProgress(
        state.selectedFiles.length > 0 ? 100 : 50,
        isEditing ? '수정 내용을 저장하는 중...' : '게시글을 시트에 저장하는 중...'
      );
    } else if (state.selectedFiles.length > 0) {
      payload.files = await encodeGuestFiles(state.selectedFiles, updateUploadProgress);
    } else {
      updateUploadProgress(50, isEditing ? '수정 내용을 저장하는 중...' : '게시글을 시트에 저장하는 중...');
    }

    const res = await apiPost(payload);

    if (!res.success) {
      throw new Error(res.error || '게시글 저장에 실패했습니다.');
    }

    if (res.post) {
      if (isEditing) {
        state.posts = state.posts.map((p) => (p.id === res.post.id ? res.post : p));
      } else {
        state.posts = [res.post, ...state.posts];
      }
      saveCachedBoard(state.posts, state.categories);
      renderPosts();
    }

    state.isUploading = false;
    state.editingPost = null;
    state.removedExistingFileIds = new Set();
    el.writeForm.reset();
    clearSelectedFiles();
    el.uploadProgressBox.classList.add('hidden');
    closeModal(el.writeModal);
    showToast(isEditing ? '게시글이 수정되었습니다.' : '게시글이 등록되었습니다.', 'success');
    await loadPosts(false);
  } catch (err) {
    showToast(err.message || '게시글 저장 중 오류가 발생했습니다.', 'error');
  } finally {
    state.isUploading = false;
    el.writeSubmitBtn.disabled = false;
    el.writeCancelBtn.disabled = false;
    el.writeSubmitBtn.textContent = state.editingPost ? '수정 저장' : '등록하기';
  }
}

async function handleDeletePost() {
  if (!state.selectedPostId) return;

  if (!isAdmin()) {
    el.deletePinInput.value = '';
    el.deletePinError.classList.add('hidden');
    el.deletePinError.textContent = '';
    openModal(el.pinDeleteModal);
    setTimeout(() => el.deletePinInput.focus(), 50);
    return;
  }

  if (!window.confirm('이 게시글과 첨부파일을 모두 삭제하시겠습니까?')) return;

  el.deletePostBtn.disabled = true;
  el.deletePostBtn.textContent = '삭제 중...';

  try {
    const res = await apiPost({
      action: 'deletePost',
      password: state.adminPassword,
      id: state.selectedPostId
    });
    if (!res.success) {
      throw new Error(res.error || '삭제에 실패했습니다.');
    }
    state.posts = state.posts.filter((post) => post.id !== state.selectedPostId);
    saveCachedBoard(state.posts, state.categories);
    renderPosts();
    closeModal(el.detailModal);
    showToast('게시글이 삭제되었습니다.', 'success');
    await loadPosts(false);
  } catch (err) {
    showToast(err.message || '게시글 삭제 중 오류가 발생했습니다.', 'error');
  } finally {
    el.deletePostBtn.disabled = false;
    el.deletePostBtn.textContent = '게시글 삭제';
  }
}

async function handlePinDeleteSubmit(e) {
  e.preventDefault();
  if (!state.selectedPostId) return;

  const pin = el.deletePinInput.value.trim();
  el.deletePinError.classList.add('hidden');

  if (!/^\d{4}$/.test(pin)) {
    el.deletePinError.textContent = '4자리 숫자 비밀번호(PIN)를 입력해 주세요.';
    el.deletePinError.classList.remove('hidden');
    return;
  }

  el.deletePinSubmitBtn.disabled = true;
  el.deletePinSubmitBtn.textContent = '삭제 중...';

  try {
    const res = await apiPost({
      action: 'deletePost',
      id: state.selectedPostId,
      pin
    });
    if (!res.success) {
      el.deletePinError.textContent = res.error || '비밀번호가 일치하지 않습니다.';
      el.deletePinError.classList.remove('hidden');
      return;
    }

    state.posts = state.posts.filter((post) => post.id !== state.selectedPostId);
    saveCachedBoard(state.posts, state.categories);
    renderPosts();
    closeModal(el.pinDeleteModal);
    closeModal(el.detailModal);
    showToast('게시글이 삭제되었습니다.', 'success');
    await loadPosts(false);
  } catch (err) {
    el.deletePinError.textContent = err.message || '삭제 중 오류가 발생했습니다.';
    el.deletePinError.classList.remove('hidden');
  } finally {
    el.deletePinSubmitBtn.disabled = false;
    el.deletePinSubmitBtn.textContent = '삭제 확인';
  }
}

async function handleAddCategory(e) {
  e.preventDefault();
  if (!isAdmin()) return;

  const categoryName = el.newCategoryInput.value.trim();
  el.categoryError.classList.add('hidden');
  if (!categoryName) return;

  el.addCategoryBtn.disabled = true;
  try {
    const res = await apiPost({
      action: 'addCategory',
      password: state.adminPassword,
      categoryName
    });
    if (!res.success) {
      el.categoryError.textContent = res.error || '카테고리 추가 실패';
      el.categoryError.classList.remove('hidden');
      return;
    }
    state.categories = res.categories || state.categories;
    saveCachedBoard(state.posts, state.categories);
    el.newCategoryInput.value = '';
    renderCategories();
    showToast('카테고리가 추가되었습니다.', 'success');
    await loadPosts(false);
  } catch (err) {
    el.categoryError.textContent = err.message || '오류가 발생했습니다.';
    el.categoryError.classList.remove('hidden');
  } finally {
    el.addCategoryBtn.disabled = false;
  }
}

async function handleDeleteCategory(categoryName) {
  if (!isAdmin()) return;
  if (!window.confirm(`'${categoryName}' 카테고리를 삭제하시겠습니까?`)) return;

  try {
    const res = await apiPost({
      action: 'deleteCategory',
      password: state.adminPassword,
      categoryName
    });
    if (!res.success) {
      throw new Error(res.error || '카테고리 삭제 실패');
    }
    state.categories = res.categories || state.categories;
    saveCachedBoard(state.posts, state.categories);
    if (state.activeCategory === categoryName) {
      state.activeCategory = '전체';
    }
    renderCategories();
    renderPosts();
    showToast('카테고리가 삭제되었습니다.', 'success');
    await loadPosts(false);
  } catch (err) {
    showToast(err.message || '카테고리 삭제 중 오류가 발생했습니다.', 'error');
  }
}

function bindEvents() {
  el.refreshBtn.addEventListener('click', () => loadBoardData(true));

  el.adminAuthBtn.addEventListener('click', () => {
    if (isAdmin()) {
      state.adminPassword = '';
      sessionStorage.removeItem(ADMIN_SESSION_KEY);
      updateAdminUI();
      showToast('로그아웃되었습니다.');
    } else {
      el.loginError.classList.add('hidden');
      el.adminPasswordInput.value = '';
      openModal(el.loginModal);
      setTimeout(() => el.adminPasswordInput.focus(), 50);
    }
  });

  el.openWriteModalBtn.addEventListener('click', openCreateModal);

  el.editPostBtn.addEventListener('click', () => {
    const post = state.posts.find((p) => p.id === state.selectedPostId);
    if (post) openEditModal(post);
  });

  el.openCategoryModalBtn.addEventListener('click', () => {
    el.categoryError.classList.add('hidden');
    openModal(el.categoryModal);
  });

  el.searchInput.addEventListener('input', (e) => {
    state.searchQuery = e.target.value;
    renderPosts();
  });

  el.postFileInput.addEventListener('change', (e) => {
    addSelectedFiles(e.target.files);
  });

  el.fileDropZone.addEventListener('dragover', (e) => {
    e.preventDefault();
    el.fileDropZone.classList.add('dragover');
  });

  el.fileDropZone.addEventListener('dragleave', () => {
    el.fileDropZone.classList.remove('dragover');
  });

  el.fileDropZone.addEventListener('drop', (e) => {
    e.preventDefault();
    el.fileDropZone.classList.remove('dragover');
    if (e.dataTransfer && e.dataTransfer.files) {
      addSelectedFiles(e.dataTransfer.files);
    }
  });

  el.loginForm.addEventListener('submit', handleLoginSubmit);
  el.writeForm.addEventListener('submit', handleWriteSubmit);
  el.deletePostBtn.addEventListener('click', handleDeletePost);
  el.pinDeleteForm.addEventListener('submit', handlePinDeleteSubmit);
  el.addCategoryForm.addEventListener('submit', handleAddCategory);

  document.querySelectorAll('[data-close]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const targetId = btn.getAttribute('data-close');
      const modal = document.getElementById(targetId);
      if (modal) closeModal(modal);
    });
  });

  document.querySelectorAll('.modal-backdrop').forEach((backdrop) => {
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) {
        closeModal(backdrop);
      }
    });
  });
}

async function init() {
  updateAdminUI();
  bindEvents();

  const cached = loadCachedBoard();
  if (cached) {
    state.posts = cached.posts;
    state.categories = cached.categories;
    el.loadingState.classList.add('hidden');
    renderCategories();
    renderPosts();
    await loadBoardData(false);
  } else {
    await loadBoardData(true);
  }
}

init();
