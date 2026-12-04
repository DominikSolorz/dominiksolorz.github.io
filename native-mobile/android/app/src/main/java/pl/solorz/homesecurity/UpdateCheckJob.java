package pl.solorz.homesecurity;

import android.app.job.JobParameters;
import android.app.job.JobService;

public final class UpdateCheckJob extends JobService {
    private Thread activeCheck;

    @Override public boolean onStartJob(JobParameters parameters) {
        if (!UpdateNotifications.canNotify(this)) return false;
        Thread check = new Thread(() -> {
            UpdateFeed.Offer offer = null;
            boolean retry = false;
            try {
                offer = UpdateFeed.check(getPackageName(), BuildConfig.VERSION_CODE);
            } catch (UpdateFeed.Disabled disabled) {
                // Leave the periodic check armed without requesting an early retry.
            } catch (Exception temporarilyUnavailable) {
                retry = !Thread.currentThread().isInterrupted();
            }
            UpdateFeed.Offer result = offer;
            boolean reschedule = retry;
            Thread current = Thread.currentThread();
            getMainExecutor().execute(() -> {
                if (activeCheck != current) return;
                activeCheck = null;
                if (result != null) UpdateNotifications.announce(this, result);
                jobFinished(parameters, reschedule);
            });
        }, "home-security-update-check");
        activeCheck = check;
        check.start();
        return true;
    }

    @Override public boolean onStopJob(JobParameters parameters) {
        if (activeCheck != null) activeCheck.interrupt();
        activeCheck = null;
        return true;
    }
}
