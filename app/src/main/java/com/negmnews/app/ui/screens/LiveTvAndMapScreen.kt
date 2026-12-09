package com.negmnews.app.ui.screens

import android.graphics.Paint
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.Card
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.negmnews.app.data.model.Article
import com.negmnews.app.data.model.LiveChannel
import com.negmnews.app.ui.components.LiveVideoPlayer
import com.negmnews.app.ui.theme.NegmCrimson
import com.negmnews.app.ui.theme.NegmGold
import com.negmnews.app.ui.viewmodel.MainUiState
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.pow
import kotlin.math.sin
import kotlin.math.sqrt

enum class GeoRegion(val key: String, val arLabel: String, val enLabel: String) {
    ALL("all", "كل المناطق", "All Regions"),
    MENA("mena", "مصر والشرق الأوسط", "Egypt & MENA"),
    EUROPE("europe", "أوروبا", "Europe"),
    AMERICAS("americas", "الأمريكتان", "Americas"),
    NEAR_CAIRO("near_cairo", "بالقرب من القاهرة", "Near Cairo")
}

data class MapCluster(
    val id: String,
    val centerLat: Double,
    val centerLng: Double,
    val articles: List<Article>,
    val hasBreaking: Boolean
)

object GeoClusterUtils {
    fun haversineKm(lat1: Double, lon1: Double, lat2: Double, lon2: Double): Double {
        val r = 6371.0
        val dLat = Math.toRadians(lat2 - lat1)
        val dLon = Math.toRadians(lon2 - lon1)
        val a = sin(dLat / 2).pow(2) + cos(Math.toRadians(lat1)) * cos(Math.toRadians(lat2)) * sin(dLon / 2).pow(2)
        return 2 * r * atan2(sqrt(a), sqrt(1 - a))
    }

    fun filterByRegion(articles: List<Article>, region: GeoRegion): List<Article> = when (region) {
        GeoRegion.ALL -> articles
        GeoRegion.MENA -> articles.filter { it.latitude in 12.0..40.0 && it.longitude in 20.0..60.0 }
        GeoRegion.EUROPE -> articles.filter { it.latitude in 36.0..71.0 && it.longitude in -12.0..40.0 }
        GeoRegion.AMERICAS -> articles.filter { it.longitude in -170.0..-30.0 }
        GeoRegion.NEAR_CAIRO -> articles.filter { haversineKm(30.0444, 31.2357, it.latitude, it.longitude) <= 2200.0 }
    }

    fun buildClusters(articles: List<Article>, cellDegrees: Double = 14.0): List<MapCluster> {
        val buckets = LinkedHashMap<String, MutableList<Article>>()
        for (art in articles) {
            val gx = (art.longitude / cellDegrees).toInt()
            val gy = (art.latitude / cellDegrees).toInt()
            val key = "${gx}_$gy"
            buckets.getOrPut(key) { mutableListOf() }.add(art)
        }
        return buckets.entries.map { (key, list) ->
            val avgLat = list.map { it.latitude }.average()
            val avgLng = list.map { it.longitude }.average()
            MapCluster(
                id = key,
                centerLat = avgLat,
                centerLng = avgLng,
                articles = list,
                hasBreaking = list.any { it.isBreaking }
            )
        }
    }
}

