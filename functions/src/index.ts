import crypto from 'node:crypto';
import { initializeApp } from 'firebase-admin/app';
import { FieldValue, getFirestore, Timestamp } from 'firebase-admin/firestore';
import { getMessaging } from 'firebase-admin/messaging';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { onDocumentCreated } from 'firebase-functions/v2/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import Parser from 'rss-parser';

initializeApp();

const db = getFirestore();
const messaging = getMessaging();
const rssParser = new Parser({ timeout: 9000 });

const BLOCKED_TERMS = /\b(spam|scam|casino|xxx)\b|(http:\/\/|https:\/\/|t\.me\/|wa\.me\/)/i;

/**
 * Scheduled every 15 minutes:
 * Syncs enabled licensed RSS feeds from Firestore `sources`,
 * deduplicates by SHA-256 hash, stores new articles, and sends FCM topic alerts for breaking items.
 */
export const scheduledNewsSync = onSchedule(
  { schedule: 'every 15 minutes', timeZone: 'Africa/Cairo', memory: '512MiB' },
  async () => {
    const sourcesSnap = await db.collection('sources').where('enabled', '==', true).limit(20).get();
    if (sourcesSnap.empty) return;

    for (const sourceDoc of sourcesSnap.docs) {
      const source = sourceDoc.data();
      const feedUrl = String(source.feedUrl || '');
      if (!/^https?:\/\//i.test(feedUrl)) continue;

      try {
        const feed = await rssParser.parseURL(feedUrl);
        for (const item of (feed.items || []).slice(0, 8)) {
          const title = String(item.title || '').trim().slice(0, 220);
          const link = String(item.link || '').trim();
          if (!title || !/^https?:\/\//i.test(link)) continue;

          const dedupeHash = crypto
            .createHash('sha256')
            .update(title.toLowerCase().replace(/\s+/g, ' '))
            .digest('hex')
            .slice(0, 24);

          const existing = await db.collection('articles').doc(dedupeHash).get();
          if (existing.exists) continue;

          const isBreaking = /عاجل|breaking|urgent/i.test(title);
          const summary = String(item.contentSnippet || title).slice(0, 400);
          const content = String(item.content || summary).slice(0, 12000);
          const now = FieldValue.serverTimestamp();

          await db.collection('articles').doc(dedupeHash).set({
            title,
            summary,
            content,
            category: String(source.category || 'world'),
            language: source.language === 'en' ? 'en' : 'ar',
            status: 'published',
            isBreaking,
            imageUrl: '',
            sourceName: String(source.name || 'Source'),
            sourceUrl: link,
            dedupeHash,
            viewCount: 0,
            readMinutes: Math.max(1, Math.ceil(content.split(/\s+/).length / 180)),
            authorId: 'system_aggregator',
            publishedAt: now,
            updatedAt: now,
          });

          if (isBreaking) {
            const topic = `news_${String(source.category || 'world')}`;
            await messaging.send({
              topic,
              notification: {
                title,
                body: summary.slice(0, 160),
              },
              data: {
                articleId: dedupeHash,
                category: String(source.category || 'world'),
                isBreaking: 'true',
              },
            });
          }
        }
      } catch (err) {
        console.error(`Feed sync failed for ${sourceDoc.id}:`, err);
      }
    }
  }
);

/**
 * Publishes scheduled articles when scheduledFor <= now.
 */
export const publishScheduledArticles = onSchedule('every 5 minutes', async () => {
  const now = Timestamp.now();
  const snap = await db
    .collection('articles')
    .where('status', '==', 'scheduled')
    .where('scheduledFor', '<=', now)
    .limit(25)
    .get();

  const batch = db.batch();
  snap.docs.forEach((docSnap) => {
    batch.update(docSnap.ref, {
      status: 'published',
      publishedAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });
  });
  if (!snap.empty) {
    await batch.commit();
  }
});

/**
 * Server-side comment moderation trigger.
 */
export const onCommentCreated = onDocumentCreated(
  'articles/{articleId}/comments/{commentId}',
  async (event) => {
    const snap = event.data;
    if (!snap) return;
    const data = snap.data();
    const body = String(data.body || '');
    if (BLOCKED_TERMS.test(body)) {
      await snap.ref.update({
        status: 'flagged',
        updatedAt: FieldValue.serverTimestamp(),
      });
      await db.collection('reports').add({
        targetType: 'comment',
        targetId: event.params.commentId,
        articleId: event.params.articleId,
        reporterId: 'system_moderator',
        reason: 'Auto-flagged by server moderation filter (URL or spam signature)',
        status: 'open',
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });
    }
  }
);

/**
 * Admin-only push notification dispatch via FCM topics.
 */
export const sendAdminNotification = onCall(async (request) => {
  if (!request.auth || !request.auth.token.email_verified) {
    throw new HttpsError('unauthenticated', 'Verified authentication required.');
  }
  const isAdminDoc = await db.collection('admins').doc(request.auth.uid).get();
  if (request.auth.token.email !== 'tiknegm@gmail.com' && !isAdminDoc.exists) {
    throw new HttpsError('permission-denied', 'Admin privileges required.');
  }

  const title = String(request.data?.title || '').trim();
  const body = String(request.data?.body || '').trim();
  const topic = String(request.data?.topic || 'news_breaking').replace(/[^a-zA-Z0-9_]/g, '');
  const articleId = String(request.data?.articleId || '');

  if (!title || !body) {
    throw new HttpsError('invalid-argument', 'Title and body are required.');
  }

  const messageId = await messaging.send({
    topic,
    notification: { title, body },
    data: { articleId, topic },
  });

  await db.collection('auditLogs').add({
    actorId: request.auth.uid,
    actorEmail: request.auth.token.email || '',
    action: 'SEND_FCM_NOTIFICATION',
    targetPath: `topics/${topic}`,
    summary: `Sent notification: ${title}`,
    createdAt: FieldValue.serverTimestamp(),
  });

  return { messageId };
});

/**
 * Permanently deletes a user's profile, private PII, bookmarks, and reading history.
 */
export const deleteUserAccountData = onCall(async (request) => {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Authentication required.');
  }
  const uid = request.auth.uid;
  const userRef = db.collection('users').doc(uid);

  const subcollections = ['private', 'bookmarks', 'history'];
  for (const sub of subcollections) {
    const snap = await userRef.collection(sub).limit(200).get();
    const batch = db.batch();
    snap.docs.forEach((d) => batch.delete(d.ref));
    if (!snap.empty) await batch.commit();
  }
  await userRef.delete();
  return { deleted: true };
});
