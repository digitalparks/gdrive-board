const WEB_APP_URL = 'https://script.google.com/macros/s/AKfycbzl273EoE05-vF7qZbnlhujvE_YU-O5fQWBNr2rgHfskFmWqnkPXEv6K6D1Wa2z1YTE/exec';
const MAX_FILE_SIZE = 100 * 1024 * 1024; // 100MB
const ADMIN_SESSION_KEY = 'gdrive_board_admin_pw';

const state = {
  posts: [],
  categories: [],
  activeCategory: '전체',
  searchQuery: '',
  adminPassword: sessionStorage.getItem(ADMIN_SESSION_KEY) || '',
  selectedPostId: null,
  selectedFile: null,
  isUploading: false
};

const el = {
  adminBadge: document.getElementById('adminBadge'),
  refreshBtn: document.getElementById('refreshBtn'),
  adminAuthBtn: document.getElementById('adminAuthBtn'),
  adminToolbarActions: document.getElementById('adminToolbarActions'),
  openCategoryModalBtn: document.getElementById('openCategoryModalBtn'),
  openWriteModalBtn: document.getElementById('openWriteModalBtn'),
  searchInput: document.getElementById('searchInput'),
  categoryList: document.getElementById('categoryList'),
  postCountText: document.getElementById('postCountText'),
  loadingState: document.getElementById('loadingState'),
  emptyState: document.getElementById('emptyState'),
  postList: document.getElementById('postList'),

  detailModal: document.getElementById('detailModal'),
  detailCategory: document.getElementById('detailCategory'),
  detailDate: document.getElementById('detailDate'),
  detailTitle: document.getElementById('detailTitle'),
  detailContent: document.getElementById('detailContent'),
  detailAttachmentBox: document.getElementById('detailAttachmentBox'),
  detailFileName: document.getElementById('detailFileName'),
  detailDownloadLink: document.getElementById('detailDownloadLink'),
  deletePostBtn: document.getElementById('deletePostBtn'),

  loginModal: document.getElementById('loginModal'),
  loginForm: document.getElementById('loginForm'),
  adminPasswordInput: document.getElementById('adminPasswordInput'),
  loginError: document.getElementById('loginError'),
  loginSubmitBtn: document.getElementById('loginSubmitBtn'),

  writeModal: document.getElementById('writeModal'),
  writeForm: document.getElementById('writeForm'),
  postCategorySelect: document.getElementById('postCategorySelect'),
  postTitleInput: document.getElementById('postTitleInput'),
  postContentInput: document.getElementById('postContentInput'),
  fileDropZone: document.getElementById('fileDropZone'),
  postFileInput: document.getElementById('postFileInput'),
  selectedFileInfo: document.getElementById('selectedFileInfo'),
  selectedFileName: document.getElementById('selectedFileName'),
  clearFileBtn: document.getElementById('clearFileBtn'),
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

  toastContainer: document.getElementById('toastContainer')
};

