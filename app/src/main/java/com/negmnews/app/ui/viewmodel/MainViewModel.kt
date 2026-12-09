package com.negmnews.app.ui.viewmodel

import android.app.Application
import android.speech.tts.TextToSpeech
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.negmnews.app.data.firebase.FirebaseSafeProvider
import com.negmnews.app.data.local.OfflineStore
import com.negmnews.app.data.model.AiAnalysisResult
import com.negmnews.app.data.model.Article
import com.negmnews.app.data.model.CommentItem
import com.negmnews.app.data.model.LiveChannel
import com.negmnews.app.data.model.NewsCategory
import com.negmnews.app.data.model.NotificationPreferences
import com.negmnews.app.data.model.ReadHistoryEntry
import com.negmnews.app.data.model.UserProfile
import com.negmnews.app.data.network.NewsNetworkClient
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import java.util.Locale

data class MainUiState(
    val language: String = "ar",
    val darkMode: Boolean = false,
    val dataSaverMode: Boolean = false,
    val imageQuality: String = "high",
    val fontStyle: String = "default",
    val readerMode: Boolean = false,
    val readerFontScale: Float = 1.0f,
    val selectedCategory: NewsCategory = NewsCategory.ALL,
    val searchQuery: String = "",
    val articles: List<Article> = emptyList(),
    val bookmarks: List<Article> = emptyList(),
    val history: List<ReadHistoryEntry> = emptyList(),
    val liveChannels: List<LiveChannel> = emptyList(),
    val isLoading: Boolean = false,
    val isRefreshing: Boolean = false,
    val currentPage: Int = 1,
    val errorMessage: String? = null,
    val selectedArticle: Article? = null,
    val aiAnalysis: AiAnalysisResult? = null,
    val aiExplanation: String? = null,
    val aiChatReply: String? = null,
    val aiBusy: Boolean = false,
    val comments: List<CommentItem> = emptyList(),
    val currentUser: UserProfile? = null,
    val firebaseAvailable: Boolean = false,
    val notificationPrefs: NotificationPreferences = NotificationPreferences(),
    val statusBanner: String? = null,
    val savedHomeScrollIndex: Int = 0
)

class MainViewModel(application: Application) : AndroidViewModel(application), TextToSpeech.OnInitListener {

    private val store = OfflineStore(application)
    private var tts: TextToSpeech? = null
    private var ttsReady = false

    private val _uiState = MutableStateFlow(
        MainUiState(
            language = store.language,
            darkMode = store.darkMode,
            dataSaverMode = store.dataSaverMode,
            imageQuality = store.imageQuality,
            fontStyle = store.fontStyle,
            readerFontScale = store.readerFontScale,
            articles = store.loadCachedFeed(),
            bookmarks = store.loadBookmarks(),
            history = store.loadHistory(),
            firebaseAvailable = FirebaseSafeProvider.isFirebaseAvailable(application),
            notificationPrefs = store.getNotificationPrefs(),
            savedHomeScrollIndex = store.savedScrollIndex
        )
    )
    val uiState: StateFlow<MainUiState> = _uiState.asStateFlow()

    init {
        tts = TextToSpeech(application, this)
        refreshCurrentUser()
        loadNews(reset = true)
        loadLiveChannels()
    }

    override fun onInit(status: Int) {
        ttsReady = status == TextToSpeech.SUCCESS
    }

    override fun onCleared() {
        tts?.stop()
        tts?.shutdown()
        super.onCleared()
    }

    private fun refreshCurrentUser() {
        val fbUser = FirebaseSafeProvider.currentUser(getApplication()) ?: return
        _uiState.update {
            it.copy(
                currentUser = UserProfile(
                    uid = fbUser.uid,
                    displayName = fbUser.displayName ?: fbUser.email?.substringBefore("@") ?: "Reader",
                    email = fbUser.email.orEmpty(),
                    photoUrl = fbUser.photoUrl?.toString().orEmpty(),
                    role = if (fbUser.email == "tiknegm@gmail.com" && fbUser.isEmailVerified) "admin" else "reader",
                    isBanned = false
                )
            )
        }
    }

    fun toggleLanguage() {
        val next = if (_uiState.value.language == "ar") "en" else "ar"
        store.language = next
        _uiState.update { it.copy(language = next) }
        loadNews(reset = true)
    }

    fun toggleDarkMode() {
        val next = !_uiState.value.darkMode
        store.darkMode = next
        _uiState.update { it.copy(darkMode = next) }
    }

