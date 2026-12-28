export const RESOLUTION_STEPS = [256, 512, 1024, 1080, 2048];
export function resolutionSize(width, height, edge) {
  const scale = edge / Math.min(width, height);
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}
export function attachResolutionControl({ toolbar, select, getSize, getAspect = getSize, onResize }) {
  function sync() {
    const { width, height } = getSize();
    const aspect = getAspect();
    const choices = RESOLUTION_STEPS.map(edge => resolutionSize(aspect.width, aspect.height, edge));
    select.replaceChildren();
    const exact = choices.findIndex(size => size.width === width && size.height === height);
    if (exact < 0) { const option = new Option(width + ' × ' + height, 'current'); select.add(option); }
    choices.forEach((size, i) => select.add(new Option(size.width + ' × ' + size.height, String(RESOLUTION_STEPS[i]))));
    select.value = exact < 0 ? 'current' : String(RESOLUTION_STEPS[exact]);
  }
  select.addEventListener('change', () => {
    if (select.value === 'current') return;
    const { width, height } = getSize();
    const aspect = getAspect();
    onResize(resolutionSize(aspect.width, aspect.height, Number(select.value)));
    sync();
  });
  toolbar.addEventListener('wheel', event => {
    if (event.target.closest('select,input') || event.ctrlKey || event.metaKey || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
    if (toolbar.scrollWidth <= toolbar.clientWidth) return;
    const before = toolbar.scrollLeft;
    toolbar.scrollLeft += event.deltaY;
    if (before !== toolbar.scrollLeft) event.preventDefault();
  }, { passive: false });
  sync();
  return { sync };
}
