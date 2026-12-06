// ==========================================================================
// PINSPIRE — CREATE PIN & IMAGE UPLOAD (public/js/create.js)
// ==========================================================================

import { apiRequest, getToken, showToast } from './api.js';
import { escapeHtml } from './app.js';

document.addEventListener('DOMContentLoaded', () => {
  const alertEl = document.getElementById('create-alert');
  if (!getToken()) {
    alertEl.textContent = 'You must be logged in to create a pin. Redirecting to login...';
    alertEl.className = 'form-alert show error';
    setTimeout(() => {
      window.location.href = '/login.html';
    }, 1100);
    return;
  }

  const fileInput = document.getElementById('pin-image-input');
  const dropzone = document.getElementById('upload-dropzone');
  const previewImg = document.getElementById('image-preview');
  const placeholder = document.getElementById('upload-placeholder');
  const tagsInput = document.getElementById('pin-tags');
  const tagsPreview = document.getElementById('tag-preview-row');
  const form = document.getElementById('create-pin-form');
  const submitBtn = document.getElementById('create-submit');

  let selectedFile = null;

  function showPreview(file) {
    if (!file) return;
    selectedFile = file;
    const reader = new FileReader();
    reader.onload = (e) => {
      previewImg.src = e.target.result;
      previewImg.style.display = 'block';
      placeholder.style.display = 'none';
    };
    reader.readAsDataURL(file);
  }

  fileInput.addEventListener('change', () => {
    if (fileInput.files && fileInput.files[0]) {
      showPreview(fileInput.files[0]);
    }
  });

  dropzone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropzone.classList.add('dragover');
  });

  dropzone.addEventListener('dragleave', () => {
    dropzone.classList.remove('dragover');
  });

  dropzone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropzone.classList.remove('dragover');
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      showPreview(e.dataTransfer.files[0]);
    }
  });

  tagsInput.addEventListener('input', () => {
    const tags = tagsInput.value
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean)
      .slice(0, 10);
    tagsPreview.innerHTML = tags.map((t) => `<span class="glass-pill">#${escapeHtml(t)}</span>`).join('');
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    alertEl.className = 'form-alert';

    const title = document.getElementById('pin-title').value.trim();
    const description = document.getElementById('pin-description').value.trim();
    const tags = tagsInput.value.trim();

    if (!selectedFile) {
      alertEl.textContent = 'Please select an image to upload.';
      alertEl.className = 'form-alert show error';
      return;
    }
    if (!title) {
      alertEl.textContent = 'Please enter a pin title.';
      alertEl.className = 'form-alert show error';
      return;
    }

    const formData = new FormData();
    formData.append('image', selectedFile);
    formData.append('title', title);
    formData.append('description', description);
    formData.append('tags', tags);

    submitBtn.disabled = true;
    submitBtn.textContent = 'Publishing...';

    try {
      const data = await apiRequest('/api/pins', {
        method: 'POST',
        body: formData,
      });
      showToast('Pin published and added to Home Feed!', 'success');
      window.location.href = `/pin.html?id=${data.pin.id}`;
    } catch (err) {
      alertEl.textContent = err.message;
      alertEl.className = 'form-alert show error';
      submitBtn.disabled = false;
      submitBtn.textContent = 'Publish Pin';
    }
  });
});
