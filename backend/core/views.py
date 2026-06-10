import logging
from datetime import datetime

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.db import transaction
from django.db.models import Q, Exists, OuterRef, Prefetch, Count, Subquery, F
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status, filters, views, parsers
from rest_framework.response import Response
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.exceptions import InvalidToken, TokenError

from django.conf import settings

logger = logging.getLogger('core')

from .models import (
    Profile, Post, PostMedia, Like, Comment, CommentLike,
    SavePost, Story, StoryView, StoryLike, Highlight,
    HighlightItem, DirectConversation, DirectMessage,
    Notification, Hashtag, Follow, Block
)
from .serializers import (
    UserSerializer, RegisterSerializer, RequestOTPSerializer,
    VerifyOTPSerializer, PasswordLoginSerializer, ForgotPasswordSerializer,
    ResetPasswordSerializer, ChangePasswordSerializer,
    ProfileSerializer, ProfileUpdateSerializer,
    PostSerializer, PostCreateSerializer, CommentSerializer,
    StorySerializer, StoryViewSerializer,
    StoryLikeSerializer, HighlightSerializer, ConversationListSerializer,
    MessageSerializer, NotificationSerializer, FollowerSerializer,
    FollowingSerializer, SimpleUserSerializer, ExplorePostSerializer
)
from .utils import extract_hashtags
from .filters import UserFilter, PostFilter, StoryFilter, NotificationFilter

User = get_user_model()


# ─── Helpers ───────────────────────────────────────────────

def get_tokens_for_user(user):
    refresh = RefreshToken.for_user(user)
    return {'refresh': str(refresh), 'access': str(refresh.access_token)}


def get_client_ip(request):
    xff = request.META.get('HTTP_X_FORWARDED_FOR')
    return xff.split(',')[0].strip() if xff else request.META.get('REMOTE_ADDR')


def block_check(request, target_user):
    if not request.user.is_authenticated:
        return False
    return Block.objects.filter(
        Q(blocker=request.user, blocked=target_user) |
        Q(blocker=target_user, blocked=request.user)
    ).exists()


def get_blocked_user_ids(user):
    blocked_qs = Block.objects.filter(Q(blocker=user) | Q(blocked=user))
    return {b.blocker_id for b in blocked_qs} | {b.blocked_id for b in blocked_qs}


def error_response(msg, http_status=status.HTTP_400_BAD_REQUEST):
    return Response({'error': msg}, status=http_status)


def get_object_or_error(model, error_msg, http_status=status.HTTP_404_NOT_FOUND, **kwargs):
    try:
        return model.objects.get(**kwargs)
    except model.DoesNotExist:
        return None


# ─── Auth ──────────────────────────────────────────────────

class RequestOTPView(views.APIView):
    """Send a 6-digit OTP code to the given email or phone."""
    permission_classes = [AllowAny]

    def post(self, request):
        ser = RequestOTPSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        email = ser.validated_data.get('email')
        phone = ser.validated_data.get('phone')
        client_ip = get_client_ip(request)

        if email:
            user = User.objects.filter(email=email).first()
            if not user:
                user = User.objects.create(username=email.split('@')[0], email=email)
                Profile.objects.get_or_create(user=user)
        elif phone:
            user = User.objects.filter(phone=phone).first()
            if not user:
                user = User.objects.create(username=f"user_{phone[-4:]}", phone=phone)
                Profile.objects.get_or_create(user=user)

        code = user.generate_otp()
        logger.info(f"OTP sent to user={user.username} id={user.id} ip={client_ip}")
        return Response({'message': 'OTP sent', 'user_id': user.id})


class VerifyOTPView(views.APIView):
    """Verify the OTP and return JWT tokens."""
    permission_classes = [AllowAny]

    def post(self, request):
        ser = VerifyOTPSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        email = ser.validated_data.get('email')
        phone = ser.validated_data.get('phone')
        otp = ser.validated_data['otp']

        user = User.objects.filter(email=email).first() if email else User.objects.filter(phone=phone).first()
        if not user:
            return error_response('User not found', status.HTTP_404_NOT_FOUND)

        if user.verify_otp(otp):
            tokens = get_tokens_for_user(user)
            return Response({'message': 'Login successful', 'user': UserSerializer(user).data, **tokens})
        return error_response('Invalid or expired OTP')


