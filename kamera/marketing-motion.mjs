// HOME SECURITY: progressive enhancement for public marketing pages only.
// No camera, account, recording or support state is read or changed here.
const site = document.querySelector('#publicHome.mktSite') || document.querySelector('body.marketingPage');
if (site) {
  // Independent of the fold-out: the embedded landing and a failed book module still get December art.
  if(document.documentElement?.dataset&&new Date().getMonth()===11){
    document.documentElement.dataset.hsPublicDecember='';
    const winterFallback=()=>{
      if(site.hidden||site.querySelector('.hsDecemberHomeArt'))return;
      const frame=site.querySelector('.hsHeroVisual'),image=frame?.querySelector('img');
      if(!image||image.dataset.hsDecemberFallback)return;
      const url=new URL('/kamera/assets/december-book-cover.webp',document.baseURI);
      const old={src:image.getAttribute('src'),srcset:image.getAttribute('srcset'),sizes:image.getAttribute('sizes'),alt:image.alt};
      image.dataset.hsDecemberFallback='1';
      image.addEventListener('error',()=>{
        if(old.srcset)image.setAttribute('srcset',old.srcset);if(old.sizes)image.setAttribute('sizes',old.sizes);
        image.src=old.src;image.alt=old.alt;delete frame.dataset.hsWinterArt;
      },{once:true});
      image.addEventListener('load',()=>{
        if(image.src!==url.href)return;
        frame.dataset.hsWinterArt='1';image.alt='';
        const caption=frame.querySelector('figcaption');
        if(caption&&(document.documentElement.lang||'pl').startsWith('pl'))caption.textContent='Ilustracja świąteczna';
      },{once:true});
      image.removeAttribute('srcset');image.removeAttribute('sizes');image.src=url.href;
    };
    window.setTimeout?.(winterFallback,350);
    if(site.hidden&&site.id==='publicHome'&&typeof MutationObserver==='function'){
      const watch=new MutationObserver(()=>{if(!site.hidden){watch.disconnect();winterFallback();}});
      watch.observe(site,{attributes:true,attributeFilter:['hidden']});
    }
  }

  const header = site.querySelector('.mktHeader');
  const navigation = header?.querySelector('nav[aria-label="Nawigacja strony"]');
  const internalLinks = [...(navigation?.querySelectorAll('a[href^="#"]') || [])];
  const navSections = internalLinks.map(link => {
    const id = link.getAttribute('href')?.slice(1) || '';
    return { link, section: document.getElementById(id) };
  }).filter(item => item.section && site.contains(item.section));
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const backToTop = document.createElement('button');
  backToTop.type = 'button';
  backToTop.className = 'mktBackToTop';
  backToTop.setAttribute('aria-label', 'Wróć na początek strony');
  backToTop.hidden = true;
  const arrow = document.createElement('span');
  arrow.textContent = '↑';
  arrow.setAttribute('aria-hidden', 'true');
  backToTop.append(arrow, document.createTextNode('Na górę'));
  site.append(backToTop);

  const isPublicVisible = () => site === document.body || !site.hidden;
  const doc = document.documentElement;
  let frameScheduled = false;
  const refresh = () => {
    frameScheduled = false;
    if (!isPublicVisible()) {
      backToTop.hidden = true;
      return;
    }
    const y = Math.max(0, window.scrollY || 0);
    // At the top, all scroll state is known without measuring layout. Reading
    // scrollHeight/header rectangles here forced the first complete page layout.
    if (y === 0) {
      header?.style.setProperty('--mkt-scroll-progress', '0');
      header?.classList.toggle('mktIsScrolled', false);
      backToTop.hidden = true;
      for (const item of navSections) item.link.removeAttribute('aria-current');
      return;
    }
    const scrollable = Math.max(1, doc.scrollHeight - window.innerHeight);
    const ratio = Math.min(1, y / scrollable);
    // Read layout before changing styles; alternating reads and writes forces reflow.
    const threshold = (header?.getBoundingClientRect().height || 80) + 55;
    let active = null;
    for (const item of navSections) {
      if (item.section.getBoundingClientRect().top <= threshold) active = item.link;
    }
    header?.style.setProperty('--mkt-scroll-progress', String(ratio));
    header?.classList.toggle('mktIsScrolled', y > 12);
    backToTop.hidden = y < 600;
    for (const item of navSections) {
      if (item.link === active) item.link.setAttribute('aria-current', 'location');
      else item.link.removeAttribute('aria-current');
    }
  };
  const scheduleRefresh = () => {
    if (frameScheduled) return;
    frameScheduled = true;
    window.requestAnimationFrame(refresh);
  };
  window.addEventListener('scroll', scheduleRefresh, { passive: true });
  window.addEventListener('resize', scheduleRefresh, { passive: true });
  window.addEventListener('pageshow', scheduleRefresh);
  backToTop.addEventListener('click', () => {
    window.scrollTo({ top: 0, behavior: reducedMotion.matches ? 'auto' : 'smooth' });
    const firstLink = header?.querySelector('.mktBrand');
    firstLink?.focus({ preventScroll: true });
  });

  // Focus remains visible even when keyboard users arrive before the observer fires.
  const revealTargets = [...site.querySelectorAll(
    '.mktSectionHead,.mktStageHeading,.mktFeature,.mktVisualFigure,.mktVisualCopy,' +
    '.mktScenarioCard,.mktPrivacyCopy,.mktPrivacyPanel,.mktRoadmap article,' +
    '.mktDecisionLead,.mktDecisionOptions article,.mktPost,.mktAiLayout > div,' +
    '.mktFaq details,.mktContactBand .mktContainer,.mktPageMain > .mktPageTitle,' +
    '.mktPageMain > .mktPageLead,.mktPageMain > .mktArticleLayout'
  )];
  let revealObserver = null;
  const reveal = element => {
    element.classList.add('mktIsVisible');
    revealObserver?.unobserve(element);
  };
  const configureReveals = () => {
    revealObserver?.disconnect();
    revealObserver = null;
    if (reducedMotion.matches || !('IntersectionObserver' in window)) {
      for (const element of revealTargets) {
        element.classList.remove('mktWillReveal', 'mktIsVisible');
        element.style.removeProperty('--mkt-delay');
      }
      return;
    }
    let pendingIndex = 0;
    // Let the browser report visibility asynchronously. Measuring every card at
    // startup forced a complete layout and could delay the first mobile paint.
    revealObserver = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          reveal(entry.target);
        } else if (!entry.target.classList.contains('mktIsVisible')) {
          entry.target.style.setProperty('--mkt-delay', String((pendingIndex++ % 3) * 65) + 'ms');
          entry.target.classList.add('mktWillReveal');
        }
      }
    }, { threshold: 0, rootMargin: '0px 0px 100px 0px' });
    for (const element of revealTargets) {
      // Content stays visible until the observer confirms it is off screen.
      element.classList.remove('mktWillReveal', 'mktIsVisible');
      element.style.removeProperty('--mkt-delay');
      revealObserver.observe(element);
    }
  };
  configureReveals();
  const revealOnFocus = event => {
    const target = event.target?.closest?.('.mktWillReveal');
    if (target) reveal(target);
  };
  site.addEventListener('focusin', revealOnFocus);
  if (typeof reducedMotion.addEventListener === 'function') {
    reducedMotion.addEventListener('change', configureReveals);
  } else if (typeof reducedMotion.addListener === 'function') {
    reducedMotion.addListener(configureReveals);
  }
  if (site !== document.body && 'MutationObserver' in window) {
    new MutationObserver(scheduleRefresh).observe(site, {
      attributes: true,
      attributeFilter: ['hidden']
    });
  }
  scheduleRefresh();
}
