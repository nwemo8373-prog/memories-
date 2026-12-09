package com.negmnews.app

import android.app.Application
import android.app.NotificationChannel
import android.app.NotificationManager
import android.os.Build
import androidx.work.Constraints
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.NetworkType
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import com.negmnews.app.data.model.NewsCategory
import com.negmnews.app.worker.NewsSyncWorker
import java.util.concurrent.TimeUnit

class NegmApplication : Application() {

    override fun onCreate() {
        super.onCreate()
        createCategoryNotificationChannels()
        schedulePeriodicNewsSync()
    }

    private fun createCategoryNotificationChannels() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val manager = getSystemService(NotificationManager::class.java) ?: return
        NewsCategory.entries.forEach { cat ->
            val channel = NotificationChannel(
                "negm_${cat.key}",
                "NEGM NEWS - ${cat.arLabel}",
                if (cat == NewsCategory.ALL || cat == NewsCategory.EGYPT) {
                    NotificationManager.IMPORTANCE_HIGH
                } else {
                    NotificationManager.IMPORTANCE_DEFAULT
                }
            )
            manager.createNotificationChannel(channel)
        }
    }

    private fun schedulePeriodicNewsSync() {
        runCatching {
            val constraints = Constraints.Builder()
                .setRequiredNetworkType(NetworkType.CONNECTED)
                .build()
            val request = PeriodicWorkRequestBuilder<NewsSyncWorker>(15, TimeUnit.MINUTES)
                .setConstraints(constraints)
                .build()
            WorkManager.getInstance(this).enqueueUniquePeriodicWork(
                "negm_news_periodic_sync",
                ExistingPeriodicWorkPolicy.KEEP,
                request
            )
        }
    }
}
