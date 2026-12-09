# NEGM NEWS | نجم نيوز — دليل التشغيل وتقرير الاختبار والتسليم

## 1. ملخص البنية والتسليم الفعلي
تم تنفيذ منظومة **NEGM NEWS | نجم نيوز** كاملة في هذا المستودع:
- **تطبيق أندرويد (Kotlin + Jetpack Compose + MVVM)**: داخل `app/src/main/java/com/negmnews/app/` مع `build.gradle.kts` و`settings.gradle.kts` و`AndroidManifest.xml` وويدجت الشاشة الرئيسية `NegmGlanceWidget` (Jetpack Compose Glance) إلى جانب `NegmNewsWidgetProvider`، وخريطة التجمعات العنقودية والفلترة الجغرافية `GeoClusterUtils`، والتخزين المؤقت للأخبار دون إنترنت `OfflineStore.cacheLatestFeed`، وإعدادات جودة الصور والخطوط وحجم القراءة، وخدمة المزامنة كل 15 دقيقة `NewsSyncWorker` ومشغل البث `Media3 ExoPlayer` ومحرك العلامة المائية `WatermarkEngine`.
- **سير عمل GitHub Actions لبناء APK تلقائيًا**: في `.github/workflows/build-apk.yml` متوافق مع Node 24 (`actions/checkout@v6`, `actions/setup-java@v5`, `gradle/actions/setup-gradle@v6`, `actions/upload-artifact@v7`)، يستخدم **JDK 17 وGradle 8.14.3** مع قبول تراخيص SDK 35 و34 وإعداد مرايا Robolectric (`@Config(sdk = [34])`)، ويبني APK ويرفعه في Artifacts وGitHub Releases تلقائيًا (مع رفع ملف السجل وتقارير الاختبارات عند أي تعثر).
- **التوافق الكامل عند غياب `google-services.json`**:
  - يتم تطبيق `com.google.gms.google-services` في `app/build.gradle.kts` بشرط وجود الملف فقط.
  - يتم قراءة `default_web_client_id` ديناميكيًا عبر `resources.getIdentifier(...)`.
  - كل استدعاءات Firebase محمية بـ `FirebaseApp.getApps(context).isNotEmpty()`.
- **الخدمات الخلفية وFirebase**:
  - تم ربط المشروع الفعلي في Firebase (`gen-lang-client-0776019211` / قاعدة البيانات `ai-studio-negmnewsadvanced-3624b9a0-bb38-4916-bb8c-575e31b9fe1e`).
  - تم نشر قواعد الأمان المشددة في `firestore.rules` وفحصها بـ `@firebase/eslint-plugin-security-rules` دون أي أخطاء.
  - وظائف Cloud Functions v2 مكتملة في `functions/src/index.ts`.
  - خادم Express + Gemini AI (`server.ts`) متصل بـ RSS الحقيقي وبـ `@google/genai` (`gemini-4-hydrogen` و`gemini-3.8-flash-lite-tts`).

---

## 2. خطوات تشغيل المشروع والحصول على APK / AAB
### أ. عبر GitHub Actions (بدون متجر Play)
1. ارفع المستودع إلى GitHub على فرع `main`.
2. سيعمل `.github/workflows/build-apk.yml` تلقائيًا وينفّذ `gradle :app:assembleDebug` ثم `gradle :app:testDebugUnitTest`.
3. حمّل ملف الـ APK من **GitHub Releases** أو من **Workflow Artifacts**.

### ب. محليًا في Android Studio
1. افتح المجلد الجذري للمشروع في **Android Studio Ladybug / Meerkat** مع **JDK 17**.
2. (اختياري لـ Google Sign-In وFCM على أندرويد): نزّل `google-services.json` من مشروع Firebase `gen-lang-client-0776019211` وضعه في `app/google-services.json`.
3. لبناء نسخة المتجر الموقّعة:
   - `gradle :app:bundleRelease` ينتج `app/build/outputs/bundle/release/app-release.aab`.
4. لتشغيل اختبارات الوحدة (مع مرايا Robolectric المستقرة):
   - `gradle :app:testDebugUnitTest`

### ج. نشر Cloud Functions
```bash
cd functions && npm install && npm run build && firebase deploy --only functions,firestore:rules,storage
```

---

## 3. تقرير الاختبار وحالة الخدمات (بشفافية كاملة)
| المكون / الوظيفة | الحالة الفعلية | التفاصيل والمتطلبات |
|---|---|---|
| تجميع الأخبار من RSS المرخص + منع التكرار | **يعمل فعليًا** | متصل بـ BBC Arabic, Al Jazeera, France 24, Sky News Arabia, BBC World/Tech/Business/Health/Sport مع تحديث كل 15 دقيقة. |
| مساعد نجم (تلخيص، شرح، استخراج حقائق، مقارنة، نشرة) | **متصل فعليًا بـ Gemini** | يعمل عبر `/api/ai/*` عند توفر `GEMINI_API_KEY` في الأسرار البيئية (Secrets). |
| تحويل الخبر إلى صوت (TTS) | **متصل فعليًا بـ Gemini TTS** | عبر `gemini-3.8-flash-lite-tts` (`audio/wav`) على الخادم + `android.speech.tts.TextToSpeech` داخل أندرويد. |
| Firebase Firestore & Auth & Rules | **مُفعّل ومنشور** | تم إنشاء قاعدة البيانات ونشر `firestore.rules` بعد اجتياز فحص ESLint الأمني. |
| تسجيل الدخول بالبريد / Google على الويب | **جاهز** | تسجيل Google يعمل مباشرة؛ البريد/كلمة المرور يتطلب تفعيل Email/Password provider من Firebase Console. |
| البث المباشر HLS / M3U8 | **روابط رسمية مرخصة** | مضبوط على البث الرسمي العام لـ France 24 وDW News (دون أي روابط مقرصنة). |
| لوحة تحكم الإدارة + العلامة المائية | **يعمل فعليًا** | محمية بدور المدير (`tiknegm@gmail.com` أو مجموعة `admins`) مع استوديو العلامة المائية الحقيقي. |
| ملفات APK وAAB الثنائية الجاهزة | **يُبنى عبر GitHub Actions / Android Studio** | بيئة التشغيل الحالية هي حاوية Node.js (لا تحتوي على JDK أو Android SDK)، لذا لم يتم ترجمة APK ثنائي محليًا داخل هذه الحاوية؛ ملف `.github/workflows/build-apk.yml` واختبارات `NegmCoreUnitTest` جاهزة للتنفيذ الفوري عند الرفع على GitHub. |
| مفاتيح API إضافية (اختياري) | **تحتاج حسابًا خارجيًا عند الرغبة** | `NEWSAPI_KEY` أو `GNEWS_API_KEY` لإضافة مصادر تجارية إضافية؛ `google-services.json` لتفعيل إشعارات FCM وGoogle Sign-In داخل APK أندرويد. |
