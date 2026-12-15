'use strict';
(() => {
  const hello = document.getElementById('duoyuHello');
  const message = document.getElementById('duoyuMessage');
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const greetings = ['嗨，我是外快。发现一个机会，先试一小步。', '有点头绪了？记下来，下次接着试。'];
  let greeting = 0;
  let animation;
  function cancel(){animation?.cancel();animation=null}
  reduced.addEventListener?.('change',cancel);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)cancel()});
  addEventListener('pagehide',cancel);

  function celebrate(element) {
    animation?.cancel();
    if (document.hidden || reduced.matches || typeof element?.animate !== 'function') return;
    animation = element.animate([
      { transform: 'translateY(0) rotate(0)' },
      { transform: 'translateY(-10px) rotate(-5deg)', offset: .35 },
      { transform: 'translateY(-2px) rotate(3deg)', offset: .68 },
      { transform: 'translateY(0) rotate(0)' }
    ], { duration: 480, easing: 'cubic-bezier(.2,.75,.25,1)' });
  }

  hello?.addEventListener('click', () => {
    message.textContent = greetings[greeting++ % greetings.length];
    const art=hello.querySelector('img');
    animation?.cancel();
    if(!document.hidden&&!reduced.matches&&art?.animate)animation=art.animate([{transform:'scale(1)'},{transform:'scale(.975)',offset:.22},{transform:'scale(1.025)',offset:.62},{transform:'scale(1)'}],{duration:440,easing:'cubic-bezier(.22,.8,.24,1)'});
  });
  document.addEventListener('sf-duoyu-success', event => {
    celebrate(event.detail?.target || document.querySelector('.sf-member-profile img'));
  });
})();
