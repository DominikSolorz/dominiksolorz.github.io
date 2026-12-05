// Accessed only from an already unlocked owner panel. Nothing is stored in
// localStorage or shared with the public home page.
const modes=new Set(['once','always','manual']);
export const defaultBookPreference=()=>({show_mode:'once',last_page:0,finished:false});
export function normalizeBookPreference(row){
 return {show_mode:modes.has(row?.show_mode)?row.show_mode:'once',
  last_page:Number.isInteger(row?.last_page)?Math.max(0,Math.min(24,row.last_page)):0,
  finished:row?.finished===true};
}
export function autoBookPage({preference,shown,open}){
 if(!preference||shown||open||preference.show_mode==='manual')return null;
 if(preference.show_mode==='always')return preference.finished?0:preference.last_page;
 return preference.finished?null:preference.last_page;
}
export async function connectBookPreference(authProvider=()=>import('./auth.js?v=20')){
 const {usesNeonAccounts,accountClient,currentAccountUser}=await authProvider();
 if(!usesNeonAccounts)return null;
 const user=await currentAccountUser();
 if(!user?.id)return null;
 const table=()=>accountClient.from('panel_book_preferences');
 const {data,error}=await table().select('show_mode,last_page,finished').eq('user_id',user.id).maybeSingle();
 if(error)throw error;
 let queue=Promise.resolve();
 return {
  preference:normalizeBookPreference(data),
  save(changes){
   const safe={};
   if(modes.has(changes.show_mode))safe.show_mode=changes.show_mode;
   if(Number.isInteger(changes.last_page))safe.last_page=Math.max(0,Math.min(24,changes.last_page));
   if(typeof changes.finished==='boolean')safe.finished=changes.finished;
   if(!Object.keys(safe).length)return queue;
   // Serialize this tab's saves; a chosen mode does not overwrite page progress.
   queue=queue.catch(()=>{}).then(async()=>{
    const result=await table().upsert({user_id:user.id,...safe},{onConflict:'user_id',defaultToNull:false});
    if(result.error)throw result.error;
   });
   return queue;
  }
 };
}
