package com.negmnews.app.data.model

enum class NewsCategory(val key: String, val arLabel: String, val enLabel: String) {
    ALL("all", "الرئيسية", "All"),
    EGYPT("egypt", "مصر", "Egypt"),
    WORLD("world", "العالم", "World"),
    POLITICS("politics", "السياسة", "Politics"),
    ECONOMY("economy", "الاقتصاد", "Economy"),
    SPORTS("sports", "الرياضة", "Sports"),
    TECH("tech", "التكنولوجيا", "Tech"),
    ARTS("arts", "الفن", "Arts"),
    INCIDENTS("incidents", "الحوادث", "Incidents"),
    HEALTH("health", "الصحة", "Health");

    fun label(lang: String): String = if (lang == "en") enLabel else arLabel

    companion object {
        fun fromKey(key: String): NewsCategory =
            entries.firstOrNull { it.key == key } ?: WORLD
    }
}

data class Article(
    val id: String,
    val dedupeHash: String,
    val title: String,
    val summary: String,
    val content: String,
    val category: NewsCategory,
    val language: String,
    val isBreaking: Boolean,
    val imageUrl: String,
    val sourceName: String,
    val sourceUrl: String,
    val locationName: String,
    val latitude: Double,
    val longitude: Double,
    val publishedAt: String,
    val updatedAt: String,
    val readMinutes: Int,
    val viewCount: Int = 0
)

data class CommentItem(
    val id: String,
    val articleId: String,
    val userId: String,
    val userName: String,
    val userPhotoUrl: String,
    val parentCommentId: String?,
    val body: String,
    val likesCount: Int,
    val status: String,
    val createdAt: String
)

data class LiveChannel(
    val id: String,
    val name: String,
    val streamUrl: String,
    val category: String,
    val language: String,
    val isLive: Boolean,
    val licenseAttribution: String,
    val thumbnailUrl: String
)

data class AiAnalysisResult(
    val shortHeadline: String,
    val seoDescription: String,
    val bulletSummary: List<String>,
    val keyEntities: List<String>,
    val keyDates: List<String>,
    val topicCategory: String,
    val sourceAttribution: String
)

data class NotificationPreferences(
    val breakingOnly: Boolean = false,
    val enabledCategories: Set<String> = NewsCategory.entries.map { it.key }.toSet(),
    val quietHoursStart: Int = 23,
    val quietHoursEnd: Int = 7
)

data class UserProfile(
    val uid: String,
    val displayName: String,
    val email: String,
    val photoUrl: String,
    val role: String,
    val isBanned: Boolean
)

enum class WatermarkPosition(val key: String) {
    TOP_LEFT("top-left"),
    TOP_RIGHT("top-right"),
    BOTTOM_LEFT("bottom-left"),
    BOTTOM_RIGHT("bottom-right")
}

data class WatermarkConfig(
    val position: WatermarkPosition = WatermarkPosition.BOTTOM_RIGHT,
    val sizeRatio: Float = 0.16f,
    val opacity: Float = 0.78f
)

data class ReadHistoryEntry(
    val articleId: String,
    val title: String,
    val scrollOffset: Int,
    val readAtEpochMs: Long
)
