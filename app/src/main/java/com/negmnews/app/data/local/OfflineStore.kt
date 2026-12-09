package com.negmnews.app.data.local

import android.content.Context
import com.negmnews.app.data.model.Article
import com.negmnews.app.data.model.NewsCategory
import com.negmnews.app.data.model.NotificationPreferences
import com.negmnews.app.data.model.ReadHistoryEntry
import org.json.JSONArray
import org.json.JSONObject
import java.util.Calendar

class OfflineStore(context: Context) {

    private val prefs = context.getSharedPreferences("negm_news_store", Context.MODE_PRIVATE)

    var language: String
        get() = prefs.getString("language", "ar") ?: "ar"
        set(value) = prefs.edit().putString("language", value).apply()

    var darkMode: Boolean
        get() = prefs.getBoolean("dark_mode", false)
        set(value) = prefs.edit().putBoolean("dark_mode", value).apply()

    var dataSaverMode: Boolean
        get() = prefs.getBoolean("data_saver", false)
        set(value) = prefs.edit().putBoolean("data_saver", value).apply()

    var imageQuality: String
        get() = prefs.getString("image_quality", if (dataSaverMode) "low" else "high") ?: "high"
        set(value) = prefs.edit().putString("image_quality", value).apply()

    var fontStyle: String
        get() = prefs.getString("font_style", "default") ?: "default"
        set(value) = prefs.edit().putString("font_style", value).apply()

    var readerFontScale: Float
        get() = prefs.getFloat("reader_font_scale", 1.0f)
        set(value) = prefs.edit().putFloat("reader_font_scale", value).apply()

    var savedScrollIndex: Int
        get() = prefs.getInt("home_scroll_index", 0)
        set(value) = prefs.edit().putInt("home_scroll_index", value).apply()

    fun getNotificationPrefs(): NotificationPreferences {
        val breakingOnly = prefs.getBoolean("notif_breaking_only", false)
        val cats = prefs.getStringSet("notif_categories", null)
            ?: NewsCategory.entries.map { it.key }.toSet()
        val start = prefs.getInt("notif_quiet_start", 23)
        val end = prefs.getInt("notif_quiet_end", 7)
        return NotificationPreferences(breakingOnly, cats, start, end)
    }

    fun saveNotificationPrefs(np: NotificationPreferences) {
        prefs.edit()
            .putBoolean("notif_breaking_only", np.breakingOnly)
            .putStringSet("notif_categories", np.enabledCategories)
            .putInt("notif_quiet_start", np.quietHoursStart)
            .putInt("notif_quiet_end", np.quietHoursEnd)
            .apply()
    }

    fun isCurrentlyQuietHours(hourOfDay: Int = Calendar.getInstance().get(Calendar.HOUR_OF_DAY)): Boolean {
        val np = getNotificationPrefs()
        return if (np.quietHoursStart < np.quietHoursEnd) {
            hourOfDay in np.quietHoursStart until np.quietHoursEnd
        } else {
            hourOfDay >= np.quietHoursStart || hourOfDay < np.quietHoursEnd
        }
    }

    fun markArticleNotified(articleId: String): Boolean {
        val set = prefs.getStringSet("notified_ids", emptySet())?.toMutableSet() ?: mutableSetOf()
        if (!set.add(articleId)) return false
        prefs.edit().putStringSet("notified_ids", set.take(200).toSet()).apply()
        return true
    }

    fun saveBookmarks(items: List<Article>) {
        prefs.edit().putString("offline_bookmarks", serializeArticles(items)).apply()
    }

    fun loadBookmarks(): List<Article> =
        deserializeArticles(prefs.getString("offline_bookmarks", "[]") ?: "[]")

    fun cacheLatestFeed(items: List<Article>) {
        prefs.edit().putString("offline_cached_feed", serializeArticles(items.take(40))).apply()
    }

    fun loadCachedFeed(): List<Article> =
        deserializeArticles(prefs.getString("offline_cached_feed", "[]") ?: "[]")

