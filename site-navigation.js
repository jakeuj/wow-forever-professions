const menu = document.querySelector('.site-menu');
const narrow = matchMedia('(max-width: 740px)');

function setMenuLayout() {
  menu.open = !narrow.matches;
}

setMenuLayout();
narrow.addEventListener('change', setMenuLayout);
menu.addEventListener('keydown', event => {
  if (event.key !== 'Escape' || !narrow.matches || !menu.open) return;
  menu.open = false;
  menu.querySelector('summary').focus();
});
