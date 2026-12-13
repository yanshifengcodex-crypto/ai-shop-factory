'use strict';
(() => {
  const hello = document.getElementById('duoyuHello');
  const message = document.getElementById('duoyuMessage');
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const greetings = ['嗨，我是外快的招财猫。挑个顺眼的，试一小步。', '有点头绪了？记下来，下次接着试。'];
  let greeting = 0;
  let animation;

  function celebrate(element) {
    animation?.cancel();
    if (reduced.matches || typeof element?.animate !== 'function') return;
    animation = element.animate([
      { transform: 'translateY(0) rotate(0)' },
      { transform: 'translateY(-10px) rotate(-5deg)', offset: .35 },
      { transform: 'translateY(-2px) rotate(3deg)', offset: .68 },
      { transform: 'translateY(0) rotate(0)' }
    ], { duration: 480, easing: 'cubic-bezier(.2,.75,.25,1)' });
  }

  hello?.addEventListener('click', () => {
    message.textContent = greetings[greeting++ % greetings.length];
    celebrate(hello.querySelector('img'));
  });
  document.addEventListener('sf-duoyu-success', event => {
    celebrate(event.detail?.target || document.querySelector('.sf-member-profile img'));
  });
})();
