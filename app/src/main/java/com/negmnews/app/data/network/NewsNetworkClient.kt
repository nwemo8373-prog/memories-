package com.negmnews.app.data.network

import android.util.Xml
import com.negmnews.app.BuildConfig
import com.negmnews.app.data.model.AiAnalysisResult
import com.negmnews.app.data.model.Article
import com.negmnews.app.data.model.LiveChannel
import com.negmnews.app.data.model.NewsCategory
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import org.xmlpull.v1.XmlPullParser
import java.io.BufferedReader
import java.io.InputStreamReader
import java.io.OutputStreamWriter
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest

object NewsNetworkClient {

    private data class DirectFeed(
        val name: String,
        val url: String,
        val category: NewsCategory,
        val lang: String,
        val location: String,
        val lat: Double,
        val lng: Double
    )

    private val fallbackFeeds = listOf(
        DirectFeed("BBC News عربي", "https://feeds.bbci.co.uk/arabic/rss.xml", NewsCategory.WORLD, "ar", "القاهرة / الشرق الأوسط", 30.0444, 31.2357),
        DirectFeed("الجزيرة نت", "https://www.aljazeera.net/aljazeerarss/a7c186be-1baa-4bd4-9d80-a84db769f779/73d0e1b4-532f-45ef-b135-bfdff8b8cab9", NewsCategory.POLITICS, "ar", "الشرق الأوسط", 25.2854, 51.5310),
        DirectFeed("سكاي نيوز عربية", "https://www.skynewsarabia.com/rss", NewsCategory.WORLD, "ar", "الإمارات / الشرق الأوسط", 24.4539, 54.3773),
        DirectFeed("France 24 عربي", "https://www.france24.com/ar/rss", NewsCategory.POLITICS, "ar", "دولي", 48.8566, 2.3522),
        DirectFeed("BBC World News", "https://feeds.bbci.co.uk/news/world/rss.xml", NewsCategory.WORLD, "en", "London", 51.5074, -0.1278),
        DirectFeed("BBC Technology", "https://feeds.bbci.co.uk/news/technology/rss.xml", NewsCategory.TECH, "en", "San Francisco", 37.7749, -122.4194),
        DirectFeed("BBC Business", "https://feeds.bbci.co.uk/news/business/rss.xml", NewsCategory.ECONOMY, "en", "New York", 40.7128, -74.0060)
    )

    suspend fun fetchArticles(
        category: NewsCategory,
        language: String,
        query: String,
        page: Int
    ): Result<List<Article>> = withContext(Dispatchers.IO) {
        // 1. Try Negm News Backend API first
        val backendResult = runCatching {
            val endpoint = "${BuildConfig.NEGM_API_BASE_URL}/api/news?category=${category.key}&lang=$language&q=${java.net.URLEncoder.encode(query, "UTF-8")}&page=$page"
            val json = JSONObject(httpGet(endpoint))
            val arr = json.optJSONArray("items") ?: JSONArray()
            val list = mutableListOf<Article>()
            for (i in 0 until arr.length()) {
                val obj = arr.getJSONObject(i)
                list.add(
                    Article(
                        id = obj.optString("id"),
                        dedupeHash = obj.optString("dedupeHash"),
                        title = obj.optString("title"),
                        summary = obj.optString("summary"),
                        content = obj.optString("content"),
                        category = NewsCategory.fromKey(obj.optString("category")),
                        language = obj.optString("language", "ar"),
                        isBreaking = obj.optBoolean("isBreaking", false),
                        imageUrl = obj.optString("imageUrl"),
                        sourceName = obj.optString("sourceName"),
                        sourceUrl = obj.optString("sourceUrl"),
                        locationName = obj.optString("locationName"),
                        latitude = obj.optDouble("latitude", 30.0444),
                        longitude = obj.optDouble("longitude", 31.2357),
                        publishedAt = obj.optString("publishedAt"),
                        updatedAt = obj.optString("updatedAt"),
                        readMinutes = obj.optInt("readMinutes", 2),
                        viewCount = obj.optInt("viewCount", 0)
                    )
                )
            }
            list
        }

        if (backendResult.isSuccess && backendResult.getOrNull()?.isNotEmpty() == true) {
            return@withContext backendResult
        }

        // 2. Direct licensed RSS fallback (real RSS XML parsed on-device)
        runCatching {
            val seen = HashSet<String>()
            val results = mutableListOf<Article>()
            fallbackFeeds
                .filter { it.lang == language || query.isNotBlank() }
                .forEach { feed ->
                    runCatching {
                        val xml = httpGet(feed.url)
                        parseRssItems(xml, feed, seen, results)
                    }
                }
            results.filter {
                (category == NewsCategory.ALL || it.category == category) &&
                    (query.isBlank() || it.title.contains(query, true) || it.summary.contains(query, true))
            }
        }
    }

