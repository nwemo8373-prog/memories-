package com.negmnews.app

import android.app.Application
import android.content.Context
import androidx.test.core.app.ApplicationProvider
import com.negmnews.app.data.firebase.FirebaseSafeProvider
import com.negmnews.app.data.local.OfflineStore
import com.negmnews.app.data.model.Article
import com.negmnews.app.data.model.NewsCategory
import com.negmnews.app.data.model.NotificationPreferences
import com.negmnews.app.data.model.WatermarkConfig
import com.negmnews.app.data.model.WatermarkPosition
import com.negmnews.app.data.network.NewsNetworkClient
import com.negmnews.app.media.WatermarkEngine
import com.negmnews.app.ui.screens.GeoClusterUtils
import com.negmnews.app.ui.screens.GeoRegion
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34], application = Application::class)
class NegmCoreUnitTest {

    @Test
    fun firebaseAbsent_doesNotCrash_andReturnsSafeDefaults() {
        val context: Context = ApplicationProvider.getApplicationContext()
        assertFalse(FirebaseSafeProvider.isFirebaseAvailable(context))
        assertNull(FirebaseSafeProvider.getDynamicWebClientId(context))
        assertNull(FirebaseSafeProvider.currentUser(context))
    }

    @Test
    fun deduplicationHash_normalizesWhitespaceAndCase() {
        val h1 = NewsNetworkClient.sha256Short("  Breaking News Today ")
        val h2 = NewsNetworkClient.sha256Short("breaking   news today")
        assertEquals(h1, h2)
        assertEquals(24, h1.length)
    }

    @Test
    fun autoClassification_matchesArabicAndEnglishTopics() {
        assertEquals(NewsCategory.EGYPT, NewsNetworkClient.classifyCategory("تطورات الاقتصاد في القاهرة", NewsCategory.WORLD))
        assertEquals(NewsCategory.TECH, NewsNetworkClient.classifyCategory("New AI chip announced", NewsCategory.WORLD))
    }

    @Test
    fun quietHours_andNotificationDeduplication_workAccurately() {
        val context: Context = ApplicationProvider.getApplicationContext()
        val store = OfflineStore(context)
        store.saveNotificationPrefs(
            NotificationPreferences(
                breakingOnly = true,
                quietHoursStart = 23,
                quietHoursEnd = 7
            )
        )
        assertTrue(store.isCurrentlyQuietHours(23))
        assertTrue(store.isCurrentlyQuietHours(3))
        assertFalse(store.isCurrentlyQuietHours(12))

        assertTrue(store.markArticleNotified("article_1"))
        assertFalse(store.markArticleNotified("article_1"))
    }

    @Test
    fun imageQuality_andFontStylePreferences_persistCleanly() {
        val context: Context = ApplicationProvider.getApplicationContext()
        val store = OfflineStore(context)
        store.imageQuality = "medium"
        store.fontStyle = "serif"
        store.readerFontScale = 1.25f

        assertEquals("medium", store.imageQuality)
        assertEquals("serif", store.fontStyle)
        assertEquals(1.25f, store.readerFontScale, 0.001f)
    }

    @Test
    fun geoClustering_andRegionFiltering_groupNearbyArticles() {
        val sample = listOf(
            Article("1", "h1", "Cairo", "", "", NewsCategory.EGYPT, "ar", true, "", "BBC", "https://bbc.co.uk", "Cairo", 30.0444, 31.2357, "now", "now", 2),
            Article("2", "h2", "Giza", "", "", NewsCategory.EGYPT, "ar", false, "", "BBC", "https://bbc.co.uk", "Giza", 30.0131, 31.2089, "now", "now", 2),
            Article("3", "h3", "London", "", "", NewsCategory.WORLD, "en", false, "", "BBC", "https://bbc.co.uk", "London", 51.5074, -0.1278, "now", "now", 2)
        )
        val clusters = GeoClusterUtils.buildClusters(sample, cellDegrees = 10.0)
        assertEquals(2, clusters.size)
        assertEquals(2, GeoClusterUtils.filterByRegion(sample, GeoRegion.MENA).size)
        assertEquals(1, GeoClusterUtils.filterByRegion(sample, GeoRegion.EUROPE).size)
    }

    @Test
    fun offlineFeedCache_andWidgetHeadline_persistCleanly() {
        val context: Context = ApplicationProvider.getApplicationContext()
        val store = OfflineStore(context)
        val cached = listOf(
            Article("w1", "hw1", "Headline 1", "Sum", "Body", NewsCategory.EGYPT, "ar", true, "", "BBC", "https://bbc.co.uk", "Cairo", 30.0444, 31.2357, "now", "now", 2)
        )
        store.cacheLatestFeed(cached)
        store.saveLatestHeadlineForWidget("Headline 1", "BBC", "w1")

        assertEquals(1, store.loadCachedFeed().size)
        assertEquals("Headline 1", store.loadCachedFeed().first().title)
        assertEquals(Triple("Headline 1", "BBC", "w1"), store.getWidgetData())
    }

    @Test
    fun watermarkAnchorRect_respectsBoundsAndCorner() {
        val rect = WatermarkEngine.calculateAnchorRect(
            imageWidth = 1200,
            imageHeight = 800,
            config = WatermarkConfig(position = WatermarkPosition.BOTTOM_RIGHT, sizeRatio = 0.2f, opacity = 0.8f)
        )
        assertTrue(rect.right <= 1200f)
        assertTrue(rect.bottom <= 800f)
        assertTrue(rect.width() > 0f)
    }
}