class RegisterView(views.APIView):
    """Register a new account with username, email, and password."""
    permission_classes = [AllowAny]

    def post(self, request):
        ser = RegisterSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        user = ser.save()
        tokens = get_tokens_for_user(user)
        return Response({'message': 'Account created', 'user': UserSerializer(user).data, **tokens},
                        status=status.HTTP_201_CREATED)


class LogoutView(views.APIView):
    """Blacklist the refresh token to log out."""

    def post(self, request):
        refresh_token = request.data.get('refresh')
        if refresh_token:
            try:
                token = RefreshToken(refresh_token)
                token.blacklist()
            except (InvalidToken, TokenError):
                return error_response('Invalid token', status.HTTP_400_BAD_REQUEST)
        return Response({'message': 'Logged out'})


class PasswordLoginView(views.APIView):
    """Log in with identifier (email or username) and password."""
    permission_classes = [AllowAny]

    def post(self, request):
        ser = PasswordLoginSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        user = ser.validated_data['user']
        tokens = get_tokens_for_user(user)
        return Response({'message': 'Login successful', 'user': UserSerializer(user, context={'request': request}).data, **tokens})


class ForgotPasswordRequestView(views.APIView):
    """Send an OTP to the given email for password reset."""
    permission_classes = [AllowAny]

    def post(self, request):
        ser = ForgotPasswordSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        email = ser.validated_data['email']
        user = User.objects.get(email=email)
        code = user.generate_otp()
        print(f"\n=== OTP for password reset ({user.username}): {code} ===\n")
        return Response({'message': 'OTP sent to email', 'user_id': user.id})


class ResetPasswordView(views.APIView):
    """Reset password using email, OTP, and new password."""
    permission_classes = [AllowAny]

    def post(self, request):
        ser = ResetPasswordSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        email = ser.validated_data['email']
        otp = ser.validated_data['otp']
        new_password = ser.validated_data['new_password']

        user = User.objects.filter(email=email).first()
        if not user:
            return error_response('User not found', status.HTTP_404_NOT_FOUND)
        if not user.verify_otp(otp):
            return error_response('Invalid or expired OTP')

        user.set_password(new_password)
        user.save(update_fields=['password'])
        return Response({'message': 'Password reset successful'})


class ChangePasswordView(views.APIView):
    """Change password for the authenticated user."""

    def post(self, request):
        ser = ChangePasswordSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        user = request.user

        if not user.check_password(ser.validated_data['old_password']):
            return error_response('Current password is incorrect')

        user.set_password(ser.validated_data['new_password'])
        user.save(update_fields=['password'])
        return Response({'message': 'Password changed successfully'})


# ─── Profiles ──────────────────────────────────────────────

class MyProfileView(views.APIView):
    """Get the authenticated user's profile."""

    def get(self, request):
        ser = ProfileSerializer(request.user.profile, context={'request': request})
        return Response(ser.data)


class UpdateProfileView(views.APIView):
    """Update the authenticated user's profile (multipart)."""
    parser_classes = [parsers.MultiPartParser, parsers.FormParser]

    def patch(self, request):
        ser = ProfileUpdateSerializer(request.user.profile, data=request.data, partial=True)
        ser.is_valid(raise_exception=True)
        ser.save()
        return Response(ProfileSerializer(request.user.profile, context={'request': request}).data)


class UserProfileView(views.APIView):
    """Get a user's profile by username. Restricts data for private accounts."""

    def get(self, request, username):
        user = get_object_or_404(User.objects.select_related('profile'), username=username)

        if block_check(request, user):
            return error_response('User not found', status.HTTP_404_NOT_FOUND)

        ser = ProfileSerializer(user.profile, context={'request': request})
        data = ser.data

        if user.profile.is_private and request.user != user and not Follow.objects.filter(follower=request.user, following=user).exists():
            restricted = {k: v for k, v in data.items()
                          if k in ['username', 'profile_picture', 'display_name', 'is_private', 'is_blocked', 'is_following', 'id']}
            restricted['posts_count'] = None
            restricted['followers_count'] = None
            restricted['following_count'] = None
            return Response(restricted)

        return Response(data)


