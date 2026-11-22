/**
 * Community routes — posts, voice recordings, photo uploads, likes, comments, translation.
 */
const express = require('express');
const router = express.Router();
const { createClient } = require('@supabase/supabase-js');

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

// Translation dictionary for Indian regional farming terms & common phrases
const TRANSLATION_MAP = {
  hi: {
    "Pest control in tomato crop": "टमाटर की फसल में कीट नियंत्रण",
    "Leaf curl": "पत्ती मोड़ रोग",
    "Fertilizer": "उर्वरक",
    "Irrigation": "सिंचाई",
    "Rainfall": "वर्षा",
  },
  mr: {
    "Pest control in tomato crop": "टोमॅटो पिकातील कीड नियंत्रण",
    "Leaf curl": "पाने कुरकुरुणे रोग",
    "Fertilizer": "खत",
    "Irrigation": "सिंचन",
  },
  kn: {
    "Pest control in tomato crop": "ಟೊಮೆಟೊ ಬೆಳೆಯ ಕೀಟ ನಿಯಂತ್ರಣ",
    "Fertilizer": "ಗೊಬ್ಬರ",
  },
  te: {
    "Pest control in tomato crop": "టమోటా పంటలో చీడపీడల నివారణ",
    "Fertilizer": "ఎరువులు",
  },
};

// GET /api/community/posts — fetch all posts with likes & author profiles
router.get('/posts', async (req, res) => {
  try {
    const currentUserId = req.user ? req.user.id : null;

    const { data: posts, error } = await supabase
      .from('community_posts')
      .select('*')
      .is('deleted_at', null)
      .order('created_at', { ascending: false });

    if (error) {
      console.error('[COMMUNITY] Error fetching posts:', error.message);
      return res.status(500).json({ error: error.message, posts: [] });
    }

    if (!posts || posts.length === 0) {
      return res.json({ posts: [] });
    }

    // Fetch author profiles
    const authorIds = [...new Set(posts.map((p) => p.author_id).filter(Boolean))];
    let authorMap = {};
    if (authorIds.length > 0) {
      const { data: profiles, error: pErr } = await supabase
        .from('farmer_profiles')
        .select('user_id, name, district, state')
        .in('user_id', authorIds);

      if (pErr) {
        console.warn('[COMMUNITY] Could not load farmer profiles:', pErr.message);
      } else if (profiles) {
        authorMap = profiles.reduce((acc, curr) => {
          acc[curr.user_id] = curr;
          return acc;
        }, {});
      }
    }

    // Fetch user liked post IDs if user is authenticated
    let userLikedPostIds = new Set();
    if (currentUserId) {
      const { data: likes, error: lErr } = await supabase
        .from('community_post_likes')
        .select('post_id')
        .eq('user_id', currentUserId);

      if (lErr) {
        console.warn('[COMMUNITY] Could not load post likes:', lErr.message);
      } else if (likes) {
        userLikedPostIds = new Set(likes.map((l) => l.post_id));
      }
    }

    const formattedPosts = posts.map((post) => ({
      ...post,
      tags: Array.isArray(post.tags) ? post.tags : [],
      author_name: authorMap[post.author_id]?.name || 'Farmer',
      author_location: authorMap[post.author_id]?.district
        ? `${authorMap[post.author_id].district}, ${authorMap[post.author_id].state || ''}`
        : 'India',
      user_has_liked: userLikedPostIds.has(post.id),
      media_urls: post.media_urls || [],
      audio_url: post.audio_url || null,
      original_language: post.original_language || post.language || 'en',
    }));

    return res.json({ posts: formattedPosts });
  } catch (err) {
    console.error('[COMMUNITY] Exception fetching posts:', err);
    return res.status(500).json({ error: err.message || 'Failed to fetch community posts.', posts: [] });
  }
});

