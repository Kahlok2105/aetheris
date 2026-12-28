import { render } from 'preact';
import { createPhaserGame } from './game/PhaserGame';
import { loadAccountFromStorage, setupAutoSave } from './platform/storage';
import { App } from './ui/App';
import { createGameBridge } from './ui/bridge/gameBridge';
import { ComponentDemo } from './ui/components/ComponentDemo';
import './ui/styles/tokens.css';
import './ui/styles.css';

const uiRoot = document.getElementById('ui-overlay');
const isDemo =
  typeof window !== 'undefined' &&
  new URLSearchParams(window.location.search).get('ui-demo') === '1';

if (uiRoot && isDemo) {
  render(<ComponentDemo />, uiRoot);
} else {
  const store = loadAccountFromStorage();
  setupAutoSave(store);

  const phaserHandle = createPhaserGame('game-container', store);
  const bridge = createGameBridge(store, phaserHandle);

  if (uiRoot) {
    render(<App bridge={bridge} />, uiRoot);
  }
}
