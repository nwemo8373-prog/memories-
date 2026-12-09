package com.negmnews.app.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.unit.sp

val NegmGold = Color(0xFFD4AF37)
val NegmCrimson = Color(0xFFDC2626)
val NegmObsidian = Color(0xFF0B1120)
val NegmSlateSurface = Color(0xFF131C31)
val NegmPaper = Color(0xFFFAF8F5)
val NegmPaperCard = Color(0xFFFFFFFF)
val NegmInk = Color(0xFF0F172A)

private val LightColors = lightColorScheme(
    primary = NegmInk,
    onPrimary = Color.White,
    secondary = NegmGold,
    onSecondary = NegmInk,
    background = NegmPaper,
    onBackground = NegmInk,
    surface = NegmPaperCard,
    onSurface = NegmInk,
    error = NegmCrimson
)

private val DarkColors = darkColorScheme(
    primary = NegmGold,
    onPrimary = NegmObsidian,
    secondary = NegmGold,
    onSecondary = NegmObsidian,
    background = NegmObsidian,
    onBackground = Color(0xFFF8FAFC),
    surface = NegmSlateSurface,
    onSurface = Color(0xFFF8FAFC),
    error = NegmCrimson
)

@Composable
fun NegmNewsTheme(
    darkTheme: Boolean,
    fontStyle: String = "default",
    fontScale: Float = 1.0f,
    content: @Composable () -> Unit
) {
    val family = when (fontStyle) {
        "serif" -> FontFamily.Serif
        "sans" -> FontFamily.SansSerif
        else -> FontFamily.Default
    }
    val typography = Typography(
        titleLarge = TextStyle(fontFamily = family, fontSize = (22 * fontScale).sp, lineHeight = (29 * fontScale).sp),
        titleMedium = TextStyle(fontFamily = family, fontSize = (17 * fontScale).sp, lineHeight = (24 * fontScale).sp),
        titleSmall = TextStyle(fontFamily = family, fontSize = (15 * fontScale).sp, lineHeight = (21 * fontScale).sp),
        bodyLarge = TextStyle(fontFamily = family, fontSize = (16 * fontScale).sp, lineHeight = (25 * fontScale).sp),
        bodyMedium = TextStyle(fontFamily = family, fontSize = (14 * fontScale).sp, lineHeight = (22 * fontScale).sp),
        bodySmall = TextStyle(fontFamily = family, fontSize = (12 * fontScale).sp, lineHeight = (18 * fontScale).sp),
        labelMedium = TextStyle(fontFamily = family, fontSize = (12 * fontScale).sp),
        labelSmall = TextStyle(fontFamily = family, fontSize = (11 * fontScale).sp)
    )

    MaterialTheme(
        colorScheme = if (darkTheme) DarkColors else LightColors,
        typography = typography,
        content = content
    )
}