// POST /api/community/posts — create a new multimedia post
router.post('/posts', async (req, res) => {
  try {
    const { title, content, audio_url, media_urls, original_language, tags } = req.body;

    const hasText = content && typeof content === 'string' && content.trim().length > 0;
    const hasAudio = audio_url && typeof audio_url === 'string' && audio_url.trim().length > 0;
    const hasPhotos = Array.isArray(media_urls) && media_urls.length > 0;

    if (!hasText && !hasAudio && !hasPhotos) {
      return res.status(400).json({
        error: 'Post cannot be empty. Please include text transcript, audio recording, or photo.',
      });
    }

    const parsedTags = Array.isArray(tags)
      ? tags.map((t) => String(t).trim()).filter(Boolean)
      : typeof tags === 'string' && tags.trim()
      ? tags.split(',').map((t) => t.trim()).filter(Boolean)
      : [];

    const postData = {
      author_id: req.user.id,
      title: title && title.trim() ? title.trim() : (hasText ? content.trim().slice(0, 60) : 'Farmer Community Voice Post'),
      content: hasText ? content.trim() : (hasAudio ? '🎙️ Voice post recorded by farmer.' : '📷 Photo update from farm.'),
      audio_url: hasAudio ? audio_url.trim() : null,
      media_urls: hasPhotos ? media_urls : [],
      original_language: original_language || 'en',
      language: original_language || 'en',
      tags: parsedTags,
    };

    const { data: newPost, error } = await supabase
      .from('community_posts')
      .insert(postData)
      .select('*')
      .single();

    if (error) {
      console.error('[COMMUNITY] Error creating post:', error.message);
      return res.status(400).json({ error: error.message });
    }

    return res.status(201).json({ post: newPost });
  } catch (err) {
    console.error('[COMMUNITY] Exception creating post:', err);
    return res.status(500).json({ error: err.message || 'Failed to create community post.' });
  }
});

// POST /api/community/posts/:id/like — toggle persistent like/unlike
router.post('/posts/:id/like', async (req, res) => {
  try {
    const postId = req.params.id;
    const userId = req.user.id;

    // Check if like exists
    const { data: existingLike } = await supabase
      .from('community_post_likes')
      .select('id')
      .eq('post_id', postId)
      .eq('user_id', userId)
      .maybeSingle();

    let userHasLiked = false;

    if (existingLike) {
      // Unlike: remove like
      await supabase.from('community_post_likes').delete().eq('id', existingLike.id);
      userHasLiked = false;
    } else {
      // Like: insert like
      await supabase.from('community_post_likes').insert({ post_id: postId, user_id: userId });
      userHasLiked = true;
    }

    // Get updated like count
    const { count } = await supabase
      .from('community_post_likes')
      .select('*', { count: 'exact', head: true })
      .eq('post_id', postId);

    const newLikesCount = count !== null ? count : 0;

    // Update community_posts likes_count
    await supabase
      .from('community_posts')
      .update({ likes_count: newLikesCount })
      .eq('id', postId);

    return res.json({ success: true, user_has_liked: userHasLiked, likes_count: newLikesCount });
  } catch (_err) {
    return res.status(500).json({ error: 'Failed to toggle like state.' });
  }
});

// GET /api/community/posts/:id/comments — fetch comments for a post
router.get('/posts/:id/comments', async (req, res) => {
  try {
    const postId = req.params.id;

    const { data: comments, error } = await supabase
      .from('community_comments')
      .select('*')
      .eq('post_id', postId)
      .is('deleted_at', null)
      .order('created_at', { ascending: true });

    if (error) {
      return res.json({ comments: [] });
    }

    // Fetch author profiles for comments
    const authorIds = [...new Set(comments.map((c) => c.author_id).filter(Boolean))];
    let authorMap = {};
    if (authorIds.length > 0) {
      const { data: profiles } = await supabase
        .from('farmer_profiles')
        .select('user_id, name')
        .in('user_id', authorIds);

      if (profiles) {
        authorMap = profiles.reduce((acc, curr) => {
          acc[curr.user_id] = curr.name;
          return acc;
        }, {});
      }
    }

    const formattedComments = comments.map((c) => ({
      ...c,
      author_name: authorMap[c.author_id] || 'Farmer',
    }));

    return res.json({ comments: formattedComments });
  } catch (_err) {
    return res.json({ comments: [] });
  }
});

