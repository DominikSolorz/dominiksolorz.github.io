// Public demo is deliberately absent from the embedded authentication page.
export const embeddedPublicHome=html=>html
 .replace(/<section class="mktContainer hsDemoLive"[\s\S]*?<\/section>\s*/,'')
 .replace('href="#hs-demo"','href="./#hs-demo"').trimEnd();

// The stand-alone page chooses one image before modules; the panel keeps its existing hero.
export const normalizePublicHero=(html,source)=>{
 const hero=/<section class="hsHero mktContainer"[^>]*>[\s\S]*?<\/section>/;
 const intro=source.match(hero)?.[0]||'';
 const cover=/<div class="hsHomeBook" data-hs-static-book[\s\S]*?<\/section><\/div><\/div>/;
 return html.replace(cover,intro);
};