class UserPostsView(views.APIView):
    """Get a user's posts with pagination (page-based, 12 per page)."""

    def get(self, request, username):
        user = get_object_or_404(User, username=username)

        posts = Post.objects.filter(user=user).prefetch_related('media').order_by('-created_at')
        page = int(request.GET.get('page', 1))
        limit = 12
        start = (page - 1) * limit
        end = start + limit
        total = posts.count()

        ser = ExplorePostSerializer(posts[start:end], many=True, context={'request': request})
        return Response({'results': ser.data, 'has_next': total > end})


# ─── Social ────────────────────────────────────────────────

class FollowUserView(views.APIView):
    """Follow a user by username."""

    def post(self, request, username):
        target = get_object_or_404(User, username=username)

        if request.user == target:
            return error_response('Cannot follow yourself')
        if block_check(request, target):
            return error_response('Action not allowed', status.HTTP_403_FORBIDDEN)

        with transaction.atomic():
            _, created = Follow.objects.get_or_create(follower=request.user, following=target)
            if created:
                Notification.objects.get_or_create(
                    recipient=target, actor=request.user, verb='followed',
                    defaults={'read': False}
                )

        return Response({'message': f'Following {username}'})


class UnfollowUserView(views.APIView):
    """Unfollow a user by username."""

    def delete(self, request, username):
        target = get_object_or_404(User, username=username)

        with transaction.atomic():
            deleted, _ = Follow.objects.filter(follower=request.user, following=target).delete()
            Notification.objects.filter(
                recipient=target, actor=request.user, verb='followed'
            ).delete()

        return Response({'message': f'Unfollowed {username}'})


class FollowersView(views.APIView):
    """Get a user's followers."""

    def get(self, request, username):
        user = get_object_or_404(User, username=username)

        follows = Follow.objects.filter(following=user).select_related('follower__profile')
        ser = FollowerSerializer(follows, many=True, context={'request': request})
        return Response(ser.data)


class FollowingView(views.APIView):
    """Get users that a user is following."""

    def get(self, request, username):
        user = get_object_or_404(User, username=username)

        follows = Follow.objects.filter(follower=user).select_related('following__profile')
        ser = FollowingSerializer(follows, many=True, context={'request': request})
        return Response(ser.data)


class BlockUserView(views.APIView):
    """Block a user and remove any follow relationship."""

    def post(self, request, username):
        target = get_object_or_404(User, username=username)

        with transaction.atomic():
            Block.objects.get_or_create(blocker=request.user, blocked=target)
            Follow.objects.filter(
                Q(follower=request.user, following=target) |
                Q(follower=target, following=request.user)
            ).delete()

        return Response({'message': f'Blocked {username}'})


class UnblockUserView(views.APIView):
    """Unblock a previously blocked user."""

    def delete(self, request, username):
        target = get_object_or_404(User, username=username)

        Block.objects.filter(blocker=request.user, blocked=target).delete()
        return Response({'message': f'Unblocked {username}'})


# ─── Feed & Posts ──────────────────────────────────────────

class FeedView(views.APIView):
    """Cursor-based feed of posts from following + self, excluding blocked users."""

    def get(self, request):
        following_ids = Follow.objects.filter(
            follower=request.user
        ).values_list('following_id', flat=True)

        blocked_ids = get_blocked_user_ids(request.user)
        post_ids = set(following_ids) | {request.user.id}

        cache_key = f'feed:{request.user.id}'
        cursor = request.GET.get('cursor')

        # Only cache first page (no cursor)
        if not cursor:
            cached = cache.get(cache_key)
            if cached:
                return Response(cached)

        posts = Post.objects.filter(
            user_id__in=post_ids
        ).exclude(
            user_id__in=blocked_ids
        ).annotate(
            _is_liked=Exists(Like.objects.filter(post=OuterRef('pk'), user=request.user)),
            _is_saved=Exists(SavePost.objects.filter(post=OuterRef('pk'), user=request.user)),
            _likes_count=Count('likes', distinct=True),
            _comments_count=Count('comments', distinct=True),
        ).select_related(
            'user__profile'
        ).prefetch_related(
            Prefetch('media', queryset=PostMedia.objects.order_by('order')),
        ).order_by('-created_at')

        limit = int(request.GET.get('limit', 10))

        if cursor:
            try:
                cursor_dt = datetime.fromisoformat(cursor.replace('Z', '+00:00'))
                posts = posts.filter(created_at__lt=cursor_dt)
            except (ValueError, TypeError):
                pass

        posts_list = list(posts[:limit + 1])
        has_next = len(posts_list) > limit
        posts_list = posts_list[:limit]

        ser = PostSerializer(posts_list, many=True, context={'request': request})
        next_cursor = posts_list[-1].created_at.isoformat() if has_next and posts_list else None
        data = {'results': ser.data, 'next': next_cursor, 'has_next': has_next}

        if not cursor:
            cache.set(cache_key, data, settings.CACHE_TTL)

        return Response(data)


