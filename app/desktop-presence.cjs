/** Reports changes in system idle state while the feature is enabled. */
const IDLE_SECONDS = 5 * 60;
const POLL_MS = 2_000;

function watchDesktopPresence(monitor, changed) {
  let last;
  let locked = false;
  let suspended = false;

  function sample() {
    let state = 'unknown';
    if (locked || suspended) state = 'locked';
    else {
      try { state = monitor.getSystemIdleState(IDLE_SECONDS); } catch { /* idle state is unavailable */ }
    }
    if (state === last) return;
    last = state;
    changed(state);
  }

  const lock = () => { locked = true; sample(); };
  const unlock = () => { locked = false; sample(); };
  const suspend = () => { suspended = true; sample(); };
  const resume = () => { suspended = false; sample(); };
  monitor.on('lock-screen', lock);
  monitor.on('unlock-screen', unlock);
  monitor.on('suspend', suspend);
  monitor.on('resume', resume);
  sample();
  const timer = setInterval(sample, POLL_MS);

  return () => {
    clearInterval(timer);
    monitor.off('lock-screen', lock);
    monitor.off('unlock-screen', unlock);
    monitor.off('suspend', suspend);
    monitor.off('resume', resume);
  };
}

module.exports = { watchDesktopPresence };
