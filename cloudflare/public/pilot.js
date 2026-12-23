'use strict';

const pilotForm = document.getElementById('pilotForm');
const email = pilotForm.elements.email;
const followUp = pilotForm.elements.allowContact;
const receipt = document.getElementById('pilotReceipt');
const withdrawForm = document.getElementById('pilotWithdrawForm');
const copy = document.getElementById('pilotCopy');
const codePattern = /^[a-f0-9]{32}$/;

function showMessage(id, message, error = false) {
  const node = document.getElementById(id);
  node.textContent = message;
  node.dataset.error = String(error);
}

function updateContact() {
  document.getElementById('pilotEmailField').hidden = !followUp.checked;
  email.disabled = !followUp.checked;
  email.required = followUp.checked;
  if (!followUp.checked) email.value = '';
}

async function send(path, data) {
  const response = await fetch(path, {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify(data)
  });
  const result = await response.json().catch(() => null);
  if (!response.ok) throw new Error(result?.error || '请求暂未完成，请稍后重试。');
  return result;
}

followUp.addEventListener('change', updateContact);
updateContact();

pilotForm.addEventListener('submit', async event => {
  event.preventDefault();
  const button = event.submitter || pilotForm.querySelector('button[type="submit"]');
  if (button.disabled) return;
  button.disabled = true;
  showMessage('pilotStatus', '正在提交…');
  try {
    const result = await send('/api/pilot', {
      kind: pilotForm.elements.kind.value,
      frequency: pilotForm.elements.frequency.value,
      description: pilotForm.elements.description.value.trim(),
      consent: pilotForm.elements.consent.checked,
      allowContact: followUp.checked,
      email: followUp.checked ? email.value.trim() : ''
    });
    if (!codePattern.test(result?.withdrawCode || '')) throw new Error('未能确认回执，请勿连续提交。');
    const code = result.withdrawCode;
    document.getElementById('pilotCode').textContent = code;
    withdrawForm.elements.code.value = code;
    copy.hidden = !navigator.clipboard?.writeText;
    receipt.hidden = false;
    pilotForm.reset();
    updateContact();
    showMessage('pilotStatus', '');
    showMessage('pilotCopyStatus', '');
    document.getElementById('pilotReceiptTitle').focus();
  } catch (error) {
    showMessage('pilotStatus', error.message || '暂未提交，请重试。', true);
  } finally {
    button.disabled = false;
  }
});

copy.addEventListener('click', async () => {
  const code = document.getElementById('pilotCode').textContent;
  if (!codePattern.test(code)) return;
  try {
    await navigator.clipboard.writeText(code);
    showMessage('pilotCopyStatus', '已复制撤回码。');
  } catch {
    showMessage('pilotCopyStatus', '复制失败，请选中撤回码手动复制。', true);
  }
});

withdrawForm.addEventListener('submit', async event => {
  event.preventDefault();
  const button = event.submitter || withdrawForm.querySelector('button[type="submit"]');
  if (button.disabled) return;
  const code = withdrawForm.elements.code.value.trim().toLowerCase();
  if (!codePattern.test(code)) {
    showMessage('pilotWithdrawStatus', '请输入 32 位撤回码。', true);
    return;
  }
  button.disabled = true;
  showMessage('pilotWithdrawStatus', '正在撤回…');
  try {
    await send('/api/pilot/withdraw', {code});
    if (document.getElementById('pilotCode').textContent === code) {
      document.getElementById('pilotCode').textContent = '';
      receipt.hidden = true;
    }
    withdrawForm.reset();
    showMessage('pilotWithdrawStatus', '撤回完成。');
  } catch (error) {
    showMessage('pilotWithdrawStatus', error.message || '暂未撤回，请重试。', true);
  } finally {
    button.disabled = false;
  }
});
