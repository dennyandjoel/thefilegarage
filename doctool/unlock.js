(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const modal = $('pwModal'), input = $('pwInput'), error = $('pwError');
  let answer = null;
  pdfjsLib.GlobalWorkerOptions.workerSrc = 'vendor/pdf.worker.min.js';

  function finish(value) {
    if (modal.open) modal.close();
    input.value = '';
    const done = answer;
    answer = null;
    if (done) done(value);
  }

  function ask(message) {
    error.textContent = message;
    if (!modal.open) modal.showModal();
    input.focus();
    return new Promise(resolve => { answer = resolve; });
  }

  $('pwContinue').addEventListener('click', () => {
    if (input.value) finish(input.value);
    else error.textContent = 'Enter the password.';
  });
  $('pwCancel').addEventListener('click', () => finish(null));
  modal.addEventListener('keydown', e => {
    if (e.key === 'Enter' && e.target === input) $('pwContinue').click();
  });
  modal.addEventListener('cancel', e => { e.preventDefault(); finish(null); });
  modal.addEventListener('close', () => { if (!modal.open && answer) finish(null); });

  // True if the password opens the file, false if it is wrong or missing
  async function opens(bytes, password) {
    const task = pdfjsLib.getDocument({ data: bytes.slice(), password, isEvalSupported: false });
    try {
      await task.promise;
      return true;
    } catch (err) {
      if (err.name === 'PasswordException') return false;
      throw err;
    } finally {
      task.destroy();
    }
  }

  async function decrypt(bytes, password) {
    const qpdf = await Module({ locateFile: () => 'vendor/qpdf.wasm' });
    try {
      qpdf.FS.writeFile('/in.pdf', bytes);
      qpdf.callMain(['--password=' + password, '--decrypt', '/in.pdf', '/out.pdf']);
      return qpdf.FS.readFile('/out.pdf');
    } finally {
      for (const path of ['/in.pdf', '/out.pdf']) {
        try { qpdf.FS.unlink(path); } catch (_) { /* not created */ }
      }
    }
  }

  window.pdfUnlockCancel = () => finish(null);

  // Resolves to { cancelled } or { bytes }, where bytes is null for unprotected files
  window.pdfUnlock = async file => {
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (!new TextDecoder('latin1').decode(bytes).includes('/Encrypt')) return { bytes: null };
    let password = '';
    let message = '';
    try {
      if (await opens(bytes, password)) {
        // Opens without a password: only run qpdf if the file really is encrypted
        let encrypted = true;
        try {
          encrypted = (await PDFLib.PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false })).isEncrypted;
        } catch (_) { /* cannot tell, so let qpdf handle it */ }
        if (!encrypted) return { bytes: null };
      } else {
        do {
          password = await ask(message);
          if (password === null) return { cancelled: true };
          message = 'Incorrect password. Try again.';
        } while (!(await opens(bytes, password)));
      }
    } catch (_) {
      return { bytes: null }; // unreadable: the audit reports what is wrong
    }
    return { bytes: await decrypt(bytes, password) };
  };
})();
