// ==========================================================================
// PINSPIRE — SIGN UP & LOG IN HANDLERS (public/js/auth.js)
// ==========================================================================

import { apiRequest, getToken, setSession, showToast } from './api.js';

function showAlert(el, message, type = 'error') {
  el.textContent = message;
  el.className = `form-alert show ${type}`;
}

function hideAlert(el) {
  el.className = 'form-alert';
  el.textContent = '';
}

document.addEventListener('DOMContentLoaded', () => {
  // Redirect already authenticated users straight to home
  if (getToken()) {
    window.location.replace('/index.html');
    return;
  }

  // Password visibility toggles
  document.querySelectorAll('[data-toggle-password]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const targetId = btn.getAttribute('data-toggle-password');
      const input = document.getElementById(targetId);
      if (!input) return;
      const isPassword = input.type === 'password';
      input.type = isPassword ? 'text' : 'password';
      btn.textContent = isPassword ? 'Hide' : 'Show';
    });
  });

  // Sign Up Form
  const signupForm = document.getElementById('signup-form');
  if (signupForm) {
    const alertEl = document.getElementById('auth-alert');
    const submitBtn = document.getElementById('signup-submit');

    signupForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      hideAlert(alertEl);

      const username = document.getElementById('username').value.trim();
      const email = document.getElementById('email').value.trim();
      const password = document.getElementById('password').value;
      const bio = document.getElementById('bio').value.trim();

      if (username.length < 3) {
        return showAlert(alertEl, 'Username must be at least 3 characters.');
      }
      if (password.length < 6) {
        return showAlert(alertEl, 'Password must be at least 6 characters.');
      }

      submitBtn.disabled = true;
      submitBtn.textContent = 'Creating account...';

      try {
        const data = await apiRequest('/api/auth/signup', {
          method: 'POST',
          body: JSON.stringify({ username, email, password, bio }),
        });

        setSession(data.token, data.user);
        showAlert(alertEl, 'Account created! Redirecting...', 'success');
        showToast(`Welcome to Pinspire, @${data.user.username}!`, 'success');
        setTimeout(() => {
          window.location.href = '/index.html';
        }, 500);
      } catch (err) {
        showAlert(alertEl, err.message);
        submitBtn.disabled = false;
        submitBtn.textContent = 'Create Account';
      }
    });
  }

  // Log In Form
  const loginForm = document.getElementById('login-form');
  if (loginForm) {
    const alertEl = document.getElementById('auth-alert');
    const submitBtn = document.getElementById('login-submit');

    loginForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      hideAlert(alertEl);

      const identifier = document.getElementById('identifier').value.trim();
      const password = document.getElementById('password').value;

      if (!identifier || !password) {
        return showAlert(alertEl, 'Please enter your email or username and password.');
      }

      submitBtn.disabled = true;
      submitBtn.textContent = 'Logging in...';

      try {
        const data = await apiRequest('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ identifier, password }),
        });

        setSession(data.token, data.user);
        showAlert(alertEl, 'Login successful! Redirecting...', 'success');
        showToast(`Welcome back, @${data.user.username}!`, 'success');
        setTimeout(() => {
          window.location.href = '/index.html';
        }, 450);
      } catch (err) {
        showAlert(alertEl, err.message);
        submitBtn.disabled = false;
        submitBtn.textContent = 'Log In';
      }
    });
  }
});
