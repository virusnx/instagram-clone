window.currentUser = null;
window.authReady = false;
window.authCallbacks = [];

window.onAuthReady = function(fn) {
  if (window.authReady) {
    fn(window.currentUser);
  } else {
    window.authCallbacks.push(fn);
  }
};

(async function() {
  const publicPaths = ['/login.html', '/login'];
  const currentPath = window.location.pathname;
  const isPublic = publicPaths.includes(currentPath);

  if (!window.api) {
    console.error('api.js must be loaded before auth.js');
    window.authReady = true;
    window.authCallbacks.forEach(fn => fn(null));
    return;
  }

  const token = localStorage.getItem('access_token');
  if (!token) {
    if (!isPublic) {
      window.location.href = '/login.html';
      return;
    }
    window.currentUser = null;
    window.authReady = true;
    window.authCallbacks.forEach(fn => fn(null));
    return;
  }

  try {
    const profile = await window.api.getMyProfile();
    window.currentUser = profile;
    if (isPublic) {
      window.location.href = '/';
      return;
    }
  } catch (err) {
    console.warn('Auth check failed:', err.message);
    window.api.clearTokens();
    if (!isPublic) {
      window.location.href = '/login.html';
      return;
    }
    window.currentUser = null;
  }

  window.authReady = true;
  window.authCallbacks.forEach(fn => fn(window.currentUser));
})();
