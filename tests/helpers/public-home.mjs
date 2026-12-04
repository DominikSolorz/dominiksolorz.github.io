// Public demo is deliberately absent from the embedded authentication page.
export const embeddedPublicHome=html=>html
 .replace(/<section class="mktContainer hsDemoLive"[\s\S]*?<\/section>\s*/,'')
 .replace('href="#hs-demo"','href="./#hs-demo"').trimEnd();
