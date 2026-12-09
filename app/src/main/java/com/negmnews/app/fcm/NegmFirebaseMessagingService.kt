package com.negmnews.app.fcm

import android.Manifest
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.BitmapFactory
import android.net.Uri
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
import com.negmnews.app.MainActivity
import com.negmnews.app.R
import com.negmnews.app.data.local.OfflineStore
import java.net.URL

class NegmFirebaseMessagingService : FirebaseMessagingService() {

    override fun onMessageReceived(remoteMessage: RemoteMessage) {
        val store = OfflineStore(applicationContext)
        if (store.isCurrentlyQuietHours()) return

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
        ) {
            return
        }

        val articleId = remoteMessage.data["articleId"].orEmpty()
        val category = remoteMessage.data["category"].orEmpty().ifBlank { "world" }
        val prefs = store.getNotificationPrefs()
        if (!prefs.enabledCategories.contains(category)) return
        if (prefs.breakingOnly && remoteMessage.data["isBreaking"] != "true") return
        if (articleId.isNotBlank() && !store.markArticleNotified(articleId)) return

        val title = remoteMessage.notification?.title ?: remoteMessage.data["title"] ?: return
        val body = remoteMessage.notification?.body ?: remoteMessage.data["body"] ?: ""
        val imageUrl = remoteMessage.notification?.imageUrl?.toString() ?: remoteMessage.data["imageUrl"]

        val intent = Intent(this, MainActivity::class.java).apply {
            action = Intent.ACTION_VIEW
            data = Uri.parse("negmnews://article?id=$articleId")
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
        }
        val pi = PendingIntent.getActivity(
            this,
            articleId.hashCode(),
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val builder = NotificationCompat.Builder(this, "negm_$category")
            .setSmallIcon(R.drawable.ic_negm_logo)
            .setContentTitle(title)
            .setContentText(body)
            .setAutoCancel(true)
            .setContentIntent(pi)

        if (!imageUrl.isNullOrBlank()) {
            runCatching {
                val bmp = BitmapFactory.decodeStream(URL(imageUrl).openStream())
                builder.setLargeIcon(bmp)
                builder.setStyle(NotificationCompat.BigPictureStyle().bigPicture(bmp).bigLargeIcon(null as android.graphics.Bitmap?))
            }.onFailure {
                builder.setStyle(NotificationCompat.BigTextStyle().bigText(body))
            }
        } else {
            builder.setStyle(NotificationCompat.BigTextStyle().bigText(body))
        }

        val manager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        manager.notify((articleId.ifBlank { title }).hashCode(), builder.build())
    }

    override fun onNewToken(token: String) {
        super.onNewToken(token)
    }
}
