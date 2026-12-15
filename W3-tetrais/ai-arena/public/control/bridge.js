import { tetraisKeyboard } from '../src/input/TetrAIsKeyboardManager.js';

const CHANNEL = 'tetrais-controls-v3';

export function initializeControlFrameBridge() {
  const frame = document.getElementById('controlsFrame');
  if (!frame) return;

  const onMessage = async (event) => {
    if (event.source !== frame.contentWindow) return;
    const message = event.data;
    if (message?.channel !== CHANNEL) return;
    if (message.type === 'resize') {
      const height = Number(message.height);
      if (Number.isFinite(height) && height > 0) frame.style.height = `${Math.ceil(height)}px`;
      return;
    }

    try {
      if (message.type === 'assign') {
        tetraisKeyboard.assign(message.action, message.slot, message.code);
      } else if (message.type === 'reset') {
        tetraisKeyboard.resetBindings();
      } else if (message.type === 'layout') {
        await tetraisKeyboard.setLayout(message.mode);
      } else {
        return;
      }
    } catch (error) {
      frame.contentWindow.postMessage({
        channel: CHANNEL,
        type: 'error',
        message: error.message || 'Keyboard settings could not be synchronized.',
      }, '*');
    }
  };

  const announceParent = () => {
    frame.contentWindow?.postMessage({ channel: CHANNEL, type: 'parent-hello' }, '*');
  };
  window.addEventListener('message', onMessage);
  frame.addEventListener('load', announceParent);
  announceParent();
}
