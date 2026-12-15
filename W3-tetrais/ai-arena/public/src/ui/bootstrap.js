try {
  const { initializeApp } = await import('../main.js');
  initializeApp();
  // Allow initial ResizeObservers and restored control bounds to settle before reveal.
  requestAnimationFrame(() => requestAnimationFrame(() => {
    document.documentElement.dataset.uiState = 'ready';
  }));
} catch (error) {
  document.documentElement.dataset.uiState = 'error';
  console.error('TetrAIs UI initialization failed:', error);
  const message = document.createElement('div');
  message.id = 'ui-init-error';
  message.setAttribute('role', 'alert');
  message.textContent = 'Interface initialization failed. Reload to retry.';
  document.body.append(message);
}
