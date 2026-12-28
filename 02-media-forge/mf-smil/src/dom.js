export const $ = (selector, root = document) => root.querySelector(selector);
export const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

export const dom = {
  get,
  setText(selector, value) {
    const element = get(selector);
    if (element) element.textContent = value;
    return element;
  },
  setVisible(selector, visible) {
    const element = get(selector);
    if (element) element.hidden = !visible;
    return element;
  },
};

function get(selector) {
  return typeof selector === 'string' ? document.querySelector(selector) : selector;
}