@Composable
fun LiveTvAndMapScreen(
    state: MainUiState,
    onOpenArticle: (Article) -> Unit
) {
    val isAr = state.language != "en"
    var selectedChannel by remember(state.liveChannels) {
        mutableStateOf(state.liveChannels.firstOrNull())
    }
    var selectedRegion by remember { mutableStateOf(GeoRegion.ALL) }
    var selectedClusterId by remember { mutableStateOf<String?>(null) }

    val filteredArticles = remember(state.articles, selectedRegion) {
        GeoClusterUtils.filterByRegion(state.articles, selectedRegion)
    }
    val clusters = remember(filteredArticles) {
        GeoClusterUtils.buildClusters(filteredArticles)
    }
    val displayedRegionalArticles = remember(filteredArticles, clusters, selectedClusterId) {
        val cluster = clusters.firstOrNull { it.id == selectedClusterId }
        cluster?.articles ?: filteredArticles
    }

    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .padding(14.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        item {
            Text(
                text = if (isAr) "البث المباشر القانوني (HLS / M3U8)" else "Licensed Live TV (HLS / M3U8)",
                style = MaterialTheme.typography.titleMedium,
                fontWeight = FontWeight.Bold
            )
        }

        selectedChannel?.let { channel ->
            item {
                Card(modifier = Modifier.fillMaxWidth()) {
                    Column(modifier = Modifier.padding(10.dp)) {
                        LiveVideoPlayer(streamUrl = channel.streamUrl)
                        Spacer(modifier = Modifier.height(6.dp))
                        Text(channel.name, fontWeight = FontWeight.Bold)
                        Text(channel.licenseAttribution, style = MaterialTheme.typography.labelSmall)
                    }
                }
            }
        }

        item {
            LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                items(state.liveChannels) { ch: LiveChannel ->
                    FilterChip(
                        selected = selectedChannel?.id == ch.id,
                        onClick = { selectedChannel = ch },
                        label = { Text(ch.name) }
                    )
                }
            }
        }

        item {
            Text(
                text = if (isAr) "خريطة الأخبار العنقودية والمواقع" else "Clustered Geographic News Map",
                style = MaterialTheme.typography.titleMedium,
                fontWeight = FontWeight.Bold
            )
            Spacer(modifier = Modifier.height(8.dp))
            LazyRow(
                contentPadding = PaddingValues(vertical = 4.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                items(GeoRegion.entries) { region ->
                    FilterChip(
                        selected = selectedRegion == region,
                        onClick = {
                            selectedRegion = region
                            selectedClusterId = null
                        },
                        label = { Text(if (isAr) region.arLabel else region.enLabel) }
                    )
                }
            }
            Spacer(modifier = Modifier.height(8.dp))
            val labelPaint = remember {
                Paint().apply {
                    color = android.graphics.Color.WHITE
                    textAlign = Paint.Align.CENTER
                    textSize = 26f
                    isFakeBoldText = true
                }
            }
            Card(modifier = Modifier.fillMaxWidth()) {
                Column(modifier = Modifier.padding(12.dp)) {
                    Canvas(
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(190.dp)
                    ) {
                        drawRect(color = Color(0xFF0B1120))
                        for (i in 1..4) {
                            val y = size.height * i / 5f
                            drawLine(Color(0xFF1E293B), Offset(0f, y), Offset(size.width, y), 1.5f)
                        }
                        for (i in 1..6) {
                            val x = size.width * i / 7f
                            drawLine(Color(0xFF1E293B), Offset(x, 0f), Offset(x, size.height), 1.5f)
                        }
                        clusters.forEach { cluster ->
                            val x = (((cluster.centerLng + 180.0) / 360.0) * size.width).toFloat()
                            val y = (((90.0 - cluster.centerLat) / 180.0) * size.height).toFloat()
                            val count = cluster.articles.size
                            val radius = if (count > 1) 24f else 11f
                            drawCircle(
                                color = if (cluster.hasBreaking) NegmCrimson.copy(alpha = 0.28f) else NegmGold.copy(alpha = 0.24f),
                                radius = radius + 8f,
                                center = Offset(x, y)
                            )
                            drawCircle(
                                color = if (cluster.hasBreaking) NegmCrimson else NegmGold,
                                radius = radius,
                                center = Offset(x, y)
                            )
                            if (count > 1) {
                                drawContext.canvas.nativeCanvas.drawText(
                                    count.toString(),
                                    x,
                                    y + 9f,
                                    labelPaint
                                )
                            }
                        }
                    }
                    Spacer(modifier = Modifier.height(8.dp))
                    LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        items(clusters.take(8), key = { it.id }) { cluster ->
                            FilterChip(
                                selected = selectedClusterId == cluster.id,
                                onClick = {
                                    selectedClusterId = if (selectedClusterId == cluster.id) null else cluster.id
                                },
                                label = {
                                    Text("${cluster.articles.first().locationName} (${cluster.articles.size})")
                                }
                            )
                        }
                    }
                }
            }
        }

        items(displayedRegionalArticles.take(12), key = { "map_${it.id}" }) { article ->
            Card(
                modifier = Modifier
                    .fillMaxWidth()
                    .clickable { onOpenArticle(article) }
            ) {
                Column(modifier = Modifier.padding(12.dp)) {
                    Text(article.locationName, color = NegmGold, style = MaterialTheme.typography.labelSmall)
                    Text(article.title, fontWeight = FontWeight.SemiBold, style = MaterialTheme.typography.bodyMedium)
                }
            }
        }
    }
}
