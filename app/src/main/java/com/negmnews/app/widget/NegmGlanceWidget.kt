package com.negmnews.app.widget

import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.glance.GlanceId
import androidx.glance.GlanceModifier
import androidx.glance.GlanceTheme
import androidx.glance.action.ActionParameters
import androidx.glance.action.clickable
import androidx.glance.appwidget.GlanceAppWidget
import androidx.glance.appwidget.action.ActionCallback
import androidx.glance.appwidget.action.actionRunCallback
import androidx.glance.appwidget.action.actionStartActivity
import androidx.glance.appwidget.provideContent
import androidx.glance.appwidget.updateAll
import androidx.glance.background
import androidx.glance.layout.Alignment
import androidx.glance.layout.Column
import androidx.glance.layout.Row
import androidx.glance.layout.Spacer
import androidx.glance.layout.fillMaxSize
import androidx.glance.layout.fillMaxWidth
import androidx.glance.layout.height
import androidx.glance.layout.padding
import androidx.glance.text.FontWeight
import androidx.glance.text.Text
import androidx.glance.text.TextStyle
import androidx.glance.unit.ColorProvider
import com.negmnews.app.MainActivity
import com.negmnews.app.data.local.OfflineStore
import com.negmnews.app.data.model.NewsCategory
import com.negmnews.app.data.network.NewsNetworkClient

class NegmGlanceWidget : GlanceAppWidget() {

    override suspend fun provideGlance(context: Context, id: GlanceId) {
        val store = OfflineStore(context)
        val (title, source, articleId) = store.getWidgetData()
        val isArabic = store.language != "en"

        provideContent {
            GlanceTheme {
                BreakingNewsGlanceContent(
                    context = context,
                    title = title,
                    source = source,
                    articleId = articleId,
                    isArabic = isArabic
                )
            }
        }
    }
}

@Composable
private fun BreakingNewsGlanceContent(
    context: Context,
    title: String,
    source: String,
    articleId: String,
    isArabic: Boolean
) {
    val openIntent = Intent(context, MainActivity::class.java).apply {
        action = Intent.ACTION_VIEW
        if (articleId.isNotBlank()) {
            data = Uri.parse("negmnews://article?id=$articleId")
        }
        flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
    }

    Column(
        modifier = GlanceModifier
            .fillMaxSize()
            .background(ColorProvider(Color(0xFF0B1120)))
            .padding(14.dp)
            .clickable(actionStartActivity(openIntent)),
        verticalAlignment = Alignment.Vertical.Top
    ) {
        Row(
            modifier = GlanceModifier.fillMaxWidth(),
            horizontalAlignment = Alignment.Horizontal.Start,
            verticalAlignment = Alignment.Vertical.CenterVertically
        ) {
            Text(
                text = if (isArabic) "نجم نيوز · عاجل" else "NEGM NEWS · BREAKING",
                style = TextStyle(
                    color = ColorProvider(Color(0xFFD4AF37)),
                    fontSize = 11.sp,
                    fontWeight = FontWeight.Bold
                ),
                modifier = GlanceModifier.defaultWeight()
            )
            Text(
                text = if (isArabic) "تحديث ↻" else "Refresh ↻",
                style = TextStyle(
                    color = ColorProvider(Color(0xFF94A3B8)),
                    fontSize = 11.sp,
                    fontWeight = FontWeight.Medium
                ),
                modifier = GlanceModifier
                    .padding(horizontal = 6.dp, vertical = 2.dp)
                    .clickable(actionRunCallback<RefreshBreakingWidgetAction>())
            )
        }

        Spacer(modifier = GlanceModifier.height(6.dp))

        Text(
            text = title,
            maxLines = 2,
            style = TextStyle(
                color = ColorProvider(Color(0xFFF8FAFC)),
                fontSize = 14.sp,
                fontWeight = FontWeight.Bold
            )
        )

        Spacer(modifier = GlanceModifier.height(6.dp))

        Text(
            text = source,
            maxLines = 1,
            style = TextStyle(
                color = ColorProvider(Color(0xFFCBD5E1)),
                fontSize = 11.sp
            )
        )
    }
}

class RefreshBreakingWidgetAction : ActionCallback {
    override suspend fun onAction(
        context: Context,
        glanceId: GlanceId,
        parameters: ActionParameters
    ) {
        val store = OfflineStore(context)
        runCatching {
            val result = NewsNetworkClient.fetchArticles(
                category = NewsCategory.ALL,
                language = store.language,
                query = "",
                page = 1
            )
            result.getOrNull()?.firstOrNull()?.let { lead ->
                store.saveLatestHeadlineForWidget(lead.title, lead.sourceName, lead.id)
            }
        }
        runCatching { NegmGlanceWidget().updateAll(context) }
    }
}