class ExploreFeedView(views.APIView):
    """Get a curated feed of recent posts for exploration."""

    def get(self, request):
        posts = Post.objects.select_related('user__profile').prefetch_related('media').order_by('-created_at')[:50]
        ser = ExplorePostSerializer(posts, many=True, context={'request': request})
        return Response({'results': ser.data})


class GetPostView(views.APIView):
    """Get a single post by ID."""

    def get(self, request, post_id):
        post = get_object_or_404(
            Post.objects.select_related('user__profile').prefetch_related('media', 'likes'),
            id=post_id
        )

        if block_check(request, post.user):
            return error_response('Post not found', status.HTTP_404_NOT_FOUND)

        ser = PostSerializer(post, context={'request': request})
        return Response(ser.data)


class CreatePostView(views.APIView):
    """Create a new post with media files."""
    parser_classes = [parsers.MultiPartParser, parsers.FormParser]

    def post(self, request):
        files = request.FILES.getlist('files')
        if not files:
            return error_response('At least one file is required')

        data = request.POST.dict()
        data['files'] = files
        ser = PostCreateSerializer(data=data, context={'request': request})
        ser.is_valid(raise_exception=True)
        post = ser.save()
        return Response(PostSerializer(post, context={'request': request}).data, status=status.HTTP_201_CREATED)


class DeletePostView(views.APIView):
    """Delete the authenticated user's post."""

    def delete(self, request, post_id):
        post = get_object_or_404(Post, id=post_id, user=request.user)
        post.delete()
        return Response({'message': 'Post deleted'})


class UpdatePostView(views.APIView):
    """Update a post's caption (owner only)."""

    def patch(self, request, post_id):
        post = get_object_or_404(Post, id=post_id, user=request.user)

        caption = request.data.get('caption', post.caption)
        post.caption = caption
        post.save(update_fields=['caption'])

        # Hashtags are handled by the post_save signal

        return Response(PostSerializer(post, context={'request': request}).data)


class LikePostView(views.APIView):
    """Like a post."""

    def post(self, request, post_id):
        post = get_object_or_404(Post.objects.select_related('user'), id=post_id)

        if block_check(request, post.user):
            return error_response('Action not allowed', status.HTTP_403_FORBIDDEN)

        with transaction.atomic():
            like, created = Like.objects.get_or_create(user=request.user, post=post)
            if created and post.user != request.user:
                Notification.objects.get_or_create(
                    recipient=post.user, actor=request.user, verb='liked', post=post,
                    defaults={'read': False}
                )

        return Response({'liked': True, 'likes_count': post.likes.count()})


class UnlikePostView(views.APIView):
    """Remove a like from a post."""

    def delete(self, request, post_id):
        post = get_object_or_404(Post, id=post_id)

        if block_check(request, post.user):
            return error_response('Action not allowed', status.HTTP_403_FORBIDDEN)

        with transaction.atomic():
            deleted, _ = Like.objects.filter(user=request.user, post=post).delete()
            if deleted:
                Notification.objects.filter(
                    recipient=post.user, actor=request.user, verb='liked', post=post
                ).delete()

        return Response({'liked': False, 'likes_count': post.likes.count()})


class SavePostView(views.APIView):
    """Save a post to the user's collection."""

    def post(self, request, post_id):
        post = get_object_or_404(Post, id=post_id)

        SavePost.objects.get_or_create(user=request.user, post=post)
        return Response({'saved': True})


