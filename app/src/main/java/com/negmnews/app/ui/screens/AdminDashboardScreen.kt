package com.negmnews.app.ui.screens

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Slider
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.negmnews.app.ui.viewmodel.MainUiState

@Composable
fun AdminDashboardScreen(state: MainUiState) {
    val isAr = state.language != "en"
    val isAdmin = state.currentUser?.role == "admin" || state.currentUser?.role == "editor"

    var pushTitle by remember { mutableStateOf("") }
    var pushBody by remember { mutableStateOf("") }
    var wmOpacity by remember { mutableFloatStateOf(0.8f) }
    var wmSize by remember { mutableFloatStateOf(0.18f) }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Text(
            text = if (isAr) "لوحة تحكم الإدارة" else "Admin Control Console",
            style = MaterialTheme.typography.titleLarge,
            fontWeight = FontWeight.Bold
        )

        if (!isAdmin) {
            Card(modifier = Modifier.fillMaxWidth()) {
                Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text(
                        text = if (isAr) "صلاحية الإدارة مطلوبة" else "Admin Authorization Required",
                        fontWeight = FontWeight.Bold
                    )
                    Text(
                        text = if (isAr)
                            "للوصول الكامل لإحصائيات الإدارة، نشر وتعديل الأخبار، مراجعة البلاغات، وإرسال إشعارات FCM، سجّل الدخول بحساب المدير المصرّح به أو استخدم لوحة الويب الإدارية."
                        else
                            "Sign in with an authorized admin or editor account to publish/retract articles, moderate reports, and dispatch FCM alerts.",
                        style = MaterialTheme.typography.bodySmall
                    )
                }
            }
        } else {
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                Card(modifier = Modifier.weight(1f)) {
                    Column(modifier = Modifier.padding(12.dp)) {
                        Text(if (isAr) "الأخبار المحمّلة" else "Loaded Stories", style = MaterialTheme.typography.labelSmall)
                        Text("${state.articles.size}", style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold)
                    }
                }
                Card(modifier = Modifier.weight(1f)) {
                    Column(modifier = Modifier.padding(12.dp)) {
                        Text(if (isAr) "القنوات المباشرة" else "Live Channels", style = MaterialTheme.typography.labelSmall)
                        Text("${state.liveChannels.size}", style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold)
                    }
                }
            }

            Card(modifier = Modifier.fillMaxWidth()) {
                Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(if (isAr) "إعدادات العلامة المائية NEGM NEWS" else "NEGM NEWS Watermark Settings", fontWeight = FontWeight.Bold)
                    Text("${if (isAr) "الشفافية" else "Opacity"}: ${(wmOpacity * 100).toInt()}%")
                    Slider(value = wmOpacity, onValueChange = { wmOpacity = it }, valueRange = 0.2f..1.0f)
                    Text("${if (isAr) "الحجم" else "Size"}: ${(wmSize * 100).toInt()}%")
                    Slider(value = wmSize, onValueChange = { wmSize = it }, valueRange = 0.08f..0.4f)
                }
            }

            Card(modifier = Modifier.fillMaxWidth()) {
                Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(if (isAr) "إرسال إشعار عاجل (FCM)" else "Broadcast FCM Alert", fontWeight = FontWeight.Bold)
                    OutlinedTextField(
                        value = pushTitle,
                        onValueChange = { pushTitle = it },
                        label = { Text(if (isAr) "عنوان الإشعار" else "Alert Title") },
                        modifier = Modifier.fillMaxWidth()
                    )
                    OutlinedTextField(
                        value = pushBody,
                        onValueChange = { pushBody = it },
                        label = { Text(if (isAr) "نص الإشعار" else "Alert Body") },
                        modifier = Modifier.fillMaxWidth()
                    )
                    Button(onClick = { pushTitle = ""; pushBody = "" }) {
                        Text(if (isAr) "إرسال عبر Cloud Functions" else "Dispatch via Cloud Functions")
                    }
                }
            }
        }
    }
}
