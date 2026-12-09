package com.negmnews.app.worker

import android.Manifest
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import androidx.work.CoroutineWorker
import androidx.work.WorkerParameters
import com.negmnews.app.MainActivity
import com.negmnews.app.R
import com.negmnews.app.data.local.OfflineStore
import com.negmnews.app.data.model.NewsCategory
import com.negmnews.app.data.network.NewsNetworkClient
import com.negmnews.app.widget.NegmGlanceWidget
import com.negmnews.app.widget.NegmNewsWidgetProvider
import androidx.glance.appwidget.updateAll

class NewsSyncWorker(
    appContext: Context,
    workerParams: WorkerParameters
) : CoroutineWorker(appContext, workerParams) {

    override suspend fun doWork(): Result {
        val store = OfflineStore(applicationContext)
        val fetch = NewsNetworkClient.fetchArticles(
            category = NewsCategory.ALL,
            language = store.language,
            query = "",
            page = 1
        )
        val articles = fetch.getOrNull() ?: return Result.retry()
        if (articles.isEmpty()) return Result.success()

        val lead = articles.first()
        store.saveLatestHeadlineForWidget(lead.title, lead.sourceName, lead.id)
        NegmNewsWidgetProvider.refreshAll(applicationContext)
        runCatching { NegmGlanceWidget().updateAll(applicationContext) }

        if (store.isCurrentlyQuietHours()) return Result.success()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            ContextCompat.checkSelfPermission(applicationContext, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
        ) {
            return Result.success()
        }

        val np = store.getNotificationPrefs()
        val candidate = articles.firstOrNull { article ->
            val categoryAllowed = np.enabledCategories.contains(article.category.key)
            val urgencyAllowed = !np.breakingOnly || article.isBreaking
            categoryAllowed && urgencyAllowed && store.markArticleNotified(article.id)
        } ?: return Result.success()

        val intent = Intent(applicationContext, MainActivity::class.java).apply {
            action = Intent.ACTION_VIEW
            data = Uri.parse("negmnews://article?id=${candidate.id}")
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
        }
        val pendingIntent = PendingIntent.getActivity(
            applicationContext,
            candidate.id.hashCode(),
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val notification = NotificationCompat.Builder(applicationContext, "negm_${candidate.category.key}")
            .setSmallIcon(R.drawable.ic_negm_logo)
            .setContentTitle(candidate.title)
            .setContentText(candidate.summary)
            .setStyle(NotificationCompat.BigTextStyle().bigText(candidate.summary))
            .setPriority(if (candidate.isBreaking) NotificationCompat.PRIORITY_HIGH else NotificationCompat.PRIORITY_DEFAULT)
            .setAutoCancel(true)
            .setContentIntent(pendingIntent)
            .build()

        val manager = applicationContext.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        manager.notify(candidate.id.hashCode(), notification)
        return Result.success()
    }
}
