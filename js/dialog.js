let dialogChain = Promise.resolve();

/**
 * Show a blocking in-game alert (OK only).
 */
function showAlert(message) {
  return enqueueDialog(() => presentDialog({ message, type: 'alert' }));
}

/**
 * Show a blocking in-game confirm (Yes / No).
 */
function showConfirm(message) {
  return enqueueDialog(() => presentDialog({ message, type: 'confirm' }));
}

function enqueueDialog(factory) {
  const next = dialogChain.then(factory);
  dialogChain = next.catch(() => {});
  return next;
}

function presentDialog({ message, type }) {
  return new Promise(resolve => {
    const overlay = document.getElementById('dialog-overlay');
    const messageEl = document.getElementById('dialog-message');
    const okBtn = document.getElementById('dialog-btn-ok');
    const cancelBtn = document.getElementById('dialog-btn-cancel');

    if (!overlay || !messageEl || !okBtn || !cancelBtn) {
      console.error('Dialog UI missing:', message);
      resolve(type === 'confirm' ? false : true);
      return;
    }

    messageEl.textContent = message;

    const isConfirm = type === 'confirm';
    cancelBtn.hidden = !isConfirm;
    okBtn.textContent = isConfirm ? 'Yes' : 'OK';

    const cleanup = () => {
      overlay.hidden = true;
      okBtn.onclick = null;
      cancelBtn.onclick = null;
      document.removeEventListener('keydown', onKeyDown);
    };

    const finish = (result) => {
      cleanup();
      resolve(result);
    };

    okBtn.onclick = () => finish(true);
    cancelBtn.onclick = () => finish(false);

    const onKeyDown = (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        finish(true);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        finish(isConfirm ? false : true);
      }
    };

    document.addEventListener('keydown', onKeyDown);
    overlay.hidden = false;
    okBtn.focus();
  });
}

/**
 * Redirect any leftover native browser dialogs to the in-game UI.
 */
function installDialogShim() {
  window.alert = (message) => showAlert(String(message));
  window.confirm = (message) => {
    console.warn('Use await showConfirm() instead of confirm():', message);
    return showConfirm(String(message));
  };
}

document.addEventListener('DOMContentLoaded', installDialogShim);
installDialogShim();