    fun toggleDataSaver() {
        val next = !_uiState.value.dataSaverMode
        store.dataSaverMode = next
        val nextQuality = if (next) "low" else "high"
        store.imageQuality = nextQuality
        _uiState.update { it.copy(dataSaverMode = next, imageQuality = nextQuality) }
    }

    fun setImageQuality(quality: String) {
        store.imageQuality = quality
        val isLow = quality == "low"
        store.dataSaverMode = isLow
        _uiState.update { it.copy(imageQuality = quality, dataSaverMode = isLow) }
    }

    fun setFontStyle(style: String) {
        store.fontStyle = style
        _uiState.update { it.copy(fontStyle = style) }
    }

    fun toggleReaderMode() {
        _uiState.update { it.copy(readerMode = !it.readerMode) }
    }

    fun updateReaderFontScale(scale: Float) {
        val clamped = scale.coerceIn(0.85f, 1.65f)
        store.readerFontScale = clamped
        _uiState.update { it.copy(readerFontScale = clamped) }
    }

    fun selectCategory(category: NewsCategory) {
        _uiState.update { it.copy(selectedCategory = category) }
        loadNews(reset = true)
    }

    fun updateSearchQuery(q: String) {
        _uiState.update { it.copy(searchQuery = q) }
        loadNews(reset = true)
    }

    fun saveScrollPosition(index: Int) {
        store.savedScrollIndex = index
        _uiState.update { it.copy(savedHomeScrollIndex = index) }
    }

    fun loadNews(reset: Boolean = false, isPullRefresh: Boolean = false) {
        val state = _uiState.value
        val nextPage = if (reset) 1 else state.currentPage + 1
        viewModelScope.launch {
            _uiState.update {
                it.copy(
                    isLoading = reset && !isPullRefresh,
                    isRefreshing = isPullRefresh,
                    errorMessage = null
                )
            }
            val result = NewsNetworkClient.fetchArticles(
                category = state.selectedCategory,
                language = state.language,
                query = state.searchQuery,
                page = nextPage
            )
            result.onSuccess { fetched ->
                val merged = if (reset) fetched else (state.articles + fetched).distinctBy { it.dedupeHash }
                if (state.selectedCategory == NewsCategory.ALL && state.searchQuery.isBlank() && merged.isNotEmpty()) {
                    store.cacheLatestFeed(merged)
                }
                merged.firstOrNull()?.let { lead ->
                    store.saveLatestHeadlineForWidget(lead.title, lead.sourceName, lead.id)
                }
                _uiState.update {
                    it.copy(
                        articles = merged,
                        currentPage = nextPage,
                        isLoading = false,
                        isRefreshing = false
                    )
                }
            }.onFailure { err ->
                _uiState.update {
                    it.copy(
                        isLoading = false,
                        isRefreshing = false,
                        errorMessage = err.message ?: "Network error"
                    )
                }
            }
        }
    }

    private fun loadLiveChannels() {
        viewModelScope.launch {
            val channels = NewsNetworkClient.fetchLiveChannels()
            _uiState.update { it.copy(liveChannels = channels) }
        }
    }

    fun openArticle(article: Article) {
        store.recordHistory(article)
        _uiState.update {
            it.copy(
                selectedArticle = article,
                aiAnalysis = null,
                aiExplanation = null,
                aiChatReply = null,
                history = store.loadHistory()
            )
        }
        viewModelScope.launch {
            val comments = FirebaseSafeProvider.fetchComments(getApplication(), article.id)
            _uiState.update { it.copy(comments = comments) }
        }
    }

    fun openArticleById(articleId: String) {
        val found = _uiState.value.articles.firstOrNull { it.id == articleId }
            ?: _uiState.value.bookmarks.firstOrNull { it.id == articleId }
        if (found != null) openArticle(found)
    }

    fun closeArticle() {
        tts?.stop()
        _uiState.update { it.copy(selectedArticle = null, readerMode = false) }
    }

    fun toggleBookmark(article: Article) {
        val current = _uiState.value.bookmarks
        val exists = current.any { it.id == article.id }
        val updated = if (exists) current.filterNot { it.id == article.id } else listOf(article) + current
        store.saveBookmarks(updated)
        _uiState.update { it.copy(bookmarks = updated) }
        viewModelScope.launch {
            FirebaseSafeProvider.syncBookmark(getApplication(), article, !exists)
        }
    }

    fun speakArticle(article: Article) {
        if (!ttsReady) return
        val locale = if (article.language == "en") Locale.US else Locale("ar", "EG")
        tts?.language = locale
        tts?.speak("${article.title}. ${article.summary}", TextToSpeech.QUEUE_FLUSH, null, article.id)
    }

    fun stopSpeaking() {
        tts?.stop()
    }