    suspend fun fetchLiveChannels(): List<LiveChannel> = withContext(Dispatchers.IO) {
        val remote = runCatching {
            val json = JSONObject(httpGet("${BuildConfig.NEGM_API_BASE_URL}/api/live-channels"))
            val arr = json.optJSONArray("channels") ?: JSONArray()
            (0 until arr.length()).map { i ->
                val obj = arr.getJSONObject(i)
                LiveChannel(
                    id = obj.optString("id"),
                    name = obj.optString("name"),
                    streamUrl = obj.optString("streamUrl"),
                    category = obj.optString("category"),
                    language = obj.optString("language"),
                    isLive = obj.optBoolean("isLive", true),
                    licenseAttribution = obj.optString("licenseAttribution"),
                    thumbnailUrl = obj.optString("thumbnailUrl")
                )
            }
        }.getOrNull()

        remote ?: listOf(
            LiveChannel(
                id = "france24-ar-live",
                name = "فرانس 24 — البث الرسمي",
                streamUrl = "https://live.france24.com/hls/live/2037220-b/F24_AR_HI_HLS/master.m3u8",
                category = "world",
                language = "ar",
                isLive = true,
                licenseAttribution = "Official public HLS stream by France 24 Arabic.",
                thumbnailUrl = ""
            ),
            LiveChannel(
                id = "dw-ar-live",
                name = "DW عربية — البث المباشر الرسمي",
                streamUrl = "https://dwamdstream103.akamaized.net/hls/live/2015526/dwstream103/index.m3u8",
                category = "world",
                language = "ar",
                isLive = true,
                licenseAttribution = "Official public HLS stream by Deutsche Welle.",
                thumbnailUrl = ""
            )
        )
    }

    suspend fun analyzeArticleWithAi(article: Article, language: String): Result<AiAnalysisResult> =
        withContext(Dispatchers.IO) {
            runCatching {
                val payload = JSONObject().apply {
                    put("title", article.title)
                    put("content", article.content)
                    put("sourceName", article.sourceName)
                    put("publishedAt", article.publishedAt)
                    put("language", language)
                }
                val raw = httpPost("${BuildConfig.NEGM_API_BASE_URL}/api/ai/analyze", payload.toString())
                val json = JSONObject(raw)
                if (json.has("error")) error(json.getString("error"))
                AiAnalysisResult(
                    shortHeadline = json.optString("shortHeadline", article.title),
                    seoDescription = json.optString("seoDescription", article.summary),
                    bulletSummary = json.optJSONArray("bulletSummary").toStringList(),
                    keyEntities = json.optJSONArray("keyEntities").toStringList(),
                    keyDates = json.optJSONArray("keyDates").toStringList(),
                    topicCategory = json.optString("topicCategory", article.category.key),
                    sourceAttribution = json.optString("sourceAttribution", article.sourceName)
                )
            }
        }

    suspend fun explainArticleWithAi(article: Article, language: String): Result<String> =
        withContext(Dispatchers.IO) {
            runCatching {
                val payload = JSONObject().apply {
                    put("title", article.title)
                    put("content", article.content)
                    put("sourceName", article.sourceName)
                    put("language", language)
                }
                val json = JSONObject(httpPost("${BuildConfig.NEGM_API_BASE_URL}/api/ai/explain", payload.toString()))
                if (json.has("error")) error(json.getString("error"))
                json.optString("explanation")
            }
        }

    suspend fun askNegmAssistant(question: String, article: Article?, language: String): Result<String> =
        withContext(Dispatchers.IO) {
            runCatching {
                val payload = JSONObject().apply {
                    put("question", question)
                    put("language", language)
                    if (article != null) {
                        put("articleTitle", article.title)
                        put("articleContent", article.content)
                        put("sourceName", article.sourceName)
                    }
                }
                val json = JSONObject(httpPost("${BuildConfig.NEGM_API_BASE_URL}/api/ai/chat", payload.toString()))
                if (json.has("error")) error(json.getString("error"))
                json.optString("reply")
            }
        }