class UnsavePostView(views.APIView):
    """Remove a post from the user's saved collection."""

    def delete(self, request, post_id):
        post = get_object_or_404(Post, id=post_id)

        SavePost.objects.filter(user=request.user, post=post).delete()
        return Response({'saved': False})


# ─── Comments ──────────────────────────────────────────────

class PostCommentsView(views.APIView):
    """Get all top-level comments for a post, with nested replies."""

    def get(self, request, post_id):
        post = get_object_or_404(Post, id=post_id)

        comments = Comment.objects.filter(post=post, parent=None).select_related('user__profile').prefetch_related(
            Prefetch('replies', queryset=Comment.objects.select_related('user__profile'))
        )
        ser = CommentSerializer(comments, many=True, context={'request': request})
        return Response(ser.data)


class CreateCommentView(views.APIView):
    """Create a comment on a post."""

    def post(self, request, post_id):
        post = get_object_or_404(Post, id=post_id)

        ser = CommentSerializer(data=request.data, context={'request': request})
        ser.is_valid(raise_exception=True)
        comment = ser.save(user=request.user, post=post)

        if post.user != request.user:
            Notification.objects.get_or_create(
                recipient=post.user, actor=request.user, verb='commented', post=post, comment=comment,
                defaults={'read': False}
            )
        return Response(CommentSerializer(comment, context={'request': request}).data, status=status.HTTP_201_CREATED)


class DeleteCommentView(views.APIView):
    """Delete the authenticated user's comment."""

    def delete(self, request, comment_id):
        comment = get_object_or_404(Comment, id=comment_id, user=request.user)
        comment.delete()
        return Response({'message': 'Comment deleted'})


class LikeCommentView(views.APIView):
    """Like a comment."""

    def post(self, request, comment_id):
        comment = get_object_or_404(Comment, id=comment_id)

        _, created = CommentLike.objects.get_or_create(user=request.user, comment=comment)
        return Response({'liked': True, 'likes_count': comment.likes.count()})


class UnlikeCommentView(views.APIView):
    """Remove a like from a comment."""

    def delete(self, request, comment_id):
        comment = get_object_or_404(Comment, id=comment_id)

        CommentLike.objects.filter(user=request.user, comment=comment).delete()
        return Response({'liked': False, 'likes_count': comment.likes.count()})


# ─── Stories ───────────────────────────────────────────────

class FeedStoriesView(views.APIView):
    """Get stories from following + self, grouped by user, only non-expired."""

    def get(self, request):
        following_ids = Follow.objects.filter(
            follower=request.user
        ).values_list('following_id', flat=True)

        user_ids = list(following_ids) + [request.user.id]
        stories = Story.objects.filter(
            user_id__in=user_ids, expires_at__gt=timezone.now()
        ).annotate(
            _views_count=Count('views', distinct=True),
            _likes_count=Count('likes', distinct=True),
        ).select_related('user__profile').order_by('-created_at')

        grouped = {}
        for story in stories:
            uid = story.user_id
            if uid not in grouped:
                grouped[uid] = {'user': UserSerializer(story.user).data, 'stories': []}
            grouped[uid]['stories'].append(StorySerializer(story, context={'request': request}).data)

        return Response(list(grouped.values()))


class MyStoriesView(views.APIView):
    """Get the authenticated user's active stories."""

    def get(self, request):
        stories = Story.objects.filter(user=request.user, expires_at__gt=timezone.now()).order_by('-created_at')
        ser = StorySerializer(stories, many=True, context={'request': request})
        return Response(ser.data)


class CreateStoryView(views.APIView):
    """Create a new story with media file."""
    parser_classes = [parsers.MultiPartParser, parsers.FormParser]

    def post(self, request):
        file = request.FILES.get('media')
        if not file:
            return error_response('Media file is required')

        allowed_types = ('image/jpeg', 'image/png', 'image/gif', 'image/webp',
                         'video/mp4', 'video/quicktime', 'video/webm')
        ct = getattr(file, 'content_type', '')
        if ct not in allowed_types:
            return error_response(f"Unsupported file type: {ct}")
        if file.size > 50 * 1024 * 1024:
            return error_response("File too large (max 50MB)")

        story = Story.objects.create(
            user=request.user, media=file,
            text=request.data.get('text', '')
        )
        return Response(StorySerializer(story, context={'request': request}).data, status=status.HTTP_201_CREATED)


