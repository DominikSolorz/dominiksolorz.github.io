package pl.solorz.homesecurity;

import android.content.Context;
import android.content.SharedPreferences;
import android.content.res.Configuration;
import android.os.LocaleList;
import java.util.Locale;

final class AppLanguage {
    private static final String PREFS = "home-security-ui";
    private static final String KEY = "language";
    private static final String[] CODES = {"en", "pl", "de", "fr", "es", "uk"};
    private static final String[] AUTONYMS = {"English", "Polski", "Deutsch", "Français", "Español", "Українська"};
    private AppLanguage() {}

    static String current(Context context) {
        String saved = prefs(context).getString(KEY, "en");
        for (String code : CODES) if (code.equals(saved)) return code;
        return "en";
    }
    static String[] labels() { return AUTONYMS.clone(); }
    static int selected(Context context) {
        String code = current(context);
        for (int i = 0; i < CODES.length; i++) if (CODES[i].equals(code)) return i;
        return 0;
    }
    static boolean choose(Context context, int index) {
        if (index < 0 || index >= CODES.length || CODES[index].equals(current(context))) return false;
        prefs(context).edit().putString(KEY, CODES[index]).apply();
        return true;
    }
    static Context localized(Context base) {
        Configuration configuration = new Configuration(base.getResources().getConfiguration());
        Locale locale = Locale.forLanguageTag(current(base));
        configuration.setLocales(new LocaleList(locale));
        configuration.setLayoutDirection(locale);
        return base.createConfigurationContext(configuration);
    }
    private static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }
}
