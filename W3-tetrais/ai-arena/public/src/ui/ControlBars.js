// Reuse the provided centroid-based Delta artwork without its looping animation.
const DELTA = '<svg viewBox="0 0 256 256" aria-hidden="true"><polygon points="128,51.62 194.15,166.19 61.85,166.19" fill="currentColor" fill-opacity=".08" stroke="currentColor" stroke-width="6" stroke-linejoin="round"/></svg>';

export function initializeControlBars() {
  const stage = document.querySelector('.game-column');
  const utilities = document.querySelector('.game-controls');
  const rotation = document.getElementById('rotate-buttons-float');
  const actions = [...rotation.querySelectorAll('#DropPieceButton, #settingsButton, .pauseButton')];
  const rotations = [...rotation.querySelectorAll('#rotateXButton, #rotateYButton, #rotateZButton')];
  // One group moves as a unit; utilities remain reachable when rotations collapse.
  for (let i = 0; i < rotations.length; i++) rotation.append(rotations[i], actions[i]);
  document.getElementById('mobile-control-container')?.remove();
  for (const [panel, name, id] of [
    [document.querySelector('.control-section'), 'movement', 'movement-controls'],
    [rotation, 'rotation', 'rotation-controls'],
  ]) {
    stage.append(panel);
    panel.classList.add('control-bar');
    const handle = panel.querySelector('[data-drag-handle]');
    const grip = document.createElement('span');
    grip.className = 'float-drag-grip';
    grip.setAttribute('aria-hidden', 'true');
    handle.replaceChildren(grip);
    const header = document.createElement('div');
    header.className = 'control-bar-header';
    header.append(handle);
    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'control-collapse';
    toggle.innerHTML = DELTA;
    toggle.setAttribute('aria-controls', id);
    header.append(toggle);
    const body = document.createElement('div');
    body.className = 'control-bar-body';
    body.id = id;
    body.append(...panel.children);
    panel.append(header, body);
    if (panel === rotation) {
      for (const button of rotations) button.dataset.rotationAction = 'true';
      for (const button of actions) button.dataset.utilityAction = 'true';
    }
    let expanded = true;
    try { expanded = localStorage.getItem('tetrais_' + name + '_expanded') !== 'false'; } catch {}
    let angle = 0;
    const render = () => {
      if (!expanded && body.contains(document.activeElement)) toggle.focus();
      if (panel === rotation) {
        panel.classList.toggle('rotations-collapsed', !expanded);
        rotations.forEach(button => { button.hidden = !expanded; });
      } else body.hidden = !expanded;
      toggle.setAttribute('aria-expanded', String(expanded));
      toggle.title = (expanded ? 'Collapse ' : 'Expand ') + name + ' controls';
      toggle.setAttribute('aria-label', toggle.title);
    };
    render();
    toggle.addEventListener('click', () => {
      expanded = !expanded;
      angle += 120;
      toggle.querySelector('svg').style.transform = 'rotate(' + angle + 'deg)';
      render();
      try { localStorage.setItem('tetrais_' + name + '_expanded', String(expanded)); } catch {}
    });
    // The existing drag handler binds only the handle, never this adjacent button.
    panel.addEventListener('keydown', (event) => event.stopPropagation());
    panel.addEventListener('keyup', (event) => event.stopPropagation());

  }
  // The former bottom-center wrapper is empty after reparenting.
  utilities.remove();
  for (const [id, label] of Object.entries({
    moveUpLeftButton:'Move up left', moveUpButton:'Move up', moveUpRightButton:'Move up right',
    moveLeftButton:'Move left', moveWButton:'Move down vertically', moveRightButton:'Move right',
    moveDownLeftButton:'Move down left', moveDownButton:'Move down', moveDownRightButton:'Move down right',
    'rotate-control':'Rotate Grid', 'zoom-control':'Zoom', DropPieceButton:'Drop piece',
    rotateXButton:'Rotate X', rotateYButton:'Rotate Y', rotateZButton:'Rotate Z',
  })) {
    const button = document.getElementById(id);
    button.setAttribute('aria-label', label);
    button.title = label;
  }
}
