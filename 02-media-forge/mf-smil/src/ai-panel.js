export function toggleAIPanel() {
  const body = document.getElementById('ai-panel-body');
  const delta = document.getElementById('ai-delta');
  if (!body || !delta) return;
  const open = body.style.display !== 'none';
  body.style.display = open ? 'none' : 'flex';
  delta.style.transform = open ? 'rotate(0deg)' : 'rotate(180deg)';
}

export function setAIMode(mode) {
  const projectBtn = document.getElementById('ai-mode-project');
  const layerBtn = document.getElementById('ai-mode-layer');
  const projectBody = document.getElementById('ai-mode-project-body');
  const layerBody = document.getElementById('ai-mode-layer-body');
  if (!projectBtn || !layerBtn || !projectBody || !layerBody) return;
  const project = mode === 'project';
  projectBtn.style.background = project ? 'rgba(245,158,11,0.15)' : 'transparent';
  projectBtn.style.opacity = project ? '1' : '0.5';
  projectBtn.style.color = project ? '#f59e0b' : '#ffffff';
  layerBtn.style.background = project ? 'transparent' : 'rgba(245,158,11,0.15)';
  layerBtn.style.opacity = project ? '0.5' : '1';
  layerBtn.style.color = project ? '#ffffff' : '#f59e0b';
  projectBody.style.display = project ? 'flex' : 'none';
  layerBody.style.display = project ? 'none' : 'flex';
}