class DeleteStoryView(views.APIView):
    """Delete the authenticated user's story."""

    def delete(self, request, story_id):
        story = get_object_or_404(Story, id=story_id, user=request.user)
        story.delete()
        return Response({'message': 'Story deleted'})


class StoryViewersView(views.APIView):
    """Get users who viewed a story (owner only)."""

    def get(self, request, story_id):
        story = get_object_or_404(Story, id=story_id)

        if story.user != request.user:
            return error_response('Not your story', status.HTTP_403_FORBIDDEN)

        views_qs = StoryView.objects.filter(story=story).select_related('user__profile')
        return Response(StoryViewSerializer(views_qs, many=True).data)


class ViewStoryView(views.APIView):
    """Mark a story as viewed by the authenticated user."""

    def post(self, request, story_id):
        story = get_object_or_404(Story, id=story_id)

        StoryView.objects.get_or_create(story=story, user=request.user)
        return Response({'viewed': True})


class StoryReplyView(views.APIView):
    """Reply to a story. Creates a DM conversation and message."""

    def post(self, request, story_id):
        story = get_object_or_404(Story.objects.select_related('user'), id=story_id)

        text = request.data.get('text', '').strip()
        if not text:
            return error_response('Reply text is required')

        if block_check(request, story.user):
            return error_response('Action not allowed', status.HTTP_403_FORBIDDEN)

        if story.user != request.user:
            with transaction.atomic():
                existing = DirectConversation.objects.filter(
                    participants=request.user
                ).filter(participants=story.user, is_group=False).first()

                if not existing:
                    existing = DirectConversation.objects.create()
                    existing.participants.add(request.user, story.user)

                DirectMessage.objects.create(
                    conversation=existing, sender=request.user,
                    text=f"[Story Reply] {text}"
                )
                existing.save()

                Notification.objects.get_or_create(
                    recipient=story.user, actor=request.user, verb='story_reply',
                    defaults={'read': False}
                )

        return Response({'message': 'Reply sent'})


class LikeStoryView(views.APIView):
    """Like a story."""

    def post(self, request, story_id):
        story = get_object_or_404(Story, id=story_id)

        _, created = StoryLike.objects.get_or_create(user=request.user, story=story)
        return Response({'liked': True, 'likes_count': story.likes.count()})


class UnlikeStoryView(views.APIView):
    """Remove a like from a story."""

    def delete(self, request, story_id):
        story = get_object_or_404(Story, id=story_id)

        StoryLike.objects.filter(user=request.user, story=story).delete()
        return Response({'liked': False, 'likes_count': story.likes.count()})


# ─── Highlights ────────────────────────────────────────────

class UserHighlightsView(views.APIView):
    """Get all highlights for a user."""

    def get(self, request, username):
        user = get_object_or_404(User, username=username)

        highlights = Highlight.objects.filter(user=user).prefetch_related(
            Prefetch('items', queryset=HighlightItem.objects.select_related('story__user__profile').order_by('order'))
        )
        ser = HighlightSerializer(highlights, many=True, context={'request': request})
        return Response({'results': ser.data})


class CreateHighlightView(views.APIView):
    """Create a new highlight with stories."""
    parser_classes = [parsers.MultiPartParser, parsers.FormParser]

    def post(self, request):
        title = request.data.get('title', '').strip() or 'Highlight'
        cover = request.FILES.get('cover')
        story_ids = request.data.getlist('story_ids', [])

        highlight = Highlight.objects.create(user=request.user, title=title, cover=cover)

        for idx, sid in enumerate(story_ids):
            try:
                story = Story.objects.get(id=sid, user=request.user)
                HighlightItem.objects.create(highlight=highlight, story=story, order=idx)
            except Story.DoesNotExist:
                pass

        return Response(HighlightSerializer(highlight, context={'request': request}).data, status=status.HTTP_201_CREATED)