function isAdmin() {
  return Boolean(state.adminPassword);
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

async function apiGet(params = {}) {
  const query = new URLSearchParams({
    ...params,
    t: String(Date.now())
  }).toString();
  const url = `${WEB_APP_URL}?${query}`;
  const response = await fetch(url, {
    method: 'GET',
    cache: 'no-store'
  });
  if (!response.ok) {
    throw new Error(`서버 응답 오류 (${response.status})`);
  }
  return response.json();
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

function updateAdminUI() {
  const loggedIn = isAdmin();
  el.adminBadge.classList.toggle('hidden', !loggedIn);
  el.adminToolbarActions.classList.toggle('hidden', !loggedIn);
  el.adminAuthBtn.textContent = loggedIn ? '로그아웃' : '관리자 로그인';
  el.deletePostBtn.classList.toggle('hidden', !loggedIn);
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
  if (state.activeCategory !== '전체' && writeCategories.includes(state.activeCategory)) {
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
    const target = `${post.title} ${post.content} ${post.fileName}`.toLowerCase();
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

    const dateSpan = document.createElement('span');
    dateSpan.className = 'post-date';
    dateSpan.textContent = formatDate(post.createdAt);

    top.appendChild(badge);
    top.appendChild(dateSpan);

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

    if (post.fileName) {
      const fileChip = document.createElement('div');
      fileChip.className = 'post-file-chip';
      fileChip.textContent = `📎 ${post.fileName}`;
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
  el.detailDate.textContent = formatDate(post.createdAt);
  el.detailTitle.textContent = post.title;
  el.detailContent.textContent = post.content || '(내용 없음)';

  if (post.fileUrl || post.fileId) {
    const downloadUrl =
      post.fileUrl || `https://drive.google.com/uc?export=download&id=${post.fileId}`;
    el.detailFileName.textContent = post.fileName || '첨부파일';
    el.detailDownloadLink.href = downloadUrl;
    el.detailAttachmentBox.classList.remove('hidden');
  } else {
    el.detailAttachmentBox.classList.add('hidden');
    el.detailDownloadLink.href = '#';
  }

  el.deletePostBtn.classList.toggle('hidden', !isAdmin());
  openModal(el.detailModal);
}

async function loadBoardData(showLoading = true) {
  if (showLoading) {
    el.loadingState.classList.remove('hidden');
    el.emptyState.classList.add('hidden');
    el.postList.innerHTML = '';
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
    renderCategories();
    renderPosts();
  } catch (err) {
    showToast(err.message || '게시판 조회 중 오류가 발생했습니다.', 'error');
    el.emptyState.classList.remove('hidden');
  } finally {
    el.loadingState.classList.add('hidden');
  }
}

async function loadPosts(showLoading = false) {
  return loadBoardData(showLoading);
}

function setSelectedFile(file) {
  el.fileError.classList.add('hidden');
  el.fileError.textContent = '';

  if (!file) {
    state.selectedFile = null;
    el.postFileInput.value = '';
    el.selectedFileInfo.classList.add('hidden');
    el.selectedFileName.textContent = '';
    return;
  }

  if (file.size > MAX_FILE_SIZE) {
    state.selectedFile = null;
    el.postFileInput.value = '';
    el.selectedFileInfo.classList.add('hidden');
    el.fileError.textContent = `파일 크기가 100MB를 초과합니다. (${formatBytes(file.size)})`;
    el.fileError.classList.remove('hidden');
    return;
  }

  state.selectedFile = file;
  el.selectedFileName.textContent = `${file.name} (${formatBytes(file.size)})`;
  el.selectedFileInfo.classList.remove('hidden');
}

function updateUploadProgress(percent, statusText) {
  el.uploadProgressBox.classList.remove('hidden');
  el.uploadProgressBar.style.width = `${percent}%`;
  el.uploadPercentText.textContent = `${percent}%`;
  if (statusText) {
    el.uploadStatusText.textContent = statusText;
  }
}

async function uploadFileToDrive(file, password, onProgress) {
  onProgress(0, '업로드 인증 토큰 발급 중...');
  const tokenRes = await apiGet({ action: 'getToken', password });
  if (!tokenRes.success || !tokenRes.token) {
    throw new Error(tokenRes.error || '업로드 토큰을 발급받지 못했습니다.');
  }

  const mimeType = file.type || 'application/octet-stream';
  onProgress(0, '구글 드라이브 업로드 세션 생성 중...');

  const initRes = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${tokenRes.token}`,
        'Content-Type': 'application/json; charset=UTF-8',
        'X-Upload-Content-Type': mimeType,
        'X-Upload-Content-Length': String(file.size)
      },
      body: JSON.stringify({
        name: file.name,
        parents: [tokenRes.folderId]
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
      if (event.lengthComputable && event.total > 0) {
        const pct = Math.min(100, Math.round((event.loaded / event.total) * 100));
        onProgress(pct, `드라이브로 업로드 중... (${formatBytes(event.loaded)} / ${formatBytes(event.total)})`);
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          const uploaded = JSON.parse(xhr.responseText);
          onProgress(100, '드라이브 업로드 완료');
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
      reject(new Error('네트워크 오류로 파일 업로드에 실패했습니다.'));
    };

    xhr.send(file);
  });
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
  if (!isAdmin() || state.isUploading) return;

  const category = el.postCategorySelect.value;
  const title = el.postTitleInput.value.trim();
  const content = el.postContentInput.value;

  if (!title) {
    showToast('제목을 입력해 주세요.', 'error');
    return;
  }

  state.isUploading = true;
  el.writeSubmitBtn.disabled = true;
  el.writeCancelBtn.disabled = true;
  el.writeSubmitBtn.textContent = '처리 중...';

  try {
    let fileMeta = { fileId: '', fileName: '', fileUrl: '' };

    if (state.selectedFile) {
      fileMeta = await uploadFileToDrive(
        state.selectedFile,
        state.adminPassword,
        updateUploadProgress
      );
    }

    updateUploadProgress(
      state.selectedFile ? 100 : 50,
      '게시글을 시트에 저장하는 중...'
    );

    const res = await apiPost({
      action: 'addPost',
      password: state.adminPassword,
      category,
      title,
      content,
      fileName: fileMeta.fileName,
      fileUrl: fileMeta.fileUrl,
      fileId: fileMeta.fileId
    });

    if (!res.success) {
      throw new Error(res.error || '게시글 저장에 실패했습니다.');
    }

    if (res.post) {
      state.posts = [res.post, ...state.posts];
      renderPosts();
    }

    state.isUploading = false;
    el.writeForm.reset();
    setSelectedFile(null);
    el.uploadProgressBox.classList.add('hidden');
    closeModal(el.writeModal);
    showToast('게시글이 등록되었습니다.', 'success');
    await loadPosts(false);
  } catch (err) {
    showToast(err.message || '게시글 등록 중 오류가 발생했습니다.', 'error');
  } finally {
    state.isUploading = false;
    el.writeSubmitBtn.disabled = false;
    el.writeCancelBtn.disabled = false;
    el.writeSubmitBtn.textContent = '등록하기';
  }
}

async function handleDeletePost() {
  if (!isAdmin() || !state.selectedPostId) return;
  if (!window.confirm('이 게시글과 첨부파일을 삭제하시겠습니까?')) return;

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

  el.openWriteModalBtn.addEventListener('click', () => {
    el.uploadProgressBox.classList.add('hidden');
    el.fileError.classList.add('hidden');
    if (state.activeCategory !== '전체' && state.categories.includes(state.activeCategory)) {
      el.postCategorySelect.value = state.activeCategory;
    } else if (el.postCategorySelect.options.length > 0) {
      el.postCategorySelect.selectedIndex = 0;
    }
    openModal(el.writeModal);
    setTimeout(() => el.postTitleInput.focus(), 50);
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
    const file = e.target.files && e.target.files[0];
    setSelectedFile(file || null);
  });

  el.clearFileBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    setSelectedFile(null);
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
    const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (file) {
      setSelectedFile(file);
    }
  });

  el.loginForm.addEventListener('submit', handleLoginSubmit);
  el.writeForm.addEventListener('submit', handleWriteSubmit);
  el.deletePostBtn.addEventListener('click', handleDeletePost);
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
  await loadBoardData(true);
}

init();
