package pl.solorz.homesecurity;

import org.json.JSONObject;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;

final class UpdateFeed {
    private static final String MANIFEST = "https://dominiksolorz.github.io/kamera/android-update.json";

    static final class Disabled extends IOException {}

    static final class Offer {
        final long version, size;
        final String name, url, sha256;

        Offer(long version, long size, String name, String url, String sha256) {
            this.version = version;
            this.size = size;
            this.name = name;
            this.url = url;
            this.sha256 = sha256;
        }
    }

    private UpdateFeed() {}

    static Offer check(String packageName, long installedVersion) throws Exception {
        HttpURLConnection connection = (HttpURLConnection) new URL(MANIFEST).openConnection();
        connection.setConnectTimeout(10000);
        connection.setReadTimeout(15000);
        connection.setInstanceFollowRedirects(false);
        connection.setRequestProperty("Cache-Control", "no-cache");
        JSONObject data;
        try {
            if (connection.getResponseCode() != 200) throw new IOException("manifest response");
            try (InputStream input = connection.getInputStream(); ByteArrayOutputStream output = new ByteArrayOutputStream()) {
                byte[] buffer = new byte[4096];
                for (int count; (count = input.read(buffer)) != -1;) {
                    if (Thread.currentThread().isInterrupted() || output.size() + count > 32768)
                        throw new IOException("manifest interrupted or too large");
                    output.write(buffer, 0, count);
                }
                data = new JSONObject(output.toString("UTF-8"));
            }
        } finally {
            connection.disconnect();
        }
        if (!data.optBoolean("enabled", false)) throw new Disabled();
        String offeredPackage = data.getString("packageName");
        long version = data.getLong("versionCode");
        if (!packageName.equals(offeredPackage)) throw new IOException("unexpected package");
        if (version <= installedVersion) return null;
        long size = data.getLong("size");
        String url = data.getString("url");
        String hash = data.getString("sha256");
        String name = data.getString("versionName");
        if (!UpdatePolicy.valid(offeredPackage, packageName, version, installedVersion, url, hash, size)
            || !name.matches("[0-9][0-9A-Za-z.+_-]{0,39}")) throw new IOException("invalid update offer");
        return new Offer(version, size, name, url, hash);
    }
}
