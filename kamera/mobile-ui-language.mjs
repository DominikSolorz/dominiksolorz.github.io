// Reviewed interface strings only. Do not copy private content into this catalog.
export const preferenceKey = 'hs-public-language';
const keys='panel home camera recordings alerts menu settings cloud appearance updates playback map profile more back openMenu closeMenu categories language scope'.split(' ');
const raw={
 pl:'Panel|Monitoring|Kamery|Nagrania|Zdarzenia|Menu|Ustawienia|Chmura|Wygląd|Aktualizacje|Mini-okno|Mapa|Mój profil|Więcej|Wstecz|Otwórz menu|Zamknij menu|Główne sekcje|Język panelu|Zmienia język menu, zakładek i nagłówków. Pozostałe ekrany mogą nadal być po polsku.',
 en:'Panel|Monitoring|Cameras|Recordings|Events|Menu|Settings|Cloud|Appearance|Updates|Picture-in-picture|Map|My profile|More|Back|Open menu|Close menu|Main sections|Panel language|Changes the language of menus, tabs and headings. Other screens may still be in Polish.',
 de:'Bedienfeld|Überwachung|Kameras|Aufnahmen|Ereignisse|Menü|Einstellungen|Cloud|Darstellung|Updates|Bild im Bild|Karte|Mein Profil|Mehr|Zurück|Menü öffnen|Menü schließen|Hauptbereiche|Sprache des Bedienfelds|Ändert die Sprache der Menüs, Registerkarten und Überschriften. Andere Ansichten können weiterhin auf Polnisch angezeigt werden.',
 fr:'Tableau de bord|Surveillance|Caméras|Enregistrements|Événements|Menu|Paramètres|Cloud|Apparence|Mises à jour|Image dans l’image|Carte|Mon profil|Plus|Retour|Ouvrir le menu|Fermer le menu|Sections principales|Langue du tableau de bord|Change la langue des menus, des onglets et des titres. Les autres écrans peuvent rester en polonais.',
 es:'Panel|Vigilancia|Cámaras|Grabaciones|Eventos|Menú|Ajustes|Nube|Apariencia|Actualizaciones|Imagen en imagen|Mapa|Mi perfil|Más|Volver|Abrir el menú|Cerrar el menú|Secciones principales|Idioma del panel|Cambia el idioma de los menús, las pestañas y los títulos. Es posible que otras pantallas sigan en polaco.',
 uk:'Панель|Спостереження|Камери|Записи|Події|Меню|Налаштування|Хмара|Вигляд|Оновлення|Картинка в картинці|Карта|Мій профіль|Більше|Назад|Відкрити меню|Закрити меню|Основні розділи|Мова панелі|Змінює мову меню, вкладок і заголовків. Інші екрани можуть залишатися польською.'
};
export const languages=Object.freeze({en:'English',pl:'Polski',de:'Deutsch',fr:'Français',es:'Español',uk:'Українська'});
export const supported=value=>typeof value==='string'&&Object.hasOwn(languages,value);
export const chooseLanguage=({query,saved}={})=>supported(query)?query:supported(saved)?saved:'en';
export const labels=Object.fromEntries(Object.entries(raw).map(([id,line])=>[id,Object.fromEntries(line.split('|').map((word,i)=>[keys[i],word]))]));
export function createMobileLanguage({location,history,storage,native=false}){
 const url=new URL(location.href);
 let saved;
 try{saved=storage().getItem(preferenceKey);}catch{}
 let language=chooseLanguage({query:url.searchParams.get('lang'),saved});
 const persist=()=>{try{storage().setItem(preferenceKey,language);}catch{}};
 // A one-time browser link hands off only an allowlisted locale. Retain the
 // existing authorization, PIN, and viewer parameters and URL fragment.
 if(!native&&supported(url.searchParams.get('lang'))){
  persist();url.searchParams.delete('lang');
  try{history.replaceState(history.state,'',url);}catch{}
 }
 return {get language(){return language;},label:key=>labels[language][key]||labels.pl[key]||'',
  select(value){if(!supported(value))return false;language=value;if(!native)persist();return true;}};
}
const settingKeys='settingsIntro sources media recording notifications remote account legal'.split(' ');
const settingLabels={
 pl:'Dostosuj swój system|Urządzenia i kamery|Obraz i dźwięk|Nagrywanie i archiwum|Powiadomienia|Dostęp zdalny|Konto i bezpieczeństwo|Prawo i dokumenty',
 en:'Make the system yours|Devices and cameras|Video and audio|Recording and archive|Notifications|Remote access|Account and security|Legal documents',
 de:'System anpassen|Geräte und Kameras|Bild und Ton|Aufzeichnung und Archiv|Benachrichtigungen|Fernzugriff|Konto und Sicherheit|Rechtliche Dokumente',
 fr:'Personnalisez votre système|Appareils et caméras|Image et son|Enregistrement et archives|Notifications|Accès à distance|Compte et sécurité|Documents juridiques',
 es:'Personaliza el sistema|Dispositivos y cámaras|Imagen y sonido|Grabación y archivo|Notificaciones|Acceso remoto|Cuenta y seguridad|Documentos legales',
 uk:'Налаштуйте систему|Пристрої та камери|Зображення і звук|Запис та архів|Сповіщення|Віддалений доступ|Обліковий запис і безпека|Правові документи'
};
for(const [id,line] of Object.entries(settingLabels)){
 for(const [index,word] of line.split('|').entries())labels[id][settingKeys[index]]=word;
}
