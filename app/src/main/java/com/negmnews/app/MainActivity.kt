package com.negmnews.app

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.AdminPanelSettings
import androidx.compose.material.icons.filled.Bookmark
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.LiveTv
import androidx.compose.material.icons.filled.Person
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Card
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import androidx.lifecycle.viewmodel.compose.viewModel
import com.negmnews.app.ui.screens.AdminDashboardScreen
import com.negmnews.app.ui.screens.ArticleDetailScreen
import com.negmnews.app.ui.screens.HomeScreen
import com.negmnews.app.ui.screens.LiveTvAndMapScreen
import com.negmnews.app.ui.screens.ProfileAndSettingsScreen
import com.negmnews.app.ui.theme.NegmNewsTheme
import com.negmnews.app.ui.viewmodel.MainUiState
import com.negmnews.app.ui.viewmodel.MainViewModel

class MainActivity : ComponentActivity() {

    private var deepLinkArticleId by mutableStateOf<String?>(null)

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        extractDeepLink(intent)

        setContent {
            val vm: MainViewModel = viewModel()
            val state by vm.uiState.collectAsState()
            val isRtl = state.language != "en"

            LaunchedEffect(deepLinkArticleId, state.articles) {
                deepLinkArticleId?.let { id ->
                    vm.openArticleById(id)
                    deepLinkArticleId = null
                }
            }

            CompositionLocalProvider(
                LocalLayoutDirection provides if (isRtl) LayoutDirection.Rtl else LayoutDirection.Ltr
            ) {
                NegmNewsTheme(
                    darkTheme = state.darkMode,
                    fontStyle = state.fontStyle,
                    fontScale = state.readerFontScale
                ) {
                    NegmNewsAppShell(vm = vm)
                }
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        extractDeepLink(intent)
    }

    private fun extractDeepLink(intent: Intent?) {
        val uri = intent?.data ?: return
        val id = uri.getQueryParameter("id") ?: uri.lastPathSegment
        if (!id.isNullOrBlank()) {
            deepLinkArticleId = id
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun NegmNewsAppShell(vm: MainViewModel) {
    val context = LocalContext.current
    val state by vm.uiState.collectAsState()
    val isAr = state.language != "en"
    var selectedTab by remember { mutableIntStateOf(0) }
    var showNotifRationale by remember { mutableStateOf(false) }
    val snackbarHostState = remember { SnackbarHostState() }

    val notifPermissionLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { }

    LaunchedEffect(state.statusBanner) {
        state.statusBanner?.let {
            snackbarHostState.showSnackbar(it)
            vm.clearBanner()
        }
    }

    if (showNotifRationale) {
        AlertDialog(
            onDismissRequest = { showNotifRationale = false },
            title = { Text(if (isAr) "إشعارات الأخبار العاجلة" else "Breaking News Alerts") },
            text = {
                Text(
                    if (isAr)
                        "تتيح لك إشعارات نجم نيوز متابعة الأخبار العاجلة فقط أو الأقسام التي تختارها مع احترام أوقات الراحة."
                    else
                        "Enable NEGM NEWS alerts for breaking stories and your chosen categories while respecting quiet hours."
                )
            },
            confirmButton = {
                TextButton(onClick = {
                    showNotifRationale = false
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                        notifPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
                    }
                }) {
                    Text(if (isAr) "سماح" else "Allow")
                }
            },
            dismissButton = {
                TextButton(onClick = { showNotifRationale = false }) {
                    Text(if (isAr) "لاحقًا" else "Later")
                }
            }
        )
    }

    val currentArticle = state.selectedArticle
    if (currentArticle != null) {
        Scaffold(snackbarHost = { SnackbarHost(snackbarHostState) }) { pad ->
            Box(modifier = Modifier.padding(pad)) {
                ArticleDetailScreen(
                    article = currentArticle,
                    state = state,
                    onBack = { vm.closeArticle() },
                    onToggleBookmark = { vm.toggleBookmark(currentArticle) },
                    onToggleReaderMode = { vm.toggleReaderMode() },
                    onZoomFont = { vm.updateReaderFontScale(it) },
                    onSpeak = { vm.speakArticle(currentArticle) },
                    onStopSpeak = { vm.stopSpeaking() },
                    onSummarize = { vm.runAiSummarize(currentArticle) },
                    onExplain = { vm.runAiExplain(currentArticle) },
                    onAskAssistant = { vm.askNegmAssistant(it) },
                    onPostComment = { vm.postComment(currentArticle.id, it) },
                    onReport = { type, id, reason -> vm.reportContent(type, id, currentArticle.id, reason) }
                )
            }
        }
        return
    }

    Scaffold(
        snackbarHost = { SnackbarHost(snackbarHostState) },
        topBar = {
            TopAppBar(
                title = {
                    Text(
                        text = if (isAr) "نجم نيوز | NEGM NEWS" else "NEGM NEWS | نجم نيوز",
                        fontWeight = FontWeight.Bold
                    )
                },
                actions = {
                    TextButton(onClick = { vm.toggleLanguage() }) {
                        Text(if (isAr) "EN" else "AR", fontWeight = FontWeight.Bold)
                    }
                }
            )
        },
        bottomBar = {
            NavigationBar {
                NavigationBarItem(
                    selected = selectedTab == 0,
                    onClick = { selectedTab = 0 },
                    icon = { Icon(Icons.Default.Home, contentDescription = null) },
                    label = { Text(stringResource(R.string.tab_home)) }
                )
                NavigationBarItem(
                    selected = selectedTab == 1,
                    onClick = { selectedTab = 1 },
                    icon = { Icon(Icons.Default.LiveTv, contentDescription = null) },
                    label = { Text(stringResource(R.string.tab_live)) }
                )
                NavigationBarItem(
                    selected = selectedTab == 2,
                    onClick = { selectedTab = 2 },
                    icon = { Icon(Icons.Default.Bookmark, contentDescription = null) },
                    label = { Text(stringResource(R.string.tab_saved)) }
                )
                NavigationBarItem(
                    selected = selectedTab == 3,
                    onClick = { selectedTab = 3 },
                    icon = { Icon(Icons.Default.Person, contentDescription = null) },
                    label = { Text(stringResource(R.string.tab_profile)) }
                )
                NavigationBarItem(
                    selected = selectedTab == 4,
                    onClick = { selectedTab = 4 },
                    icon = { Icon(Icons.Default.AdminPanelSettings, contentDescription = null) },
                    label = { Text(stringResource(R.string.tab_admin)) }
                )
            }
        }
    ) { innerPadding ->
        Box(modifier = Modifier.padding(innerPadding)) {
            when (selectedTab) {
                0 -> HomeScreen(
                    state = state,
                    onSelectCategory = vm::selectCategory,
                    onSearchChange = vm::updateSearchQuery,
                    onRefresh = { vm.loadNews(reset = true, isPullRefresh = true) },
                    onLoadMore = { vm.loadNews(reset = false) },
                    onSaveScroll = vm::saveScrollPosition,
                    onOpenArticle = vm::openArticle,
                    onToggleBookmark = vm::toggleBookmark
                )
                1 -> LiveTvAndMapScreen(
                    state = state,
                    onOpenArticle = vm::openArticle
                )
                2 -> SavedAndHistoryScreen(
                    state = state,
                    onOpenArticle = vm::openArticle
                )
                3 -> ProfileAndSettingsScreen(
                    state = state,
                    onToggleLanguage = vm::toggleLanguage,
                    onToggleDarkMode = vm::toggleDarkMode,
                    onToggleDataSaver = vm::toggleDataSaver,
                    onSetImageQuality = vm::setImageQuality,
                    onSetFontStyle = vm::setFontStyle,
                    onSetFontScale = vm::updateReaderFontScale,
                    onUpdateNotifPrefs = vm::updateNotificationPrefs,
                    onSignInEmail = vm::signInWithEmail,
                    onSignUpEmail = vm::signUpWithEmail,
                    onResetPassword = vm::resetPassword,
                    onSignOut = vm::signOut,
                    onDeleteAccount = vm::deleteAccount,
                    onRequestNotificationPermission = {
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
                            ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
                        ) {
                            showNotifRationale = true
                        }
                    }
                )
                else -> AdminDashboardScreen(state = state)
            }
        }
    }
}

@Composable
private fun SavedAndHistoryScreen(
    state: MainUiState,
    onOpenArticle: (com.negmnews.app.data.model.Article) -> Unit
) {
    val isAr = state.language != "en"
    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .padding(14.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        item {
            Text(
                text = if (isAr) "الأخبار المحفوظة للقراءة دون إنترنت (${state.bookmarks.size})" else "Offline Bookmarks (${state.bookmarks.size})",
                style = MaterialTheme.typography.titleMedium,
                fontWeight = FontWeight.Bold
            )
        }
        items(state.bookmarks, key = { "bm_${it.id}" }) { article ->
            Card(
                modifier = Modifier
                    .fillMaxWidth()
                    .clickable { onOpenArticle(article) }
            ) {
                Column(modifier = Modifier.padding(12.dp)) {
                    Text(article.sourceName, style = MaterialTheme.typography.labelSmall)
                    Text(article.title, fontWeight = FontWeight.SemiBold)
                }
            }
        }
        item {
            Text(
                text = if (isAr) "سجل القراءة (${state.history.size})" else "Reading History (${state.history.size})",
                style = MaterialTheme.typography.titleMedium,
                fontWeight = FontWeight.Bold,
                modifier = Modifier.padding(top = 8.dp)
            )
        }
        items(state.history, key = { "hist_${it.articleId}" }) { item ->
            Row(modifier = Modifier.fillMaxWidth().padding(vertical = 4.dp)) {
                Text(item.title, style = MaterialTheme.typography.bodySmall)
            }
        }
    }
}
