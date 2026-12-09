package com.negmnews.app.ui.screens

import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.AutoAwesome
import androidx.compose.material.icons.filled.Bookmark
import androidx.compose.material.icons.filled.BookmarkBorder
import androidx.compose.material.icons.filled.Flag
import androidx.compose.material.icons.filled.OpenInBrowser
import androidx.compose.material.icons.filled.Share
import androidx.compose.material.icons.filled.Stop
import androidx.compose.material.icons.filled.VolumeUp
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage
import coil.request.ImageRequest
import com.negmnews.app.data.model.Article
import com.negmnews.app.ui.viewmodel.MainUiState

@Composable
fun ArticleDetailScreen(
    article: Article,
    state: MainUiState,
    onBack: () -> Unit,
    onToggleBookmark: () -> Unit,
    onToggleReaderMode: () -> Unit,
    onZoomFont: (Float) -> Unit,
    onSpeak: () -> Unit,
    onStopSpeak: () -> Unit,
    onSummarize: () -> Unit,
    onExplain: () -> Unit,
    onAskAssistant: (String) -> Unit,
    onPostComment: (String) -> Unit,
    onReport: (String, String, String) -> Unit
) {
    val context = LocalContext.current
    val isAr = state.language != "en"
    var commentDraft by remember { mutableStateOf("") }
    var aiPrompt by remember { mutableStateOf("") }
    val isSaved = state.bookmarks.any { it.id == article.id }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            IconButton(onClick = onBack) {
                Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = null)
            }
            Row {
                OutlinedButton(onClick = onToggleReaderMode) {
                    Text(if (state.readerMode) (if (isAr) "الوضع العادي" else "Standard") else (if (isAr) "وضع القراءة" else "Reader Mode"))
                }
                IconButton(onClick = { onZoomFont(state.readerFontScale + 0.12f) }) {
                    Text("A+", fontWeight = FontWeight.Bold)
                }
                IconButton(onClick = onToggleBookmark) {
                    Icon(if (isSaved) Icons.Default.Bookmark else Icons.Default.BookmarkBorder, contentDescription = null)
                }
                IconButton(onClick = {
                    val shareIntent = Intent(Intent.ACTION_SEND).apply {
                        type = "text/plain"
                        putExtra(Intent.EXTRA_SUBJECT, article.title)
                        putExtra(Intent.EXTRA_TEXT, "${article.title}\n${article.sourceUrl}")
                    }
                    context.startActivity(Intent.createChooser(shareIntent, "NEGM NEWS"))
                }) {
                    Icon(Icons.Default.Share, contentDescription = null)
                }
            }
        }

        if (!state.readerMode && state.imageQuality != "low" && article.imageUrl.isNotBlank()) {
            AsyncImage(
                model = ImageRequest.Builder(context)
                    .data(article.imageUrl)
                    .apply { if (state.imageQuality == "medium") size(720, 480) }
                    .build(),
                contentDescription = article.title,
                contentScale = ContentScale.Crop,
                modifier = Modifier
                    .fillMaxWidth()
                    .height(220.dp)
                    .clip(RoundedCornerShape(12.dp))
            )
        }

        Text(
            text = "${article.sourceName} · ${article.publishedAt}",
            style = MaterialTheme.typography.labelMedium,
            color = MaterialTheme.colorScheme.secondary
        )

        Text(
            text = article.title,
            fontSize = (22 * state.readerFontScale).sp,
            fontWeight = FontWeight.Bold,
            lineHeight = (30 * state.readerFontScale).sp
        )

        // Listen & AI tools
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedButton(onClick = onSpeak) {
                Icon(Icons.Default.VolumeUp, contentDescription = null)
                Text(if (isAr) " استمع للخبر" else " Listen")
            }
            OutlinedButton(onClick = onStopSpeak) {
                Icon(Icons.Default.Stop, contentDescription = null)
            }
            OutlinedButton(onClick = {
                context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(article.sourceUrl)))
            }) {
                Icon(Icons.Default.OpenInBrowser, contentDescription = null)
                Text(if (isAr) " المصدر الأصلي" else " Source")
            }
        }

        Text(
            text = article.content,
            fontSize = (16 * state.readerFontScale).sp,
            lineHeight = (26 * state.readerFontScale).sp
        )

        // Negm Assistant AI Card
        if (!state.readerMode) {
            Card(modifier = Modifier.fillMaxWidth()) {
                Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        Icon(Icons.Default.AutoAwesome, contentDescription = null)
                        Text(
                            text = if (isAr) "مساعد نجم الذكي" else "Negm AI Assistant",
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.Bold
                        )
                    }

                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Button(onClick = onSummarize, enabled = !state.aiBusy) {
                            Text(if (isAr) "تلخيص واستخراج الحقائق" else "Summarize & Facts")
                        }
                        OutlinedButton(onClick = onExplain, enabled = !state.aiBusy) {
                            Text(if (isAr) "اشرح لي الخبر" else "Explain Simply")
                        }
                    }

                    if (state.aiBusy) {
                        CircularProgressIndicator()
                    }

                    state.aiAnalysis?.let { analysis ->
                        Text(analysis.shortHeadline, fontWeight = FontWeight.Bold)
                        analysis.bulletSummary.forEach { bullet ->
                            Text("• $bullet", style = MaterialTheme.typography.bodySmall)
                        }
                        if (analysis.keyEntities.isNotEmpty()) {
                            Text(
                                text = (if (isAr) "الأسماء والجهات: " else "Entities: ") + analysis.keyEntities.joinToString(" · "),
                                style = MaterialTheme.typography.labelSmall
                            )
                        }
                    }

                    state.aiExplanation?.let { exp ->
                        HorizontalDivider()
                        Text(exp, style = MaterialTheme.typography.bodyMedium)
                    }

                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                        OutlinedTextField(
                            value = aiPrompt,
                            onValueChange = { aiPrompt = it },
                            modifier = Modifier.weight(1f),
                            singleLine = true,
                            placeholder = { Text(if (isAr) "اسأل مساعد نجم عن هذا الخبر..." else "Ask Negm Assistant...") }
                        )
                        Button(onClick = {
                            onAskAssistant(aiPrompt)
                            aiPrompt = ""
                        }) {
                            Text(if (isAr) "إرسال" else "Ask")
                        }
                    }

                    state.aiChatReply?.let { reply ->
                        Text(reply, style = MaterialTheme.typography.bodySmall)
                    }
                }
            }

            // Report error in article
            OutlinedButton(onClick = { onReport("article", article.id, "Inaccurate link or factual correction requested") }) {
                Icon(Icons.Default.Flag, contentDescription = null)
                Text(if (isAr) " الإبلاغ عن خطأ في الخبر" else " Report Article Error")
            }

            HorizontalDivider()
            Text(
                text = if (isAr) "التعليقات (${state.comments.size})" else "Comments (${state.comments.size})",
                style = MaterialTheme.typography.titleMedium,
                fontWeight = FontWeight.Bold
            )

            if (state.currentUser != null) {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                    OutlinedTextField(
                        value = commentDraft,
                        onValueChange = { commentDraft = it },
                        modifier = Modifier.weight(1f),
                        placeholder = { Text(if (isAr) "أضف تعليقك..." else "Write a comment...") }
                    )
                    Button(onClick = {
                        if (commentDraft.isNotBlank()) {
                            onPostComment(commentDraft)
                            commentDraft = ""
                        }
                    }) {
                        Text(if (isAr) "نشر" else "Post")
                    }
                }
            } else {
                Text(
                    text = if (isAr) "سجّل الدخول من تبويب الحساب لإضافة تعليق." else "Sign in from Account tab to comment.",
                    style = MaterialTheme.typography.bodySmall
                )
            }

            state.comments.forEach { comment ->
                Card(modifier = Modifier.fillMaxWidth()) {
                    Column(modifier = Modifier.padding(12.dp)) {
                        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                            Text(comment.userName, fontWeight = FontWeight.SemiBold)
                            IconButton(onClick = { onReport("comment", comment.id, "Abusive or spam comment") }) {
                                Icon(Icons.Default.Flag, contentDescription = null)
                            }
                        }
                        Text(comment.body, style = MaterialTheme.typography.bodyMedium)
                    }
                }
            }
        }
        Spacer(modifier = Modifier.height(24.dp))
    }
}