class DeleteHighlightView(views.APIView):
    """Delete the authenticated user's highlight."""

    def delete(self, request, highlight_id):
        highlight = get_object_or_404(Highlight, id=highlight_id, user=request.user)
        highlight.delete()
        return Response({'message': 'Highlight deleted'})


class AddStoryToHighlightView(views.APIView):
    """Add a story to the authenticated user's highlight."""

    def post(self, request, highlight_id):
        highlight = get_object_or_404(Highlight, id=highlight_id, user=request.user)

        story_id = request.data.get('story_id')
        if not story_id:
            return error_response('story_id is required')

        story = get_object_or_404(Story, id=story_id, user=request.user)

        HighlightItem.objects.get_or_create(
            highlight=highlight, story=story,
            defaults={'order': highlight.items.count()}
        )
        return Response({'message': 'Story added to highlight'})


# ─── Messages ──────────────────────────────────────────────

class ConversationsView(views.APIView):
    """Get all conversations for the authenticated user."""

    def get(self, request):
        conversations = DirectConversation.objects.filter(
            participants=request.user
        ).prefetch_related('participants').annotate(
            _last_msg_id=Subquery(
                DirectMessage.objects.filter(conversation=OuterRef('pk'))
                .order_by('-created_at').values('id')[:1]
            )
        ).order_by('-updated_at')

        ser = ConversationListSerializer(conversations, many=True, context={'request': request})
        return Response(ser.data)


class CreateConversationView(views.APIView):
    """Create or get an existing 1-on-1 conversation with another user."""

    def post(self, request):
        username = request.data.get('username', '').strip()
        if not username:
            return error_response('Username is required')

        other = get_object_or_404(User, username=username)

        if other == request.user:
            return error_response('Cannot DM yourself')

        if block_check(request, other):
            return error_response('Action not allowed', status.HTTP_403_FORBIDDEN)

        existing = DirectConversation.objects.filter(
            participants=request.user
        ).filter(participants=other, is_group=False).first()

        if existing:
            return Response(ConversationListSerializer(existing, context={'request': request}).data)

        conv = DirectConversation.objects.create()
        conv.participants.add(request.user, other)
        return Response(ConversationListSerializer(conv, context={'request': request}).data,
                        status=status.HTTP_201_CREATED)


class CreateGroupConversationView(views.APIView):
    """Create a group conversation with 2+ other users."""

    def post(self, request):
        usernames = request.data.get('usernames', [])
        group_name = request.data.get('group_name', '')

        if len(usernames) < 2:
            return error_response('At least 2 participants required')

        users = User.objects.filter(username__in=usernames)
        if users.count() != len(usernames):
            return error_response('Some users not found', status.HTTP_404_NOT_FOUND)

        conv = DirectConversation.objects.create(is_group=True, group_name=group_name)
        conv.participants.add(request.user, *users)
        return Response(ConversationListSerializer(conv, context={'request': request}).data,
                        status=status.HTTP_201_CREATED)


class ConversationMessagesView(views.APIView):
    """Get all messages for a conversation."""

    def get(self, request, conv_id):
        conversation = get_object_or_404(DirectConversation.objects.filter(participants=request.user), id=conv_id)

        messages = DirectMessage.objects.filter(conversation=conversation).select_related('sender__profile')
        ser = MessageSerializer(messages, many=True, context={'request': request})
        return Response(ser.data)


class SendMessageView(views.APIView):
    """Send a message in a conversation (text and/or media)."""
    parser_classes = [parsers.MultiPartParser, parsers.FormParser]

    def post(self, request, conv_id):
        conversation = get_object_or_404(DirectConversation.objects.filter(participants=request.user), id=conv_id)

        msg = DirectMessage.objects.create(
            conversation=conversation, sender=request.user,
            text=request.data.get('text', ''),
            media=request.FILES.get('media'),
            reply_to_id=request.data.get('reply_to')
        )
        msg.seen_by.add(request.user)

        conversation.save(update_fields=['updated_at'])

        for participant in conversation.participants.exclude(id=request.user.id):
            Notification.objects.get_or_create(
                recipient=participant, actor=request.user, verb='replied',
                defaults={'read': False}
            )

        return Response(MessageSerializer(msg, context={'request': request}).data,
                        status=status.HTTP_201_CREATED)