    private fun parseRssItems(
        xml: String,
        feed: DirectFeed,
        seen: MutableSet<String>,
        out: MutableList<Article>
    ) {
        val parser = Xml.newPullParser()
        parser.setInput(xml.reader())
        var insideItem = false
        var tag = ""
        var title = ""
        var link = ""
        var desc = ""
        var pubDate = ""
        var imageUrl = ""

        var event = parser.eventType
        while (event != XmlPullParser.END_DOCUMENT && out.size < 40) {
            when (event) {
                XmlPullParser.START_TAG -> {
                    tag = parser.name.lowercase()
                    if (tag == "item" || tag == "entry") {
                        insideItem = true
                        title = ""; link = ""; desc = ""; pubDate = ""; imageUrl = ""
                    } else if (insideItem && (tag == "thumbnail" || tag == "content" || tag == "enclosure")) {
                        val attrUrl = parser.getAttributeValue(null, "url")
                        if (!attrUrl.isNullOrBlank() && attrUrl.startsWith("http")) {
                            imageUrl = attrUrl
                        }
                    }
                }
                XmlPullParser.TEXT -> if (insideItem) {
                    val txt = parser.text ?: ""
                    when (tag) {
                        "title" -> title += txt
                        "link" -> link += txt
                        "description", "summary" -> desc += txt
                        "pubdate", "published", "updated" -> pubDate += txt
                    }
                }
                XmlPullParser.END_TAG -> {
                    val endTag = parser.name.lowercase()
                    if (endTag == "item" || endTag == "entry") {
                        insideItem = false
                        val cleanTitle = stripHtml(title)
                        val cleanDesc = stripHtml(desc).ifBlank { cleanTitle }
                        if (cleanTitle.isNotBlank() && link.trim().startsWith("http")) {
                            val hash = sha256Short(cleanTitle)
                            if (seen.add(hash)) {
                                out.add(
                                    Article(
                                        id = hash,
                                        dedupeHash = hash,
                                        title = cleanTitle,
                                        summary = cleanDesc.take(300),
                                        content = cleanDesc,
                                        category = classifyCategory("$cleanTitle $cleanDesc", feed.category),
                                        language = feed.lang,
                                        isBreaking = cleanTitle.contains("عاجل") || cleanTitle.contains("Breaking", true),
                                        imageUrl = imageUrl,
                                        sourceName = feed.name,
                                        sourceUrl = link.trim(),
                                        locationName = feed.location,
                                        latitude = feed.lat,
                                        longitude = feed.lng,
                                        publishedAt = pubDate.trim().ifBlank { "Now" },
                                        updatedAt = pubDate.trim().ifBlank { "Now" },
                                        readMinutes = 2
                                    )
                                )
                            }
                        }
                    }
                    tag = ""
                }
            }
            event = parser.next()
        }
    }

    fun sha256Short(input: String): String {
        val norm = input.lowercase().replace(Regex("\\s+"), " ").trim()
        val digest = MessageDigest.getInstance("SHA-256").digest(norm.toByteArray())
        return digest.take(12).joinToString("") { "%02x".format(it) }
    }

    fun classifyCategory(text: String, fallback: NewsCategory): NewsCategory {
        val lower = text.lowercase()
        return when {
            lower.contains("مصر") || lower.contains("القاهرة") || lower.contains("egypt") -> NewsCategory.EGYPT
            lower.contains("اقتصاد") || lower.contains("economy") || lower.contains("market") -> NewsCategory.ECONOMY
            lower.contains("رياضة") || lower.contains("كرة") || lower.contains("sport") -> NewsCategory.SPORTS
            lower.contains("تكنولوجيا") || lower.contains("ذكاء") || lower.contains("tech") -> NewsCategory.TECH
            lower.contains("صحة") || lower.contains("health") -> NewsCategory.HEALTH
            lower.contains("فن") || lower.contains("cinema") || lower.contains("art") -> NewsCategory.ARTS
            lower.contains("حادث") || lower.contains("crash") || lower.contains("police") -> NewsCategory.INCIDENTS
            lower.contains("سياسة") || lower.contains("politic") -> NewsCategory.POLITICS
            else -> fallback
        }
    }

    private fun stripHtml(raw: String): String =
        raw.replace(Regex("<[^>]*>"), " ").replace(Regex("\\s+"), " ").trim()

    private fun httpGet(urlStr: String): String {
        val conn = (URL(urlStr).openConnection() as HttpURLConnection).apply {
            requestMethod = "GET"
            connectTimeout = 7000
            readTimeout = 9000
            setRequestProperty("User-Agent", "NEGM-NEWS-Android/1.0")
        }
        return conn.inputStream.bufferedReader().use(BufferedReader::readText)
    }

    private fun httpPost(urlStr: String, body: String): String {
        val conn = (URL(urlStr).openConnection() as HttpURLConnection).apply {
            requestMethod = "POST"
            doOutput = true
            connectTimeout = 9000
            readTimeout = 20000
            setRequestProperty("Content-Type", "application/json")
        }
        OutputStreamWriter(conn.outputStream).use { it.write(body) }
        val stream = (if (conn.responseCode in 200..299) conn.inputStream else conn.errorStream) ?: return ""
        return stream.bufferedReader().use(BufferedReader::readText)
    }

    private fun JSONArray?.toStringList(): List<String> {
        if (this == null) return emptyList()
        return (0 until length()).mapNotNull { optString(it).takeIf(String::isNotBlank) }
    }
}
