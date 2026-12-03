(function () {
  const imageInput = document.getElementById('imageInput');
  const imagePreview = document.getElementById('imagePreview');
  const dropzonePrompt = document.getElementById('dropzonePrompt');
  const form = document.getElementById('createPinForm');
  const alertBox = document.getElementById('createAlert');
  const publishBtn = document.getElementById('publishBtn');

  function showError(msg) {
    alertBox.textContent = msg;
    alertBox.className = 'alert-box alert-box--error is-visible';
  }

  imageInput.addEventListener('change', () => {
    const file = imageInput.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (e) => {
      imagePreview.src = e.target.result;
      imagePreview.style.display = 'block';
      dropzonePrompt.style.display = 'none';
    };
    reader.readAsDataURL(file);
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    alertBox.className = 'alert-box';

    const file = imageInput.files[0];
    const title = document.getElementById('title').value.trim();
    const description = document.getElementById('description').value.trim();
    const tags = document.getElementById('tags').value.trim();

    if (!file) return showError('Please select an image to upload.');
    if (!title) return showError('Please enter a title for your Pin.');

    const formData = new FormData();
    formData.append('image', file);
    formData.append('title', title);
    formData.append('description', description);
    formData.append('tags', tags);

    publishBtn.disabled = true;
    publishBtn.textContent = 'Publishing...';

    try {
      const res = await fetch('/api/pins', {
        method: 'POST',
        credentials: 'same-origin',
        body: formData
      });
      const data = await res.json();

      if (!res.ok) {
        showError(data.error || 'Failed to publish pin.');
        publishBtn.disabled = false;
        publishBtn.textContent = 'Publish Pin';
        return;
      }

      window.location.href = `/pin.html?id=${data.pin.id}`;
    } catch (err) {
      showError('Network error while uploading pin.');
      publishBtn.disabled = false;
      publishBtn.textContent = 'Publish Pin';
    }
  });
})();