class MarkConversationSeenView(views.APIView):
    """Mark all unread messages in a conversation as seen."""

    def post(self, request, conv_id):
        conversation = get_object_or_404(DirectConversation.objects.filter(participants=request.user), id=conv_id)

        updated = DirectMessage.objects.filter(
            conversation=conversation
        ).exclude(
            seen_by=request.user
        ).update(seen_by=request.user)

        return Response({'message': f'{updated} message(s) marked as seen'})


class OnlineStatusView(views.APIView):
    """Check if a user is currently online."""

    def get(self, request, username):
        user = get_object_or_404(User, username=username)
        return Response({'username': user.username, 'is_online': user.is_online, 'last_seen': user.last_seen})


# ─── Search ────────────────────────────────────────────────

class SearchUsersView(views.APIView):
    """Search users by username or display name using django-filter."""

    def get(self, request):
        q = request.GET.get('q', '').strip()
        if not q:
            return Response({'results': []})

        qs = User.objects.select_related('profile').all()
        filtered = UserFilter({'q': q}, queryset=qs)
        users = filtered.qs.distinct()[:20]

        ser = SimpleUserSerializer(users, many=True, context={'request': request})
        return Response({'results': ser.data})


class SearchPostsView(views.APIView):
    """Search posts by caption text using django-filter."""

    def get(self, request):
        q = request.GET.get('q', '').strip()
        if not q:
            return Response({'results': []})

        qs = Post.objects.prefetch_related('media').all()
        filtered = PostFilter({'q': q}, queryset=qs)
        posts = filtered.qs[:20]

        ser = ExplorePostSerializer(posts, many=True, context={'request': request})
        return Response({'results': ser.data})


class SearchHashtagsView(views.APIView):
    """Search hashtags by name."""

    def get(self, request):
        q = request.GET.get('q', '').strip()
        if not q:
            return Response({'results': []})

        hashtags = Hashtag.objects.filter(name__icontains=q)[:20]
        return Response({
            'results': [{'id': h.id, 'name': h.name, 'posts_count': h.posts.count()} for h in hashtags]
        })


# ─── Notifications ─────────────────────────────────────────

class NotificationsView(views.APIView):
    """Get notifications for the authenticated user, optionally filtered."""

    def get(self, request):
        qs = Notification.objects.filter(recipient=request.user)
        filtered = NotificationFilter(request.GET, queryset=qs)
        notifications = filtered.qs.select_related('actor__profile', 'post').order_by('-created_at')[:50]

        ser = NotificationSerializer(notifications, many=True, context={'request': request})
        unread_count = Notification.objects.filter(recipient=request.user, read=False).count()
        return Response({'results': ser.data, 'unread_count': unread_count})


class UnreadNotificationCountView(views.APIView):
    """Get the count of unread notifications."""

    def get(self, request):
        return Response({'unread_count': Notification.objects.filter(recipient=request.user, read=False).count()})


class ReadAllNotificationsView(views.APIView):
    """Mark all unread notifications as read."""

    def post(self, request):
        updated = Notification.objects.filter(recipient=request.user, read=False).update(read=True)
        return Response({'message': f'{updated} notification(s) marked as read'})


# ─── Saved ─────────────────────────────────────────────────

class SavedPostsView(views.APIView):
    """Get the authenticated user's saved posts."""

    def get(self, request):
        saved = SavePost.objects.filter(user=request.user).select_related(
            'post__user__profile'
        ).prefetch_related('post__media').order_by('-created_at')
        ser = ExplorePostSerializer([s.post for s in saved], many=True, context={'request': request})
        return Response({'results': ser.data})


class SuggestedUsersView(views.APIView):
    """Suggest users to follow (excludes already following, blocked, and self)."""

    def get(self, request):
        following_ids = set(Follow.objects.filter(follower=request.user).values_list('following_id', flat=True))
        blocked_ids = get_blocked_user_ids(request.user)
        excluded_ids = following_ids | {request.user.id} | blocked_ids

        suggested = User.objects.exclude(id__in=excluded_ids).select_related('profile')[:10]
        ser = SimpleUserSerializer(suggested, many=True, context={'request': request})
        return Response({'results': ser.data})
