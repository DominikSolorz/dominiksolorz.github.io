package pl.solorz.homesecurity;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.job.JobInfo;
import android.app.job.JobScheduler;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;
import java.util.UUID;
import java.util.concurrent.TimeUnit;

final class UpdateNotifications {
    private static final int JOB_ID = 4211, NOTIFICATION_ID = 4212;
    private static final String CHANNEL = "app-updates", PREFS = "app-update-notifications";
    private static final String EXTRA = "pl.solorz.homesecurity.UPDATE_NOTIFICATION";

    private UpdateNotifications() {}

    static void schedule(Context context) {
        if (BuildConfig.DEBUG) return;
        JobScheduler scheduler = context.getSystemService(JobScheduler.class);
        if (scheduler == null || scheduler.getPendingJob(JOB_ID) != null) return;
        scheduler.schedule(new JobInfo.Builder(JOB_ID, new ComponentName(context, UpdateCheckJob.class))
            .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
            .setPersisted(true)
            .setPeriodic(TimeUnit.MINUTES.toMillis(15))
            .build());
    }

    static boolean shouldAskPermission(Context context) {
        return !BuildConfig.DEBUG && Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
            && context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
            && !prefs(context).getBoolean("permissionAsked", false);
    }

    static void permissionAsked(Context context) {
        prefs(context).edit().putBoolean("permissionAsked", true).apply();
    }

    static boolean canNotify(Context context) {
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        if (manager == null || !manager.areNotificationsEnabled()) return false;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
            && context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) return false;
        NotificationChannel channel = manager.getNotificationChannel(CHANNEL);
        return channel == null || channel.getImportance() != NotificationManager.IMPORTANCE_NONE;
    }

    static void announce(Context context, UpdateFeed.Offer offer) {
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        SharedPreferences state = prefs(context);
        if (manager == null || !canNotify(context) || state.getLong("announced", 0) >= offer.version) return;

        Context localized = AppLanguage.localized(context);
        manager.createNotificationChannel(new NotificationChannel(CHANNEL, localized.getString(R.string.update_channel),
            NotificationManager.IMPORTANCE_DEFAULT));
        String token = UUID.randomUUID().toString();
        Intent launch = new Intent(context, MainActivity.class)
            .addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP)
            .putExtra(EXTRA, token);
        PendingIntent open = PendingIntent.getActivity(context, NOTIFICATION_ID, launch,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        // Persist the nonce before posting so a prompt click is recognized even if the process is restarted.
        if (!state.edit().putString("token", token).putLong("announced", offer.version).commit()) return;
        Notification notification = new Notification.Builder(context, CHANNEL)
            .setSmallIcon(R.drawable.ic_refresh)
            .setContentTitle(localized.getString(R.string.update_title, offer.name))
            .setContentText(localized.getString(R.string.update_notification))
            .setContentIntent(open)
            .setAutoCancel(true)
            .build();
        try { manager.notify(NOTIFICATION_ID, notification); }
        catch (SecurityException permissionChanged) {
            state.edit().remove("token").remove("announced").apply();
        }
    }

    static boolean consumeClick(Context context, Intent intent) {
        if (intent == null || !intent.hasExtra(EXTRA)) return false;
        String token = intent.getStringExtra(EXTRA);
        intent.removeExtra(EXTRA);
        SharedPreferences state = prefs(context);
        if (token == null || !token.equals(state.getString("token", ""))) return false;
        state.edit().remove("token").apply();
        return true;
    }

    private static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }
}
