(function () {
  const alertBox = document.getElementById('authAlert');
  const signupForm = document.getElementById('signupForm');
  const loginForm = document.getElementById('loginForm');
  const submitBtn = document.getElementById('submitBtn');

  function showError(message) {
    if (!alertBox) return;
    alertBox.textContent = message;
    alertBox.className = 'alert-box alert-box--error is-visible';
  }

  function clearError() {
    if (!alertBox) return;
    alertBox.textContent = '';
    alertBox.className = 'alert-box';
  }

  function setLoading(isLoading, defaultLabel) {
    if (!submitBtn) return;
    submitBtn.disabled = isLoading;
    submitBtn.textContent = isLoading ? 'Please wait...' : defaultLabel;
  }

  if (signupForm) {
    signupForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      clearError();

      const username = document.getElementById('username').value.trim();
      const email = document.getElementById('email').value.trim();
      const password = document.getElementById('password').value;

      if (!username || !email || !password) {
        return showError('Please fill in all fields.');
      }

      setLoading(true, 'Create Account');
      try {
        const res = await fetch('/api/auth/signup', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username, email, password })
        });
        const data = await res.json();

        if (!res.ok) {
          showError(data.error || 'Signup failed.');
          setLoading(false, 'Create Account');
          return;
        }

        window.location.href = '/index.html';
      } catch (err) {
        showError('Network error. Please check if the server is running.');
        setLoading(false, 'Create Account');
      }
    });
  }

  if (loginForm) {
    loginForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      clearError();

      const identifier = document.getElementById('identifier').value.trim();
      const password = document.getElementById('password').value;

      if (!identifier || !password) {
        return showError('Please enter your username/email and password.');
      }

      setLoading(true, 'Log In');
      try {
        const res = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ identifier, password })
        });
        const data = await res.json();

        if (!res.ok) {
          showError(data.error || 'Login failed.');
          setLoading(false, 'Log In');
          return;
        }

        window.location.href = '/index.html';
      } catch (err) {
        showError('Network error. Please check if the server is running.');
        setLoading(false, 'Log In');
      }
    });
  }
})();
