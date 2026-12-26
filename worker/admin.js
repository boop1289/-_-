document.addEventListener('click', event => {
  const button = event.target.closest('[data-print]');
  if (!button) return;
  const card = button.closest('.order-card');
  document.querySelector('.printing')?.classList.remove('printing');
  card.classList.add('printing');
  window.print();
});
window.addEventListener('afterprint', () => document.querySelector('.printing')?.classList.remove('printing'));
