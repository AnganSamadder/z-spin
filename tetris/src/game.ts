import { GameScene } from './scenes/GameScene';

try {
  new GameScene();
} catch (failure) {
  const notice = document.getElementById('notice');
  if (notice)
    notice.textContent =
      'Z-Spin could not start. Reload the page or check your browser’s canvas support.';
  console.error(failure);
}
