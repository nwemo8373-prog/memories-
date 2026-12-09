package com.negmnews.app.media

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.Typeface
import com.negmnews.app.data.model.WatermarkConfig
import com.negmnews.app.data.model.WatermarkPosition

/**
 * Renders the NEGM NEWS brand watermark onto editorial images
 * with configurable corner, relative size, and opacity while preserving source credits.
 */
object WatermarkEngine {

    fun calculateAnchorRect(
        imageWidth: Int,
        imageHeight: Int,
        config: WatermarkConfig
    ): RectF {
        val clampedRatio = config.sizeRatio.coerceIn(0.08f, 0.45f)
        val badgeW = imageWidth * clampedRatio
        val badgeH = badgeW * 0.28f
        val margin = (imageWidth.coerceAtMost(imageHeight) * 0.035f).coerceAtLeast(12f)

        return when (config.position) {
            WatermarkPosition.TOP_LEFT -> RectF(margin, margin, margin + badgeW, margin + badgeH)
            WatermarkPosition.TOP_RIGHT -> RectF(imageWidth - margin - badgeW, margin, imageWidth - margin, margin + badgeH)
            WatermarkPosition.BOTTOM_LEFT -> RectF(margin, imageHeight - margin - badgeH, margin + badgeW, imageHeight - margin)
            WatermarkPosition.BOTTOM_RIGHT -> RectF(imageWidth - margin - badgeW, imageHeight - margin - badgeH, imageWidth - margin, imageHeight - margin)
        }
    }

    fun applyWatermark(source: Bitmap, config: WatermarkConfig, sourceCredit: String? = null): Bitmap {
        val result = source.copy(Bitmap.Config.ARGB_8888, true)
        val canvas = Canvas(result)
        val alphaInt = (config.opacity.coerceIn(0.1f, 1.0f) * 255).toInt()
        val rect = calculateAnchorRect(result.width, result.height, config)

        val bgPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.argb((alphaInt * 0.85f).toInt(), 15, 23, 42)
        }
        canvas.drawRoundRect(rect, 10f, 10f, bgPaint)

        val textPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.argb(alphaInt, 212, 175, 55)
            textSize = (rect.height() * 0.48f).coerceAtLeast(14f)
            typeface = Typeface.create(Typeface.SERIF, Typeface.BOLD)
            textAlign = Paint.Align.CENTER
        }
        val baseline = rect.centerY() - (textPaint.descent() + textPaint.ascent()) / 2f
        canvas.drawText("NEGM NEWS", rect.centerX(), baseline, textPaint)

        if (!sourceCredit.isNullOrBlank()) {
            val creditPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = Color.argb(190, 248, 250, 252)
                textSize = (rect.height() * 0.30f).coerceAtLeast(11f)
            }
            canvas.drawText(sourceCredit.take(40), 18f, result.height - 16f, creditPaint)
        }
        return result
    }
}
