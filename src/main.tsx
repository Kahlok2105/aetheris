import { render } from 'preact';
import { createPhaserGame } from './game/PhaserGame';
import { loadAccountFromStorage, setupAutoSave } from './platform/storage';
import { App } from './ui/App';
import './ui/styles.css';

const store = loadAccountFromStorage();
setupAutoSave(store);

const phaserHandle = createPhaserGame('game-container', store);

const uiRoot = document.getElementById('ui-overlay');
if (uiRoot) {
  render(<App store={store} phaserHandle={phaserHandle} />, uiRoot);
}