    private fun serializeArticles(items: List<Article>): String {
        val arr = JSONArray()
        items.forEach { a ->
            arr.put(
                JSONObject().apply {
                    put("id", a.id)
                    put("dedupeHash", a.dedupeHash)
                    put("title", a.title)
                    put("summary", a.summary)
                    put("content", a.content)
                    put("category", a.category.key)
                    put("language", a.language)
                    put("isBreaking", a.isBreaking)
                    put("imageUrl", a.imageUrl)
                    put("sourceName", a.sourceName)
                    put("sourceUrl", a.sourceUrl)
                    put("locationName", a.locationName)
                    put("latitude", a.latitude)
                    put("longitude", a.longitude)
                    put("publishedAt", a.publishedAt)
                    put("updatedAt", a.updatedAt)
                    put("readMinutes", a.readMinutes)
                }
            )
        }
        return arr.toString()
    }

    private fun deserializeArticles(raw: String): List<Article> {
        val arr = runCatching { JSONArray(raw) }.getOrNull() ?: return emptyList()
        return (0 until arr.length()).mapNotNull { idx ->
            val obj = arr.optJSONObject(idx) ?: return@mapNotNull null
            Article(
                id = obj.optString("id"),
                dedupeHash = obj.optString("dedupeHash"),
                title = obj.optString("title"),
                summary = obj.optString("summary"),
                content = obj.optString("content"),
                category = NewsCategory.fromKey(obj.optString("category")),
                language = obj.optString("language", "ar"),
                isBreaking = obj.optBoolean("isBreaking"),
                imageUrl = obj.optString("imageUrl"),
                sourceName = obj.optString("sourceName"),
                sourceUrl = obj.optString("sourceUrl"),
                locationName = obj.optString("locationName"),
                latitude = obj.optDouble("latitude", 30.0444),
                longitude = obj.optDouble("longitude", 31.2357),
                publishedAt = obj.optString("publishedAt"),
                updatedAt = obj.optString("updatedAt"),
                readMinutes = obj.optInt("readMinutes", 2)
            )
        }
    }

    fun recordHistory(article: Article, scrollOffset: Int = 0) {
        val current = loadHistory().filterNot { it.articleId == article.id }.toMutableList()
        current.add(0, ReadHistoryEntry(article.id, article.title, scrollOffset, System.currentTimeMillis()))
        val arr = JSONArray()
        current.take(50).forEach { entry ->
            arr.put(
                JSONObject().apply {
                    put("articleId", entry.articleId)
                    put("title", entry.title)
                    put("scrollOffset", entry.scrollOffset)
                    put("readAtEpochMs", entry.readAtEpochMs)
                }
            )
        }
        prefs.edit().putString("read_history", arr.toString()).apply()
    }

    fun loadHistory(): List<ReadHistoryEntry> {
        val raw = prefs.getString("read_history", "[]") ?: "[]"
        val arr = runCatching { JSONArray(raw) }.getOrNull() ?: return emptyList()
        return (0 until arr.length()).mapNotNull { idx ->
            val obj = arr.optJSONObject(idx) ?: return@mapNotNull null
            ReadHistoryEntry(
                articleId = obj.optString("articleId"),
                title = obj.optString("title"),
                scrollOffset = obj.optInt("scrollOffset", 0),
                readAtEpochMs = obj.optLong("readAtEpochMs", 0L)
            )
        }
    }

    fun saveLatestHeadlineForWidget(title: String, source: String, articleId: String) {
        prefs.edit()
            .putString("widget_title", title)
            .putString("widget_source", source)
            .putString("widget_article_id", articleId)
            .apply()
    }

    fun getWidgetData(): Triple<String, String, String> = Triple(
        prefs.getString("widget_title", "NEGM NEWS | نجم نيوز") ?: "NEGM NEWS",
        prefs.getString("widget_source", "Live Feed") ?: "Live Feed",
        prefs.getString("widget_article_id", "") ?: ""
    )
}
