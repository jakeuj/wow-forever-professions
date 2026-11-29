// 巨集卡片的複製按鈕：按鈕 data-copy-target 指向 <code> 的 id，狀態寫進同一張卡片的 [data-copy-status]。
document.querySelectorAll('[data-copy-target]').forEach(button => {
  const target = document.getElementById(button.dataset.copyTarget);
  const status = button.closest('.macro-card, .threat-cvar')?.querySelector('[data-copy-status]');
  const label = button.querySelector('[data-copy-label]');
  if (!target || !label) return;
  const defaultLabel = label.textContent;
  let resetTimer;

  button.hidden = false;
  button.addEventListener('click', async () => {
    if (status) status.textContent = '';
    try {
      await navigator.clipboard.writeText(target.textContent.trim());
      clearTimeout(resetTimer);
      label.textContent = '已複製';
      button.classList.add('is-copied');
      resetTimer = setTimeout(() => {
        label.textContent = defaultLabel;
        button.classList.remove('is-copied');
      }, 2400);
      if (status) status.textContent = '已複製，到遊戲巨集視窗貼上。';
    } catch {
      const range = document.createRange();
      range.selectNodeContents(target);
      const selection = getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      if (status) status.textContent = '無法自動複製，已選取巨集文字，請按 Ctrl+C。';
    }
  });
});
