const doc=document.querySelector('main[data-hs-document-motion]');
if(doc){
 const headings=doc.querySelectorAll('.legalContent h2[id]');
 for(const heading of headings)heading.dataset.hsDocumentChapter='';
 if('IntersectionObserver' in window&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
  const observer=new IntersectionObserver(entries=>{
   for(const {isIntersecting,target} of entries)if(isIntersecting){
    target.dataset.hsDocumentChapter='seen';
    observer.unobserve(target);
   }
  },{threshold:.28,rootMargin:'0px 0px -24px'});
  for(const heading of headings)observer.observe(heading);
  window.addEventListener('pagehide',event=>{if(!event.persisted)observer.disconnect();});
 }
}
