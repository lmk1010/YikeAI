'use strict';
// Keep an acceptance-test window out of sight of whoever is at the computer.
//
// macOS: a window that is never shown still receives animation frames, so the
// show and focus methods are simply disabled.
//
// Windows: a window that is never shown receives about one frame per second.
// Real pointer gestures and clicks on refreshed lists then time out, so the
// window is shown off-screen instead: no taskbar button, never focusable, and
// every bounds change keeps it at x/y -32000.
const OFFSCREEN = -32000;

function ghostWindow(w) {
  w.setFocusable(false);
  if (process.platform !== 'win32') {
    w.show = w.showInactive = w.focus = () => {};
    return;
  }
  w.setSkipTaskbar(true);
  const setBounds = w.setBounds.bind(w);
  w.setBounds = (bounds, ...rest) => setBounds({ ...bounds, x: OFFSCREEN, y: OFFSCREEN }, ...rest);
  w.center = () => {};
  w.focus = () => {};
  const { width, height } = w.getBounds();
  w.setBounds({ x: OFFSCREEN, y: OFFSCREEN, width, height });
  w.showInactive();
}

// True when the person at the computer cannot see or focus this window.
function isOutOfSight(w) {
  if (w.isFocusable()) return false;
  if (!w.isVisible()) return true;
  const b = w.getBounds();
  return b.x <= OFFSCREEN && b.y <= OFFSCREEN;
}

// Chromium switches the launcher needs so an off-screen window keeps receiving
// frames on Windows; occlusion tracking would otherwise stop them.
function launchArgs() {
  return process.platform === 'win32' ? ['--disable-features=CalculateNativeWinOcclusion'] : [];
}

module.exports = { ghostWindow, isOutOfSight, launchArgs, OFFSCREEN };
