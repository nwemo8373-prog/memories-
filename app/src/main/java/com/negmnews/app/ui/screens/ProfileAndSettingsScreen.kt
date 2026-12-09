package com.negmnews.app.ui.screens

import android.app.Activity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Slider
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import com.google.android.gms.auth.api.signin.GoogleSignIn
import com.google.android.gms.auth.api.signin.GoogleSignInOptions
import com.google.android.gms.common.api.ApiException
import com.negmnews.app.data.firebase.FirebaseSafeProvider
import com.negmnews.app.data.model.NewsCategory
import com.negmnews.app.data.model.NotificationPreferences
import com.negmnews.app.ui.viewmodel.MainUiState
import kotlinx.coroutines.launch

@Composable
fun ProfileAndSettingsScreen(
    state: MainUiState,
    onToggleLanguage: () -> Unit,
    onToggleDarkMode: () -> Unit,
    onToggleDataSaver: () -> Unit,
    onSetImageQuality: (String) -> Unit,
    onSetFontStyle: (String) -> Unit,
    onSetFontScale: (Float) -> Unit,
    onUpdateNotifPrefs: (NotificationPreferences) -> Unit,
    onSignInEmail: (String, String) -> Unit,
    onSignUpEmail: (String, String, String) -> Unit,
    onResetPassword: (String) -> Unit,
    onSignOut: () -> Unit,
    onDeleteAccount: () -> Unit,
    onRequestNotificationPermission: () -> Unit
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val isAr = state.language != "en"

    var nameInput by remember { mutableStateOf("") }
    var emailInput by remember { mutableStateOf("") }
    var passwordInput by remember { mutableStateOf("") }
    var isRegisterMode by remember { mutableStateOf(false) }

    val webClientId = remember { FirebaseSafeProvider.getDynamicWebClientId(context) }

    val googleLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.StartActivityForResult()
    ) { result ->
        if (result.resultCode == Activity.RESULT_OK) {
            val task = GoogleSignIn.getSignedInAccountFromIntent(result.data)
            runCatching { task.getResult(ApiException::class.java) }.onSuccess { account ->
                val idToken = account.idToken
                if (!idToken.isNullOrBlank()) {
                    scope.launch {
                        FirebaseSafeProvider.signInWithGoogleIdToken(context, idToken)
                    }
                }
            }
        }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        Text(
            text = if (isAr) "الحساب والإعدادات" else "Account & Settings",
            style = MaterialTheme.typography.titleLarge,
            fontWeight = FontWeight.Bold
        )

        if (!state.firebaseAvailable) {
            Card(modifier = Modifier.fillMaxWidth()) {
                Column(modifier = Modifier.padding(12.dp)) {
                    Text(
                        text = if (isAr)
                            "تنبيه: ملف google-services.json غير مضاف في هذه النسخة، لذا يعمل التطبيق بالبث والأخبار الحية محليًا دون تعطل."
                        else
                            "Notice: google-services.json is not bundled in this build; live RSS news and offline bookmarks remain fully active.",
                        style = MaterialTheme.typography.bodySmall
                    )
                }
            }
        }

        // Auth Card
        Card(modifier = Modifier.fillMaxWidth()) {
            Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                val user = state.currentUser
                if (user != null) {
                    Text(user.displayName, fontWeight = FontWeight.Bold)
                    Text("${user.email} · ${user.role}", style = MaterialTheme.typography.bodySmall)
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedButton(onClick = onSignOut) {
                            Text(if (isAr) "تسجيل الخروج" else "Sign Out")
                        }
                        TextButton(onClick = onDeleteAccount) {
                            Text(if (isAr) "حذف الحساب والبيانات" else "Delete Account", color = MaterialTheme.colorScheme.error)
                        }
                    }
                } else {
                    if (isRegisterMode) {
                        OutlinedTextField(
                            value = nameInput,
                            onValueChange = { nameInput = it },
                            label = { Text(if (isAr) "الاسم" else "Display Name") },
                            modifier = Modifier.fillMaxWidth()
                        )
                    }
                    OutlinedTextField(
                        value = emailInput,
                        onValueChange = { emailInput = it },
                        label = { Text(if (isAr) "البريد الإلكتروني" else "Email") },
                        modifier = Modifier.fillMaxWidth()
                    )
                    OutlinedTextField(
                        value = passwordInput,
                        onValueChange = { passwordInput = it },
                        label = { Text(if (isAr) "كلمة المرور" else "Password") },
                        visualTransformation = PasswordVisualTransformation(),
                        modifier = Modifier.fillMaxWidth()
                    )
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Button(
                            onClick = {
                                if (isRegisterMode) onSignUpEmail(nameInput, emailInput, passwordInput)
                                else onSignInEmail(emailInput, passwordInput)
                            },
                            enabled = state.firebaseAvailable
                        ) {
                            Text(if (isRegisterMode) (if (isAr) "إنشاء حساب" else "Sign Up") else (if (isAr) "دخول" else "Sign In"))
                        }
                        val safeWebClientId = webClientId?.takeIf { it.isNotBlank() }
                        if (safeWebClientId != null && state.firebaseAvailable) {
                            OutlinedButton(onClick = {
                                val gso = GoogleSignInOptions.Builder(GoogleSignInOptions.DEFAULT_SIGN_IN)
                                    .requestIdToken(safeWebClientId)
                                    .requestEmail()
                                    .build()
                                googleLauncher.launch(GoogleSignIn.getClient(context, gso).signInIntent)
                            }) {
                                Text("Google")
                            }
                        }
                    }
                    Row(horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
                        TextButton(onClick = { isRegisterMode = !isRegisterMode }) {
                            Text(if (isRegisterMode) (if (isAr) "لدي حساب بالفعل" else "Already have account") else (if (isAr) "حساب جديد" else "Create Account"))
                        }
                        TextButton(onClick = { if (emailInput.isNotBlank()) onResetPassword(emailInput) }) {
                            Text(if (isAr) "نسيت كلمة المرور؟" else "Reset Password")
                        }
                    }
                }
            }
        }

        // Language, Theme & Data Saver
        Card(modifier = Modifier.fillMaxWidth()) {
            Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Text(if (isAr) "اللغة (العربية / English)" else "Language (AR / EN)")
                    OutlinedButton(onClick = onToggleLanguage) {
                        Text(if (isAr) "Switch to English" else "التحويل للعربية")
                    }
                }
                HorizontalDivider()
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Text(if (isAr) "الوضع الليلي" else "Dark Mode")
                    Switch(checked = state.darkMode, onCheckedChange = { onToggleDarkMode() })
                }
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Text(if (isAr) "توفير البيانات (تقليل الصور)" else "Data Saver Mode")
                    Switch(checked = state.dataSaverMode, onCheckedChange = { onToggleDataSaver() })
                }
                HorizontalDivider()
                Text(if (isAr) "جودة الصور" else "Image Quality", fontWeight = FontWeight.Bold)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    listOf(
                        "high" to (if (isAr) "عالية" else "High"),
                        "medium" to (if (isAr) "متوسطة" else "Balanced"),
                        "low" to (if (isAr) "توفير" else "Data Saver")
                    ).forEach { (key, label) ->
                        FilterChip(
                            selected = state.imageQuality == key,
                            onClick = { onSetImageQuality(key) },
                            label = { Text(label) }
                        )
                    }
                }
                HorizontalDivider()
                Text(if (isAr) "وضع الخطوط والحجم" else "Typography & Font Size", fontWeight = FontWeight.Bold)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    listOf(
                        "default" to (if (isAr) "افتراضي" else "Default"),
                        "serif" to (if (isAr) "صحفي" else "Editorial"),
                        "sans" to (if (isAr) "مبسط" else "Clean Sans")
                    ).forEach { (key, label) ->
                        FilterChip(
                            selected = state.fontStyle == key,
                            onClick = { onSetFontStyle(key) },
                            label = { Text(label) }
                        )
                    }
                }
                Text("${if (isAr) "حجم الخط" else "Font Scale"}: ${(state.readerFontScale * 100).toInt()}%", style = MaterialTheme.typography.bodySmall)
                Slider(
                    value = state.readerFontScale,
                    onValueChange = onSetFontScale,
                    valueRange = 0.85f..1.45f
                )
            }
        }

        // Notifications & Quiet Hours
        Card(modifier = Modifier.fillMaxWidth()) {
            Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(if (isAr) "إعدادات الإشعارات الذكية" else "Notification Controls", fontWeight = FontWeight.Bold)
                OutlinedButton(onClick = onRequestNotificationPermission) {
                    Text(if (isAr) "تفعيل إذن الإشعارات" else "Enable Notification Permission")
                }
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Text(if (isAr) "الأخبار العاجلة فقط" else "Breaking News Only")
                    Switch(
                        checked = state.notificationPrefs.breakingOnly,
                        onCheckedChange = { onUpdateNotifPrefs(state.notificationPrefs.copy(breakingOnly = it)) }
                    )
                }
                Text(
                    text = if (isAr) "ساعات الراحة: من 23:00 إلى 07:00 صباحاً" else "Quiet Hours: 23:00 to 07:00",
                    style = MaterialTheme.typography.bodySmall
                )
                NewsCategory.entries.filter { it != NewsCategory.ALL }.forEach { cat ->
                    val enabled = state.notificationPrefs.enabledCategories.contains(cat.key)
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                        Text(cat.label(state.language), style = MaterialTheme.typography.bodySmall)
                        Switch(
                            checked = enabled,
                            onCheckedChange = { checked ->
                                val next = state.notificationPrefs.enabledCategories.toMutableSet()
                                if (checked) next.add(cat.key) else next.remove(cat.key)
                                onUpdateNotifPrefs(state.notificationPrefs.copy(enabledCategories = next))
                            }
                        )
                    }
                }
            }
        }
        Spacer(modifier = Modifier.height(24.dp))
    }
}
