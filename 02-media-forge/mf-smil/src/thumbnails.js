export function buildSharedThumbElement({
  layer = null,
  svgContent = '',
  thumbSvg = '',
  time = 0,
  size = 120,
  playOnHover = true,
} = {}) {
  const wrapper = document.createElement('div');
  wrapper.className = 'shared-smil-thumb';
  wrapper.style.width = `${size}px`;
  wrapper.style.height = `${size}px`;
  wrapper.dataset.snapshotTime = String(time);
  const source = svgContent || thumbSvg || layer?.thumbSvg || '';
  if (source) wrapper.innerHTML = source;
  if (playOnHover) {
    wrapper.addEventListener('mouseenter', () => wrapper.classList.add('is-playing'));
    wrapper.addEventListener('mouseleave', () => wrapper.classList.remove('is-playing'));
  }
  return wrapper;
}

export function compactSvg(svg, maxLength = 4000) {
  const value = String(svg || '');
  const marker = '<!-- truncated -->';
  return value.length > maxLength
    ? value.slice(0, Math.max(0, maxLength - marker.length)) + marker
    : value;
}