    fun runAiSummarize(article: Article) {
        viewModelScope.launch {
            _uiState.update { it.copy(aiBusy = true, statusBanner = null) }
            NewsNetworkClient.analyzeArticleWithAi(article, _uiState.value.language)
                .onSuccess { res -> _uiState.update { it.copy(aiAnalysis = res, aiBusy = false) } }
                .onFailure { err -> _uiState.update { it.copy(aiBusy = false, statusBanner = err.message) } }
        }
    }

    fun runAiExplain(article: Article) {
        viewModelScope.launch {
            _uiState.update { it.copy(aiBusy = true, statusBanner = null) }
            NewsNetworkClient.explainArticleWithAi(article, _uiState.value.language)
                .onSuccess { exp -> _uiState.update { it.copy(aiExplanation = exp, aiBusy = false) } }
                .onFailure { err -> _uiState.update { it.copy(aiBusy = false, statusBanner = err.message) } }
        }
    }

    fun askNegmAssistant(question: String) {
        if (question.isBlank()) return
        viewModelScope.launch {
            _uiState.update { it.copy(aiBusy = true) }
            NewsNetworkClient.askNegmAssistant(question, _uiState.value.selectedArticle, _uiState.value.language)
                .onSuccess { reply -> _uiState.update { it.copy(aiChatReply = reply, aiBusy = false) } }
                .onFailure { err -> _uiState.update { it.copy(aiBusy = false, statusBanner = err.message) } }
        }
    }

    fun postComment(articleId: String, body: String) {
        viewModelScope.launch {
            val res = FirebaseSafeProvider.postComment(getApplication(), articleId, body)
            res.onSuccess {
                val updated = FirebaseSafeProvider.fetchComments(getApplication(), articleId)
                _uiState.update { it.copy(comments = updated) }
            }.onFailure { err ->
                _uiState.update { it.copy(statusBanner = err.message) }
            }
        }
    }

    fun reportContent(targetType: String, targetId: String, articleId: String, reason: String) {
        viewModelScope.launch {
            val res = FirebaseSafeProvider.submitReport(getApplication(), targetType, targetId, articleId, reason)
            _uiState.update {
                it.copy(
                    statusBanner = if (res.isSuccess) "تم إرسال البلاغ للمراجعة" else res.exceptionOrNull()?.message
                )
            }
        }
    }

    fun signInWithEmail(email: String, password: String) {
        viewModelScope.launch {
            FirebaseSafeProvider.signInWithEmail(getApplication(), email, password)
                .onSuccess { profile -> _uiState.update { it.copy(currentUser = profile, statusBanner = null) } }
                .onFailure { err -> _uiState.update { it.copy(statusBanner = err.message) } }
        }
    }

    fun signUpWithEmail(name: String, email: String, password: String) {
        viewModelScope.launch {
            FirebaseSafeProvider.signUpWithEmail(getApplication(), name, email, password)
                .onSuccess { profile ->
                    _uiState.update {
                        it.copy(currentUser = profile, statusBanner = "تم إنشاء الحساب وإرسال رابط التحقق إلى بريدك.")
                    }
                }
                .onFailure { err -> _uiState.update { it.copy(statusBanner = err.message) } }
        }
    }

    fun resetPassword(email: String) {
        viewModelScope.launch {
            FirebaseSafeProvider.sendPasswordReset(getApplication(), email)
                .onSuccess { _uiState.update { it.copy(statusBanner = "تم إرسال رابط استعادة كلمة المرور.") } }
                .onFailure { err -> _uiState.update { it.copy(statusBanner = err.message) } }
        }
    }

    fun signOut() {
        FirebaseSafeProvider.signOut(getApplication())
        _uiState.update { it.copy(currentUser = null) }
    }

    fun deleteAccount() {
        viewModelScope.launch {
            FirebaseSafeProvider.deleteAccount(getApplication())
                .onSuccess { _uiState.update { it.copy(currentUser = null, statusBanner = "تم حذف الحساب وبياناته.") } }
                .onFailure { err -> _uiState.update { it.copy(statusBanner = err.message) } }
        }
    }

    fun updateNotificationPrefs(prefs: NotificationPreferences) {
        store.saveNotificationPrefs(prefs)
        _uiState.update { it.copy(notificationPrefs = prefs) }
        NewsCategory.entries.forEach { cat ->
            FirebaseSafeProvider.updateCategoryTopicSubscription(
                getApplication(),
                cat.key,
                prefs.enabledCategories.contains(cat.key)
            )
        }
    }

    fun clearBanner() {
        _uiState.update { it.copy(statusBanner = null) }
    }
}
