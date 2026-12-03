const menuButton = document.querySelector('.menu-toggle');
const menu = document.querySelector('#main-nav');

function closeMenu() {
  menuButton.setAttribute('aria-expanded', 'false');
  menu.classList.remove('is-open');
}

menuButton.addEventListener('click', () => {
  const open = menuButton.getAttribute('aria-expanded') !== 'true';
  menuButton.setAttribute('aria-expanded', String(open));
  menu.classList.toggle('is-open', open);
});
menu.addEventListener('click', (event) => {
  if (event.target.closest('a')) closeMenu();
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && menuButton.getAttribute('aria-expanded') === 'true') {
    closeMenu();
    menuButton.focus();
  }
});
window.matchMedia('(max-width: 720px)').addEventListener('change', closeMenu);
document.documentElement.classList.add('menu-ready');

const featured = document.querySelector('.featured-media');

if (featured) {
  const slides = [...featured.querySelectorAll('.media-slide')];
  const dots = [...featured.querySelectorAll('.carousel-dots button')];
  const previous = featured.querySelector('.previous');
  const next = featured.querySelector('.next');
  let current = 0;

  function showSlide(index) {
    current = (index + slides.length) % slides.length;
    slides.forEach((slide, position) => {
      const selected = position === current;
      slide.hidden = !selected;
      dots[position].setAttribute('aria-pressed', String(selected));
    });
  }

  previous.addEventListener('click', () => showSlide(current - 1));
  next.addEventListener('click', () => showSlide(current + 1));
  dots.forEach((dot, index) => dot.addEventListener('click', () => showSlide(index)));

  previous.hidden = false;
  next.hidden = false;
  featured.querySelector('.carousel-dots').hidden = false;
}