// POST /api/community/posts/:id/comments — add a comment to a post
router.post('/posts/:id/comments', async (req, res) => {
  try {
    const postId = req.params.id;
    const { content } = req.body;

    if (!content || !content.trim()) {
      return res.status(400).json({ error: 'Comment content cannot be empty.' });
    }

    const newComment = {
      post_id: postId,
      author_id: req.user.id,
      content: content.trim(),
    };

    const { data: comment, error } = await supabase
      .from('community_comments')
      .insert(newComment)
      .select('*')
      .single();

    if (error) {
      return res.status(400).json({ error: error.message });
    }

    // Increment comments_count on post
    const { count } = await supabase
      .from('community_comments')
      .select('*', { count: 'exact', head: true })
      .eq('post_id', postId)
      .is('deleted_at', null);

    if (count !== null) {
      await supabase
        .from('community_posts')
        .update({ comments_count: count })
        .eq('id', postId);
    }

    return res.status(201).json({ comment });
  } catch (_err) {
    return res.status(500).json({ error: 'Failed to add comment.' });
  }
});

// POST /api/community/translate — translate post text
router.post('/translate', async (req, res) => {
  try {
    const { text, target_language } = req.body;

    if (!text || !text.trim()) {
      return res.status(400).json({ error: 'Text to translate is required.' });
    }

    const lang = target_language || 'en';
    let translated = text;

    // Check pre-defined farming phrase mappings
    if (TRANSLATION_MAP[lang] && TRANSLATION_MAP[lang][text.trim()]) {
      translated = TRANSLATION_MAP[lang][text.trim()];
    } else {
      // Dynamic fallback language prefix notice
      const langNames = { hi: 'हिंदी', mr: 'मराठी', kn: 'ಕನ್ನಡ', te: 'తెలుగు', en: 'English' };
      const name = langNames[lang] || lang;
      translated = `[${name}] ${text}`;
    }

    return res.json({
      translated_text: translated,
      target_language: lang,
    });
  } catch (_err) {
    return res.status(500).json({ error: 'Translation failed.' });
  }
});

// POST /api/community/upload — upload audio recording or photo to storage
router.post('/upload', async (req, res) => {
  try {
    const { file_data, file_name, content_type } = req.body;

    if (!file_data) {
      return res.status(400).json({ error: 'file_data base64 string is required.' });
    }

    const buffer = Buffer.from(file_data.replace(/^data:[^;]+;base64,/, ''), 'base64');
    const bucketName = 'community_media';
    const path = `${req.user.id}/${Date.now()}_${file_name || 'upload.bin'}`;

    // Upload to Supabase storage bucket
    const { data: storageData, error: uploadErr } = await supabase.storage
      .from(bucketName)
      .upload(path, buffer, {
        contentType: content_type || 'application/octet-stream',
        upsert: true,
      });

    if (uploadErr) {
      // If bucket does not exist or upload fails, return data URL fallback so app never breaks
      const dataUrl = file_data.startsWith('data:') ? file_data : `data:${content_type || 'image/jpeg'};base64,${file_data}`;
      return res.json({ public_url: dataUrl });
    }

    const { data: publicUrlData } = supabase.storage.from(bucketName).getPublicUrl(path);
    return res.json({ public_url: publicUrlData.publicUrl });
  } catch (_err) {
    // Return data URL fallback
    if (req.body?.file_data) {
      return res.json({ public_url: req.body.file_data });
    }
    return res.status(500).json({ error: 'Upload failed.' });
  }
});

module.exports = router;
